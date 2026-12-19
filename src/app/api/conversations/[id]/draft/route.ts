import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { generateConversationDraft } from "@/lib/assistant";

type Context = { params: Promise<{ id: string }> };

export async function POST(_request: Request, context: Context) {
  try {
    const auth = await requireAuth();
    if (!auth.company.autoReplies) return NextResponse.json({ error: "مسودات الرد الذكية معطلة من إعدادات الشركة" }, { status: 403 });
    const { id } = await context.params;
    const result = await generateConversationDraft(auth.user.companyId, id);
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "تعذر تجهيز المسودة" }, { status: 400 });
  }
}
