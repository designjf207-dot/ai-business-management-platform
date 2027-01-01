import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { assistantActions } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { writeAuditLog } from "@/lib/audit";
import { createResource } from "@/lib/resource-service";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAuth();
    const { id } = await context.params;
    const cid = auth.user.companyId;
    const body = (await request.json()) as { decision?: "approve" | "reject" };
    const decision = body.decision === "reject" ? "reject" : "approve";

    const [action] = await db
      .select()
      .from(assistantActions)
      .where(and(eq(assistantActions.id, id), eq(assistantActions.companyId, cid)))
      .limit(1);

    if (!action) return NextResponse.json({ error: "الإجراء غير موجود" }, { status: 404 });
    if (action.status !== "pending") {
      return NextResponse.json({ error: "تم البتّ في هذا الإجراء بالفعل" }, { status: 409 });
    }

    if (decision === "reject") {
      const [updated] = await db
        .update(assistantActions)
        .set({ status: "rejected", decidedAt: new Date() })
        .where(eq(assistantActions.id, id))
        .returning();
      return NextResponse.json({ ok: true, action: updated });
    }

    const payload = (action.payloadJson || {}) as Record<string, unknown>;
    let created: unknown = null;

    if (action.toolName === "create_task") {
      created = await createResource("tasks", cid, payload);
    } else if (action.toolName === "create_quote") {
      created = await createResource("invoices", cid, { ...payload, kind: "quote", status: "draft" });
    } else if (action.toolName === "create_invoice") {
      created = await createResource("invoices", cid, { ...payload, kind: "invoice", status: "draft" });
    } else if (action.toolName === "create_client") {
      created = await createResource("clients", cid, payload);
    } else {
      created = await createResource("tasks", cid, {
        title: action.title,
        description: action.summary,
        category: "general",
        priority: "normal",
      });
    }

    const [updated] = await db
      .update(assistantActions)
      .set({
        status: "executed",
        decidedAt: new Date(),
        resultJson: { created },
      })
      .where(eq(assistantActions.id, id))
      .returning();

    await writeAuditLog({
      companyId: cid,
      actorUserId: auth.user.id,
      actorName: auth.user.name,
      entityType: "assistant_action_approved",
      entityId: id,
      action: "update",
      after: { toolName: action.toolName, result: created },
    });

    return NextResponse.json({ ok: true, action: updated, created });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "تعذر تنفيذ الإجراء" },
      { status: 400 },
    );
  }
}
