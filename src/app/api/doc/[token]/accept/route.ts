import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { clients, invoices, notifications } from "@/db/schema";
import { logActivity } from "@/lib/resource-service";
import { verifyDocumentShareToken } from "@/lib/share-link";

export const dynamic = "force-dynamic";

export async function POST(
  _request: Request,
  context: { params: Promise<{ token: string }> },
) {
  try {
    const { token } = await context.params;
    const verified = verifyDocumentShareToken(token);
    if (!verified) {
      return NextResponse.json(
        { error: "الرابط غير صالح أو منتهي الصلاحية" },
        { status: 401 },
      );
    }

    const [invoice] = await db
      .select()
      .from(invoices)
      .where(and(eq(invoices.id, verified.id), eq(invoices.companyId, verified.co)))
      .limit(1);

    if (!invoice) {
      return NextResponse.json({ error: "المستند غير موجود" }, { status: 404 });
    }
    if (invoice.kind !== "quote") {
      return NextResponse.json(
        { error: "هذا الإجراء متاح لعروض الأسعار فقط" },
        { status: 400 },
      );
    }
    if (invoice.status === "accepted") {
      return NextResponse.json({ ok: true, alreadyAccepted: true, status: "accepted" });
    }

    await db
      .update(invoices)
      .set({ status: "accepted", updatedAt: new Date() })
      .where(and(eq(invoices.id, invoice.id), eq(invoices.companyId, verified.co)));

    let clientLabel = "العميل";
    if (invoice.clientId) {
      const [client] = await db
        .select({ companyName: clients.companyName, name: clients.name })
        .from(clients)
        .where(and(eq(clients.id, invoice.clientId), eq(clients.companyId, verified.co)))
        .limit(1);
      if (client) clientLabel = client.companyName || client.name || "العميل";
    }

    await db.insert(notifications).values({
      companyId: verified.co,
      kind: "important",
      title: `تم قبول عرض السعر ${invoice.documentNumber}`,
      body: `وافق ${clientLabel} على عرض السعر عبر رابط المشاركة المباشر.`,
      href: "/dashboard/billing",
      dedupeKey: `quote-accepted:${invoice.id}`,
    });

    await logActivity(
      verified.co,
      "invoice",
      `قبول عرض السعر ${invoice.documentNumber}`,
      `تمت الموافقة من ${clientLabel} عبر رابط المشاركة المباشر.`,
      false,
      clientLabel,
    );

    return NextResponse.json({ ok: true, alreadyAccepted: false, status: "accepted" });
  } catch (error) {
    console.error("Quote accept error:", error);
    return NextResponse.json({ error: "تعذر تسجيل قبول العرض" }, { status: 500 });
  }
}
