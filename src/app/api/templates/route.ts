import { NextResponse } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { templates } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { DEFAULT_TEMPLATES } from "@/lib/default-templates";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const auth = await requireAuth();
    const cid = auth.user.companyId;
    let rows = await db
      .select()
      .from(templates)
      .where(eq(templates.companyId, cid))
      .orderBy(desc(templates.updatedAt));

    if (rows.length === 0) {
      await db.insert(templates).values(
        DEFAULT_TEMPLATES.map((t) => ({
          companyId: cid,
          kind: t.kind,
          name: t.name,
          subject: t.subject,
          body: t.body,
          variables: t.variables,
          isSystem: true,
        })),
      );
      rows = await db
        .select()
        .from(templates)
        .where(eq(templates.companyId, cid))
        .orderBy(desc(templates.updatedAt));
    }

    return NextResponse.json({ templates: rows });
  } catch {
    return NextResponse.json({ error: "تعذر تحميل القوالب" }, { status: 401 });
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuth();
    const body = (await request.json()) as Record<string, unknown>;
    const name = String(body.name || "").trim();
    const content = String(body.body || "").trim();
    if (!name || !content) return NextResponse.json({ error: "اسم القالب ومحتواه مطلوبان" }, { status: 400 });

    const detectedVars = [...new Set([...content.matchAll(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g)].map((m) => m[1]))];
    const [record] = await db
      .insert(templates)
      .values({
        companyId: auth.user.companyId,
        kind: String(body.kind || "followup"),
        name,
        subject: String(body.subject || "").trim(),
        body: content,
        variables: detectedVars,
        isSystem: false,
      })
      .returning();
    return NextResponse.json({ record }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "تعذر حفظ القالب" }, { status: 400 });
  }
}

export async function DELETE(request: Request) {
  try {
    const auth = await requireAuth();
    const id = new URL(request.url).searchParams.get("id") || "";
    if (!id) return NextResponse.json({ error: "المعرّف مطلوب" }, { status: 400 });
    await db.delete(templates).where(and(eq(templates.id, id), eq(templates.companyId, auth.user.companyId)));
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "تعذر الحذف" }, { status: 400 });
  }
}
