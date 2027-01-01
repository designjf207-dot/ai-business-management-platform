import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  appointments,
  clients,
  conversations,
  invoices,
  opportunities,
  orders,
  payments,
  tasks,
} from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { writeAuditLog } from "@/lib/audit";
import { findDuplicateClients } from "@/lib/duplicates";
import { assertPermission } from "@/lib/permissions";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const auth = await requireAuth();
    assertPermission(auth.user.role, "clients:read");
    const rows = await db.select().from(clients).where(eq(clients.companyId, auth.user.companyId));
    return NextResponse.json({ groups: findDuplicateClients(rows) });
  } catch {
    return NextResponse.json({ error: "تعذر فحص التكرارات" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuth();
    assertPermission(auth.user.role, "clients:delete");
    const cid = auth.user.companyId;
    const body = (await request.json()) as { primaryId?: string; duplicateId?: string };
    const primaryId = String(body.primaryId || "");
    const duplicateId = String(body.duplicateId || "");
    if (!primaryId || !duplicateId || primaryId === duplicateId) {
      return NextResponse.json({ error: "اختر ملفين مختلفين للدمج" }, { status: 400 });
    }

    const [primary] = await db.select().from(clients).where(and(eq(clients.id, primaryId), eq(clients.companyId, cid))).limit(1);
    const [dup] = await db.select().from(clients).where(and(eq(clients.id, duplicateId), eq(clients.companyId, cid))).limit(1);
    if (!primary || !dup) return NextResponse.json({ error: "أحد الملفين غير موجود" }, { status: 404 });

    // Move all relational references safely inside transaction
    await db.transaction(async (tx) => {
      await tx.update(orders).set({ clientId: primary.id }).where(and(eq(orders.companyId, cid), eq(orders.clientId, dup.id)));
      await tx.update(invoices).set({ clientId: primary.id }).where(and(eq(invoices.companyId, cid), eq(invoices.clientId, dup.id)));
      await tx.update(conversations).set({ clientId: primary.id }).where(and(eq(conversations.companyId, cid), eq(conversations.clientId, dup.id)));
      await tx.update(appointments).set({ clientId: primary.id }).where(and(eq(appointments.companyId, cid), eq(appointments.clientId, dup.id)));
      await tx.update(opportunities).set({ clientId: primary.id }).where(and(eq(opportunities.companyId, cid), eq(opportunities.clientId, dup.id)));
      await tx.update(payments).set({ clientId: primary.id }).where(and(eq(payments.companyId, cid), eq(payments.clientId, dup.id)));
      await tx.update(tasks).set({ relatedId: primary.id }).where(and(eq(tasks.companyId, cid), eq(tasks.relatedType, "client"), eq(tasks.relatedId, dup.id)));

      const mergedTags = [...new Set([...(primary.tags || []), ...(dup.tags || [])])].slice(0, 12);
      const mergedNotes = [primary.notes, dup.notes].filter(Boolean).join("\n---\n");

      await tx.update(clients).set({
        email: primary.email || dup.email,
        phone: primary.phone || dup.phone,
        instagramHandle: primary.instagramHandle || dup.instagramHandle,
        instagramId: primary.instagramId || dup.instagramId,
        messengerPsid: primary.messengerPsid || dup.messengerPsid,
        segment: primary.segment === "vip" || dup.segment === "vip" ? "vip" : primary.segment,
        tags: mergedTags,
        notes: mergedNotes,
        lifetimeValue: String(Number(primary.lifetimeValue || 0) + Number(dup.lifetimeValue || 0)),
        updatedAt: new Date(),
      }).where(eq(clients.id, primary.id));

      await tx.delete(clients).where(and(eq(clients.id, dup.id), eq(clients.companyId, cid)));
    });

    await writeAuditLog({
      companyId: cid,
      actorUserId: auth.user.id,
      actorName: auth.user.name,
      entityType: "client_merge",
      entityId: primary.id,
      action: "update",
      before: { primary, duplicate: dup },
      after: { mergedInto: primary.id, removed: dup.id },
    });

    return NextResponse.json({ ok: true, mergedInto: primary.id });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "تعذر الدمج" }, { status: 500 });
  }
}
