import { NextResponse } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { memoryItems } from "@/db/schema";
import { requireAuth } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const auth = await requireAuth();
    const q = (new URL(request.url).searchParams.get("q") || "").trim().toLowerCase();
    const rows = await db
      .select()
      .from(memoryItems)
      .where(eq(memoryItems.companyId, auth.user.companyId))
      .orderBy(desc(memoryItems.occurredAt))
      .limit(100);
    const filtered = q
      ? rows.filter((r) => `${r.title} ${r.content} ${r.kind}`.toLowerCase().includes(q))
      : rows;
    return NextResponse.json({ items: filtered });
  } catch {
    return NextResponse.json({ error: "تعذر تحميل ذاكرة الأعمال" }, { status: 401 });
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuth();
    const body = (await request.json()) as Record<string, unknown>;
    const title = String(body.title || "").trim();
    const content = String(body.content || "").trim();
    if (!title || !content) return NextResponse.json({ error: "العنوان والمحتوى مطلوبان" }, { status: 400 });

    const [record] = await db
      .insert(memoryItems)
      .values({
        companyId: auth.user.companyId,
        sourceType: String(body.sourceType || "manual"),
        sourceId: String(body.sourceId || ""),
        kind: ["decision", "commitment", "note", "summary"].includes(String(body.kind)) ? String(body.kind) : "note",
        title,
        content,
        occurredAt: body.occurredAt ? new Date(String(body.occurredAt)) : new Date(),
      })
      .returning();
    return NextResponse.json({ record }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "تعذر حفظ الذاكرة" }, { status: 400 });
  }
}

export async function DELETE(request: Request) {
  try {
    const auth = await requireAuth();
    const id = new URL(request.url).searchParams.get("id") || "";
    if (!id) return NextResponse.json({ error: "المعرّف مطلوب" }, { status: 400 });
    await db.delete(memoryItems).where(and(eq(memoryItems.id, id), eq(memoryItems.companyId, auth.user.companyId)));
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "تعذر الحذف" }, { status: 400 });
  }
}
