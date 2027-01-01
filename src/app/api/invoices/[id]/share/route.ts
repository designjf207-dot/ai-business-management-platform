import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { invoices } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { createDocumentShareToken } from "@/lib/share-link";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAuth();
    const { id } = await context.params;

    const [invoice] = await db
      .select({ id: invoices.id, companyId: invoices.companyId })
      .from(invoices)
      .where(and(eq(invoices.id, id), eq(invoices.companyId, auth.user.companyId)))
      .limit(1);

    if (!invoice) {
      return NextResponse.json({ error: "المستند غير موجود" }, { status: 404 });
    }

    const { token, expiresAt } = createDocumentShareToken(invoice.id, invoice.companyId, 30);
    const origin =
      process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") ||
      new URL(request.url).origin;
    const url = `${origin}/doc/${token}`;

    return NextResponse.json({ ok: true, token, url, expiresAt });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "الجلسة منتهية" }, { status: 401 });
    }
    return NextResponse.json({ error: "تعذر إنشاء رابط المشاركة" }, { status: 500 });
  }
}
