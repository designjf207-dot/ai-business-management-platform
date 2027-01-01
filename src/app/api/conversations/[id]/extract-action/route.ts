import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { clients, conversations } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { extractActionFromMessage } from "@/lib/message-to-action";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAuth();
    const { id } = await context.params;
    const body = (await request.json().catch(() => ({}))) as { messageBody?: string };
    const messageBody = typeof body.messageBody === "string" ? body.messageBody.trim() : "";

    if (!messageBody) {
      return NextResponse.json({ error: "نص الرسالة مطلوب للتحليل" }, { status: 400 });
    }

    const [conv] = await db
      .select({ id: conversations.id, clientId: conversations.clientId })
      .from(conversations)
      .where(and(eq(conversations.id, id), eq(conversations.companyId, auth.user.companyId)))
      .limit(1);

    if (!conv) {
      return NextResponse.json({ error: "المحادثة غير موجودة" }, { status: 404 });
    }

    let clientName = "";
    if (conv.clientId) {
      const [client] = await db
        .select({ name: clients.name, companyName: clients.companyName })
        .from(clients)
        .where(and(eq(clients.id, conv.clientId), eq(clients.companyId, auth.user.companyId)))
        .limit(1);
      clientName = client?.companyName || client?.name || "";
    }

    const suggestion = await extractActionFromMessage(messageBody, clientName);
    return NextResponse.json({ ok: true, suggestion, clientId: conv.clientId });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "الجلسة منتهية" }, { status: 401 });
    }
    return NextResponse.json({ error: "تعذر تحليل الرسالة" }, { status: 500 });
  }
}
