import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { and, eq, or } from "drizzle-orm";
import { db } from "@/db";
import { clients, companies, notifications, orders } from "@/db/schema";
import { nextAtomicDocumentNumber } from "@/lib/counters";
import { logActivity } from "@/lib/resource-service";
import { normalizeStoreWebhook } from "@/lib/store-webhooks";

export const dynamic = "force-dynamic";

function safeTokenMatch(provided: string, expected: string): boolean {
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Inbound webhook endpoint for Salla / Zid / generic e-commerce order events.
 * Requires STORE_WEBHOOK_TOKEN (fail-closed) via `x-store-secret` or Bearer token.
 * Optional query param `?companyId=<uuid>` selects the target company; otherwise falls
 * back to STORE_DEFAULT_COMPANY_ID.
 */
export async function POST(request: Request) {
  const expectedSecret = process.env.STORE_WEBHOOK_TOKEN?.trim();
  if (!expectedSecret) {
    return NextResponse.json(
      { error: "STORE_WEBHOOK_TOKEN غير مهيأ على الخادم" },
      { status: 503 },
    );
  }

  const headerSecret = request.headers.get("x-store-secret")?.trim() || "";
  const authHeader = request.headers.get("authorization") || "";
  const bearerSecret = authHeader.toLowerCase().startsWith("bearer ")
    ? authHeader.slice(7).trim()
    : "";
  const provided = headerSecret || bearerSecret;
  if (!provided || !safeTokenMatch(provided, expectedSecret)) {
    return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
  }

  const url = new URL(request.url);
  const targetCompanyId =
    url.searchParams.get("companyId")?.trim() ||
    process.env.STORE_DEFAULT_COMPANY_ID?.trim() ||
    "";
  if (!targetCompanyId) {
    return NextResponse.json(
      { error: "حدّد معرّف الشركة عبر companyId أو STORE_DEFAULT_COMPANY_ID" },
      { status: 400 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "صيغة JSON غير صالحة" }, { status: 400 });
  }

  const normalized = normalizeStoreWebhook(body);
  if (!normalized) {
    return NextResponse.json(
      { error: "لم يُعثر على رقم طلب صالح في الحمولة" },
      { status: 400 },
    );
  }

  try {
    const [company] = await db
      .select({ id: companies.id, currency: companies.currency })
      .from(companies)
      .where(eq(companies.id, targetCompanyId))
      .limit(1);
    if (!company) {
      return NextResponse.json({ error: "الشركة غير موجودة" }, { status: 404 });
    }

    // Deduplicate by notification dedupeKey (provider + external order ID)
    const dedupeKey = `store:${normalized.provider}:${normalized.externalOrderId}`;
    const [existingNotif] = await db
      .select({ id: notifications.id })
      .from(notifications)
      .where(
        and(
          eq(notifications.companyId, company.id),
          eq(notifications.dedupeKey, dedupeKey),
        ),
      )
      .limit(1);
    if (existingNotif) {
      return NextResponse.json({
        ok: true,
        duplicate: true,
        provider: normalized.provider,
        externalOrderId: normalized.externalOrderId,
      });
    }

    // Find or create matching client (dedupe by phone or email)
    let clientId: string | null = null;
    const clientMatchClauses = [];
    if (normalized.customerPhone) {
      clientMatchClauses.push(eq(clients.phone, normalized.customerPhone));
    }
    if (normalized.customerEmail) {
      clientMatchClauses.push(eq(clients.email, normalized.customerEmail));
    }

    if (clientMatchClauses.length > 0) {
      const [foundClient] = await db
        .select({ id: clients.id })
        .from(clients)
        .where(
          and(
            eq(clients.companyId, company.id),
            or(...clientMatchClauses),
          ),
        )
        .limit(1);
      if (foundClient) clientId = foundClient.id;
    }

    if (!clientId) {
      const [createdClient] = await db
        .insert(clients)
        .values({
          companyId: company.id,
          name: normalized.customerName,
          companyName: normalized.customerName,
          email: normalized.customerEmail,
          phone: normalized.customerPhone,
          source: normalized.provider,
          status: "active",
          lastContactAt: new Date(),
        })
        .returning({ id: clients.id });
      clientId = createdClient?.id ?? null;
    }

    const orderNumber = await nextAtomicDocumentNumber(company.id, "ORD");
    const [createdOrder] = await db
      .insert(orders)
      .values({
        companyId: company.id,
        clientId,
        orderNumber,
        title: normalized.title,
        status: normalized.status,
        amount: String(normalized.amount.toFixed(2)),
        channel: normalized.provider,
        items: normalized.items,
        notes: normalized.notes,
      })
      .returning();

    await db.insert(notifications).values({
      companyId: company.id,
      kind: "important",
      title: `طلب جديد من ${normalized.provider === "salla" ? "سلة" : normalized.provider === "zid" ? "زد" : "المتجر"}: ${orderNumber}`,
      body: `${normalized.customerName} — ${normalized.amount.toFixed(2)} ${normalized.currency}`,
      href: "/dashboard/orders",
      dedupeKey,
    });

    await logActivity(
      company.id,
      "order",
      `استيراد ${normalized.title}`,
      `${normalized.customerName} — ${normalized.amount.toFixed(2)} ${normalized.currency}`,
      true,
      normalized.provider === "salla" ? "سلة" : normalized.provider === "zid" ? "زد" : "متجر إلكتروني",
    );

    return NextResponse.json(
      {
        ok: true,
        duplicate: false,
        orderId: createdOrder?.id,
        orderNumber,
        clientId,
        provider: normalized.provider,
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("Store webhook error:", error);
    return NextResponse.json({ error: "تعذر معالجة طلب المتجر" }, { status: 500 });
  }
}
