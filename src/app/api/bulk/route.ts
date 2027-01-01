import { NextResponse } from "next/server";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { clients, tasks } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { writeAuditLog } from "@/lib/audit";
import { assertPermission } from "@/lib/permissions";

export async function POST(request: Request) {
  try {
    const auth = await requireAuth();
    const cid = auth.user.companyId;
    const body = (await request.json()) as {
      entity?: "clients" | "tasks";
      ids?: string[];
      patch?: Record<string, unknown>;
      preview?: boolean;
    };

    const ids = Array.isArray(body.ids) ? body.ids.filter(Boolean).slice(0, 100) : [];
    if (!ids.length || !body.entity || !body.patch) {
      return NextResponse.json({ error: "اختر سجلاً واحداً على الأقل وحدد الإجراء" }, { status: 400 });
    }

    if (body.entity === "clients") {
      assertPermission(auth.user.role, "clients:write");
      const update: Partial<typeof clients.$inferInsert> = { updatedAt: new Date() };
      if (["lead", "active", "at_risk", "inactive"].includes(String(body.patch.status))) {
        update.status = String(body.patch.status);
      }
      if (["standard", "vip"].includes(String(body.patch.segment))) {
        update.segment = String(body.patch.segment);
      }
      if (body.preview) {
        const matched = await db
          .select({ id: clients.id, companyName: clients.companyName, status: clients.status, segment: clients.segment })
          .from(clients)
          .where(and(eq(clients.companyId, cid), inArray(clients.id, ids)));
        return NextResponse.json({ preview: true, count: matched.length, records: matched, update });
      }
      const updated = await db
        .update(clients)
        .set(update)
        .where(and(eq(clients.companyId, cid), inArray(clients.id, ids)))
        .returning({ id: clients.id });
      await writeAuditLog({ companyId: cid, actorUserId: auth.user.id, actorName: auth.user.name, entityType: "bulk_clients", entityId: `${updated.length}`, action: "update", after: { ids, update } });
      return NextResponse.json({ ok: true, count: updated.length });
    }

    if (body.entity === "tasks") {
      assertPermission(auth.user.role, "tasks:write");
      const update: Partial<typeof tasks.$inferInsert> = { updatedAt: new Date() };
      if (["open", "in_progress", "done"].includes(String(body.patch.status))) {
        update.status = String(body.patch.status);
      }
      if (["low", "normal", "high", "urgent"].includes(String(body.patch.priority))) {
        update.priority = String(body.patch.priority);
      }
      if (typeof body.patch.assignedTo === "string" && body.patch.assignedTo.trim()) {
        update.assignedTo = body.patch.assignedTo.trim();
      }
      if (body.preview) {
        const matched = await db
          .select({ id: tasks.id, title: tasks.title, status: tasks.status })
          .from(tasks)
          .where(and(eq(tasks.companyId, cid), inArray(tasks.id, ids)));
        return NextResponse.json({ preview: true, count: matched.length, records: matched, update });
      }
      const updated = await db
        .update(tasks)
        .set(update)
        .where(and(eq(tasks.companyId, cid), inArray(tasks.id, ids)))
        .returning({ id: tasks.id });
      await writeAuditLog({ companyId: cid, actorUserId: auth.user.id, actorName: auth.user.name, entityType: "bulk_tasks", entityId: `${updated.length}`, action: "update", after: { ids, update } });
      return NextResponse.json({ ok: true, count: updated.length });
    }

    return NextResponse.json({ error: "نوع غير مدعوم" }, { status: 400 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "تعذر تنفيذ العملية الجماعية" }, { status: 400 });
  }
}
