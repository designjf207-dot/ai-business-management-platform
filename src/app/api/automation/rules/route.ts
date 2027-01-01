import { NextResponse } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { assistantActions, automationRules, automationRuns } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { assertPermission } from "@/lib/permissions";
import { AI_AGENTS, DEFAULT_RULES, executeCompanyRules } from "@/lib/rules-engine";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const auth = await requireAuth();
    const cid = auth.user.companyId;
    let rules = await db
      .select()
      .from(automationRules)
      .where(eq(automationRules.companyId, cid))
      .orderBy(desc(automationRules.createdAt));

    if (rules.length === 0) {
      await db.insert(automationRules).values(DEFAULT_RULES.map((r) => ({ companyId: cid, ...r })));
      rules = await db
        .select()
        .from(automationRules)
        .where(eq(automationRules.companyId, cid))
        .orderBy(desc(automationRules.createdAt));
    }

    const [runs, pendingActions] = await Promise.all([
      db.select().from(automationRuns).where(eq(automationRuns.companyId, cid)).orderBy(desc(automationRuns.createdAt)).limit(40),
      db.select().from(assistantActions).where(eq(assistantActions.companyId, cid)).orderBy(desc(assistantActions.createdAt)).limit(30),
    ]);

    return NextResponse.json({ agents: AI_AGENTS, rules, runs, actions: pendingActions });
  } catch {
    return NextResponse.json({ error: "تعذر تحميل مركز الأتمتة" }, { status: 401 });
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuth();
    assertPermission(auth.user.role, "automation:run");
    const cid = auth.user.companyId;
    const body = (await request.json()) as Record<string, unknown>;

    if (body.runNow) {
      const result = await executeCompanyRules(cid);
      return NextResponse.json({ ok: true, ...result });
    }

    const name = String(body.name || "").trim();
    const triggerEvent = String(body.triggerEvent || "invoice_overdue");
    if (!name) return NextResponse.json({ error: "اسم القاعدة مطلوب" }, { status: 400 });

    const [record] = await db
      .insert(automationRules)
      .values({
        companyId: cid,
        name,
        agentKey: String(body.agentKey || "operations"),
        triggerEvent,
        conditionsJson: (body.conditionsJson as Record<string, unknown>) || {},
        actionsJson: [{ type: body.approvalRequired ? "queue_approval" : "create_task" }],
        enabled: true,
        approvalRequired: Boolean(body.approvalRequired),
      })
      .returning();
    return NextResponse.json({ record }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "تعذر التنفيذ" }, { status: 400 });
  }
}

export async function PATCH(request: Request) {
  try {
    const auth = await requireAuth();
    assertPermission(auth.user.role, "automation:run");
    const body = (await request.json()) as { id?: string; enabled?: boolean; approvalRequired?: boolean };
    if (!body.id) return NextResponse.json({ error: "المعرّف مطلوب" }, { status: 400 });

    const [updated] = await db
      .update(automationRules)
      .set({
        ...(body.enabled !== undefined ? { enabled: Boolean(body.enabled) } : {}),
        ...(body.approvalRequired !== undefined ? { approvalRequired: Boolean(body.approvalRequired) } : {}),
        updatedAt: new Date(),
      })
      .where(and(eq(automationRules.id, body.id), eq(automationRules.companyId, auth.user.companyId)))
      .returning();

    return NextResponse.json({ record: updated });
  } catch {
    return NextResponse.json({ error: "تعذر التحديث" }, { status: 400 });
  }
}

export async function DELETE(request: Request) {
  try {
    const auth = await requireAuth();
    assertPermission(auth.user.role, "automation:run");
    const id = new URL(request.url).searchParams.get("id") || "";
    if (!id) return NextResponse.json({ error: "المعرّف مطلوب" }, { status: 400 });
    await db.delete(automationRules).where(and(eq(automationRules.id, id), eq(automationRules.companyId, auth.user.companyId)));
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "تعذر الحذف" }, { status: 400 });
  }
}
