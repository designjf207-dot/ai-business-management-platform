import { NextResponse } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { clients, opportunities } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { writeAuditLog } from "@/lib/audit";
import { assertPermission } from "@/lib/permissions";
import { createResource } from "@/lib/resource-service";

export const dynamic = "force-dynamic";

const STAGES = new Set(["lead", "qualified", "proposal", "negotiation", "won", "lost"]);
const STAGE_PROB: Record<string, number> = {
  lead: 20,
  qualified: 40,
  proposal: 60,
  negotiation: 80,
  won: 100,
  lost: 0,
};

export async function GET() {
  try {
    const auth = await requireAuth();
    assertPermission(auth.user.role, "orders:read");
    const rows = await db
      .select()
      .from(opportunities)
      .where(eq(opportunities.companyId, auth.user.companyId))
      .orderBy(desc(opportunities.updatedAt));
    return NextResponse.json({ opportunities: rows });
  } catch {
    return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuth();
    assertPermission(auth.user.role, "orders:write");
    const body = (await request.json()) as Record<string, unknown>;
    const cid = auth.user.companyId;

    // One-click convert Opportunity -> Quote or Order
    if (body.convertTo && body.id) {
      const [opp] = await db
        .select()
        .from(opportunities)
        .where(and(eq(opportunities.id, String(body.id)), eq(opportunities.companyId, cid)))
        .limit(1);
      if (!opp) return NextResponse.json({ error: "الفرصة غير موجودة" }, { status: 404 });

      if (body.convertTo === "quote") {
        const quote = await createResource("invoices", cid, {
          kind: "quote",
          clientId: opp.clientId || "",
          status: "draft",
          items: [{ description: opp.title, quantity: 1, unitPrice: Number(opp.value) }],
          notes: `محوّل تلقائياً من فرصة البيع: ${opp.title}`,
        });
        await db.update(opportunities).set({ stage: "proposal", probability: 60, updatedAt: new Date() }).where(eq(opportunities.id, opp.id));
        return NextResponse.json({ converted: "quote", record: quote }, { status: 201 });
      }
      if (body.convertTo === "order") {
        const order = await createResource("orders", cid, {
          clientId: opp.clientId || "",
          title: opp.title,
          status: "confirmed",
          amount: Number(opp.value),
          assignedTo: opp.ownerName || auth.user.name,
          items: [{ description: opp.title, quantity: 1, unitPrice: Number(opp.value) }],
          notes: `محوّل تلقائياً من فرصة البيع: ${opp.title}`,
        });
        await db.update(opportunities).set({ stage: "won", probability: 100, updatedAt: new Date() }).where(eq(opportunities.id, opp.id));
        return NextResponse.json({ converted: "order", record: order }, { status: 201 });
      }
    }

    const title = String(body.title || "").trim();
    if (!title) return NextResponse.json({ error: "عنوان الفرصة مطلوب" }, { status: 400 });
    const stage = STAGES.has(String(body.stage || "lead")) ? String(body.stage || "lead") : "lead";
    let clientId: string | null = null;
    if (body.clientId) {
      const [c] = await db.select({ id: clients.id }).from(clients).where(and(eq(clients.id, String(body.clientId)), eq(clients.companyId, cid))).limit(1);
      if (c) clientId = c.id;
    }

    const [record] = await db
      .insert(opportunities)
      .values({
        companyId: cid,
        clientId,
        title,
        stage,
        value: String(Math.max(0, Number(body.value || 0))),
        probability: body.probability !== undefined ? Math.min(100, Math.max(0, Number(body.probability))) : STAGE_PROB[stage],
        expectedCloseAt: body.expectedCloseAt ? new Date(String(body.expectedCloseAt)) : null,
        lostReason: String(body.lostReason || "").trim(),
        ownerName: String(body.ownerName || auth.user.name).trim(),
        source: String(body.source || "manual"),
        notes: String(body.notes || "").trim(),
      })
      .returning();

    await writeAuditLog({ companyId: cid, actorUserId: auth.user.id, actorName: auth.user.name, entityType: "opportunity", entityId: record.id, action: "create", after: record });
    return NextResponse.json({ record }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "تعذر إنشاء الفرصة" }, { status: 400 });
  }
}

export async function PATCH(request: Request) {
  try {
    const auth = await requireAuth();
    assertPermission(auth.user.role, "orders:write");
    const body = (await request.json()) as Record<string, unknown>;
    const id = String(body.id || "");
    if (!id) return NextResponse.json({ error: "المعرّف مطلوب" }, { status: 400 });

    const stage = body.stage !== undefined && STAGES.has(String(body.stage)) ? String(body.stage) : undefined;
    const [updated] = await db
      .update(opportunities)
      .set({
        ...(stage ? { stage, probability: body.probability !== undefined ? Number(body.probability) : STAGE_PROB[stage] } : {}),
        ...(body.title !== undefined ? { title: String(body.title).trim() } : {}),
        ...(body.value !== undefined ? { value: String(Math.max(0, Number(body.value || 0))) } : {}),
        ...(body.lostReason !== undefined ? { lostReason: String(body.lostReason).trim() } : {}),
        ...(body.notes !== undefined ? { notes: String(body.notes).trim() } : {}),
        updatedAt: new Date(),
      })
      .where(and(eq(opportunities.id, id), eq(opportunities.companyId, auth.user.companyId)))
      .returning();

    if (!updated) return NextResponse.json({ error: "الفرصة غير موجودة" }, { status: 404 });
    return NextResponse.json({ record: updated });
  } catch {
    return NextResponse.json({ error: "تعذر التحديث" }, { status: 400 });
  }
}

export async function DELETE(request: Request) {
  try {
    const auth = await requireAuth();
    assertPermission(auth.user.role, "orders:delete");
    const id = new URL(request.url).searchParams.get("id") || "";
    if (!id) return NextResponse.json({ error: "المعرّف مطلوب" }, { status: 400 });
    await db.delete(opportunities).where(and(eq(opportunities.id, id), eq(opportunities.companyId, auth.user.companyId)));
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "تعذر الحذف" }, { status: 400 });
  }
}
