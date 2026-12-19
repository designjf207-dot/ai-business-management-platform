import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { runAssistant } from "@/lib/assistant";

export async function POST(request: Request) {
  try {
    const auth = await requireAuth();
    const body = await request.json();
    const command = String(body.command || "").trim();
    if (command.length < 2) return NextResponse.json({ error: "اكتب أمراً أو سؤالاً للمساعد" }, { status: 400 });
    if (command.length > 1000) return NextResponse.json({ error: "الأمر طويل جداً" }, { status: 400 });
    const result = await runAssistant(auth.user.companyId, auth.user.id, command);
    return NextResponse.json(result);
  } catch (error) {
    const unauthorized = error instanceof Error && error.message === "UNAUTHORIZED";
    return NextResponse.json({ error: unauthorized ? "الجلسة منتهية" : error instanceof Error ? error.message : "تعذر تنفيذ الأمر" }, { status: unauthorized ? 401 : 400 });
  }
}
