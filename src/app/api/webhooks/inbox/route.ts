import { NextResponse } from "next/server";
import { and, eq, ne, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { clients, conversations, messages } from "@/db/schema";
import { logActivity } from "@/lib/resource-service";
import { normalizeInstagramHandle } from "@/lib/utils";

export async function POST(request: Request) {
  const configuredToken = process.env.INBOX_WEBHOOK_TOKEN;
  if (!configuredToken) return NextResponse.json({ error: "Inbound webhook is not configured" }, { status: 503 });
  const authorization = request.headers.get("authorization");
  if (authorization !== `Bearer ${configuredToken}`) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const input = await request.json();
    const companyId = String(input.companyId || "");
    const body = String(input.message || "").trim();
    const channel = String(input.channel || "whatsapp");
    const customer = input.customer || {};
    const email = String(customer.email || "").trim().toLowerCase();
    const phone = String(customer.phone || "").trim();
    const instagramHandle = normalizeInstagramHandle(
      String(customer.instagramHandle || customer.instagram || ""),
    );
    const name = String(customer.name || "عميل").trim();
    const companyName = String(customer.companyName || name).trim();
    if (!companyId || !body || !["whatsapp", "messenger", "email", "instagram", "web"].includes(channel)) return NextResponse.json({ error: "companyId, message, and a supported channel are required" }, { status: 400 });
    if (body.length > 5000) return NextResponse.json({ error: "Message exceeds 5000 characters" }, { status: 400 });
    const externalId = input.externalId ? String(input.externalId) : null;
    if (externalId) {
      const [existing] = await db.select({ id: messages.id, conversationId: messages.conversationId }).from(messages).innerJoin(conversations, eq(messages.conversationId, conversations.id)).where(and(eq(messages.externalId, externalId), eq(conversations.companyId, companyId))).limit(1);
      if (existing) return NextResponse.json({ ok: true, duplicate: true, conversationId: existing.conversationId, messageId: existing.id });
    }
    const result = await db.transaction(async (tx) => {
      let client =
        email || phone || instagramHandle
          ? (
              await tx
                .select()
                .from(clients)
                .where(
                  and(
                    eq(clients.companyId, companyId),
                    or(
                      email ? eq(clients.email, email) : undefined,
                      phone ? eq(clients.phone, phone) : undefined,
                      instagramHandle
                        ? eq(clients.instagramHandle, instagramHandle)
                        : undefined,
                    ),
                  ),
                )
                .limit(1)
            )[0]
          : undefined;
      if (!client) {
        [client] = await tx
          .insert(clients)
          .values({
            companyId,
            name,
            companyName,
            email,
            phone,
            instagramHandle,
            status: "lead",
            notes: "أُنشئ الملف تلقائياً من رسالة واردة عبر webhook.",
          })
          .returning();
      } else {
        [client] = await tx
          .update(clients)
          .set({
            lastContactAt: new Date(),
            updatedAt: new Date(),
            ...(!client.instagramHandle && instagramHandle ? { instagramHandle } : {}),
            ...(!client.email && email ? { email } : {}),
          })
          .where(eq(clients.id, client.id))
          .returning();
      }
      let conversation = (await tx.select().from(conversations).where(and(eq(conversations.companyId, companyId), eq(conversations.clientId, client.id), eq(conversations.channel, channel), ne(conversations.status, "resolved"))).limit(1))[0];
      if (!conversation) {
        [conversation] = await tx.insert(conversations).values({ companyId, clientId: client.id, channel, subject: String(input.subject || `رسالة ${channel} من ${companyName}`), status: "open", priority: String(input.priority || "normal"), unreadCount: 0 }).returning();
      }
      const [message] = await tx.insert(messages).values({ conversationId: conversation.id, direction: "inbound", senderName: name, body, language: /[\u0600-\u06FF]/.test(body) ? "ar" : "en", deliveryStatus: "received", externalId }).returning();
      await tx.update(conversations).set({ lastMessageAt: new Date(), status: "open", unreadCount: sql`${conversations.unreadCount} + 1` }).where(eq(conversations.id, conversation.id));
      return { client, conversation, message };
    });
    await logActivity(companyId, "message", `رسالة واردة من ${result.client.companyName}`, body.slice(0, 240), true);
    return NextResponse.json({ ok: true, conversationId: result.conversation.id, clientId: result.client.id, messageId: result.message.id }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not process inbound message" }, { status: 400 });
  }
}
