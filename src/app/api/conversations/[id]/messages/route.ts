import { NextResponse } from "next/server";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { clients, conversations, messages } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { isWhatsAppConfigured, sendWhatsAppText } from "@/lib/whatsapp";

type Context = { params: Promise<{ id: string }> };

async function ownedConversation(id: string, companyId: string) {
  const [conversation] = await db.select().from(conversations).where(and(eq(conversations.id, id), eq(conversations.companyId, companyId))).limit(1);
  return conversation;
}

export async function GET(_request: Request, context: Context) {
  try {
    const auth = await requireAuth();
    const { id } = await context.params;
    if (!(await ownedConversation(id, auth.user.companyId))) return NextResponse.json({ error: "المحادثة غير موجودة" }, { status: 404 });
    const records = await db.select().from(messages).where(eq(messages.conversationId, id)).orderBy(asc(messages.createdAt));
    return NextResponse.json({ records });
  } catch {
    return NextResponse.json({ error: "تعذر تحميل الرسائل" }, { status: 401 });
  }
}

export async function POST(request: Request, context: Context) {
  try {
    const auth = await requireAuth();
    const { id } = await context.params;
    const conversation = await ownedConversation(id, auth.user.companyId);
    if (!conversation) return NextResponse.json({ error: "المحادثة غير موجودة" }, { status: 404 });
    const input = await request.json();
    const body = String(input.body || "").trim();
    if (!body) return NextResponse.json({ error: "لا يمكن إرسال رسالة فارغة" }, { status: 400 });
    if (body.length > 5000) return NextResponse.json({ error: "الرسالة أطول من الحد المسموح" }, { status: 400 });
    const [inserted] = await db.insert(messages).values({
      conversationId: id,
      body,
      direction: "outbound",
      senderName: auth.user.name,
      language: /[\u0600-\u06FF]/.test(body) ? "ar" : "en",
      isAi: Boolean(input.isAi),
      deliveryStatus: "recorded",
    }).returning();
    let record = inserted;
    let delivery = "recorded";
    let deliveryError: string | undefined;
    if (conversation.channel === "whatsapp" && isWhatsAppConfigured()) {
      const client = conversation.clientId ? (await db.select().from(clients).where(eq(clients.id, conversation.clientId)).limit(1))[0] : undefined;
      if (client?.phone) {
        const waResult = await sendWhatsAppText(client.phone, body);
        if (waResult.ok) {
          delivery = "delivered";
          record = (await db.update(messages).set({ deliveryStatus: "delivered", externalId: waResult.messageId }).where(eq(messages.id, inserted.id)).returning())[0];
        } else {
          delivery = "failed";
          deliveryError = waResult.error;
          record = (await db.update(messages).set({ deliveryStatus: "failed" }).where(eq(messages.id, inserted.id)).returning())[0];
        }
      } else {
        delivery = "failed";
        deliveryError = "رقم هاتف العميل غير مسجّل.";
        record = (await db.update(messages).set({ deliveryStatus: "failed" }).where(eq(messages.id, inserted.id)).returning())[0];
      }
    } else if (process.env.MESSAGE_WEBHOOK_URL) {
      const client = conversation.clientId ? (await db.select().from(clients).where(eq(clients.id, conversation.clientId)).limit(1))[0] : undefined;
      try {
        const response = await fetch(process.env.MESSAGE_WEBHOOK_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json", ...(process.env.MESSAGE_WEBHOOK_TOKEN ? { Authorization: `Bearer ${process.env.MESSAGE_WEBHOOK_TOKEN}` } : {}) },
          body: JSON.stringify({ event: "message.outbound", messageId: inserted.id, companyId: auth.user.companyId, conversation: { id, channel: conversation.channel, subject: conversation.subject }, client: client ? { name: client.name, companyName: client.companyName, email: client.email, phone: client.phone } : null, body, language: inserted.language }),
          signal: AbortSignal.timeout(12000),
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const providerResult = await response.json().catch(() => ({})) as { externalId?: string };
        delivery = "delivered";
        record = (await db.update(messages).set({ deliveryStatus: "delivered", externalId: providerResult.externalId || null }).where(eq(messages.id, inserted.id)).returning())[0];
      } catch (err) {
        delivery = "failed";
        deliveryError = err instanceof Error ? err.message : "فشل اتصال webhook";
        record = (await db.update(messages).set({ deliveryStatus: "failed" }).where(eq(messages.id, inserted.id)).returning())[0];
      }
    }
    await db.update(conversations).set({ lastMessageAt: new Date(), status: "pending", unreadCount: 0 }).where(eq(conversations.id, id));
    return NextResponse.json({ record, delivery, deliveryError }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "تعذر حفظ الرد" }, { status: 500 });
  }
}
