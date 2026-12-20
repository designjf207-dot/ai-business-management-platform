import { NextResponse } from "next/server";
import { and, asc, eq, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import { clients, companies, conversations, messages } from "@/db/schema";
import { logActivity } from "@/lib/resource-service";
import {
  normalizeWhatsAppPhone,
  verifyMetaSignature,
  verifyTokenMatches,
} from "@/lib/whatsapp";

export const dynamic = "force-dynamic";

type MetaWhatsAppMessage = {
  id?: string;
  from?: string;
  from_user_id?: string;
  type?: string;
  text?: { body?: string };
  button?: { text?: string };
  interactive?: {
    button_reply?: { title?: string };
    list_reply?: { title?: string };
  };
  caption?: string;
  image?: { caption?: string };
  document?: { filename?: string; caption?: string };
  location?: { name?: string; latitude?: number; longitude?: number };
};

type MetaWhatsAppStatus = {
  id?: string;
  status?: string;
};

type MetaWebhookPayload = {
  object?: string;
  entry?: Array<{
    changes?: Array<{
      field?: string;
      value?: {
        contacts?: Array<{
          wa_id?: string;
          user_id?: string;
          profile?: { name?: string };
        }>;
        messages?: MetaWhatsAppMessage[];
        statuses?: MetaWhatsAppStatus[];
      };
    }>;
  }>;
};

function extractMessageText(message: MetaWhatsAppMessage): string {
  switch (message.type) {
    case "text":
      return message.text?.body?.trim() || "";
    case "button":
      return message.button?.text?.trim() || "[زر واتساب]";
    case "interactive":
      return (
        message.interactive?.button_reply?.title?.trim() ||
        message.interactive?.list_reply?.title?.trim() ||
        "[رد تفاعلي]"
      );
    case "image":
      return message.image?.caption?.trim() || "[صورة عبر واتساب]";
    case "audio":
      return "[رسالة صوتية عبر واتساب]";
    case "video":
      return "[فيديو عبر واتساب]";
    case "document":
      return (
        message.document?.caption?.trim() ||
        `[مستند: ${message.document?.filename || "ملف"}]`
      );
    case "location":
      return message.location?.name
        ? `[موقع: ${message.location.name}]`
        : "[مشاركة موقع عبر واتساب]";
    case "sticker":
      return "[ملصق واتساب]";
    default:
      return message.caption?.trim() || `[رسالة واتساب: ${message.type || "unknown"}]`;
  }
}

async function resolveCompanyId(): Promise<string | null> {
  const configured = process.env.WHATSAPP_COMPANY_ID?.trim();
  if (configured) {
    const [found] = await db
      .select({ id: companies.id })
      .from(companies)
      .where(eq(companies.id, configured))
      .limit(1);
    if (found) return found.id;
    return null;
  }
  const [fallback] = await db
    .select({ id: companies.id })
    .from(companies)
    .orderBy(asc(companies.createdAt))
    .limit(1);
  return fallback?.id ?? null;
}

export async function GET(request: Request) {
  if (!process.env.WHATSAPP_VERIFY_TOKEN) {
    return new Response("WHATSAPP_VERIFY_TOKEN is not configured", { status: 503 });
  }
  const { searchParams } = new URL(request.url);
  const mode = searchParams.get("hub.mode");
  const token = searchParams.get("hub.verify_token");
  const challenge = searchParams.get("hub.challenge") ?? "";

  if (mode === "subscribe" && verifyTokenMatches(token)) {
    return new Response(challenge, {
      status: 200,
      headers: { "Content-Type": "text/plain" },
    });
  }
  return new Response("Forbidden", { status: 403 });
}

export async function POST(request: Request) {
  const rawBody = await request.text();
  if (!verifyMetaSignature(rawBody, request.headers.get("x-hub-signature-256"))) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  let payload: MetaWebhookPayload;
  try {
    payload = JSON.parse(rawBody) as MetaWebhookPayload;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (payload.object !== "whatsapp_business_account") {
    return NextResponse.json({ ok: true, ignored: true });
  }

  try {
    const companyId = await resolveCompanyId();
    if (!companyId) {
      return NextResponse.json({ error: "No target company found" }, { status: 500 });
    }

    let processed = 0;
    let updatedStatuses = 0;

    for (const entry of payload.entry ?? []) {
      for (const change of entry.changes ?? []) {
        if (change.field !== "messages") continue;
        const value = change.value;
        if (!value) continue;

        for (const statusItem of value.statuses ?? []) {
          if (!statusItem.id || !statusItem.status) continue;
          const mapped =
            statusItem.status === "failed"
              ? "failed"
              : ["sent", "delivered", "read"].includes(statusItem.status)
                ? "delivered"
                : null;
          if (!mapped) continue;
          const updated = await db
            .update(messages)
            .set({ deliveryStatus: mapped })
            .where(eq(messages.externalId, statusItem.id))
            .returning({ id: messages.id });
          updatedStatuses += updated.length;
        }

        const contacts = value.contacts ?? [];
        for (const incoming of value.messages ?? []) {
          const externalId = incoming.id?.trim() || null;
          const senderIdentifier = (incoming.from || incoming.from_user_id || "").trim();
          const body = extractMessageText(incoming);
          if (!senderIdentifier || !body) continue;

          if (externalId) {
            const [existing] = await db
              .select({ id: messages.id })
              .from(messages)
              .where(eq(messages.externalId, externalId))
              .limit(1);
            if (existing) continue;
          }

          const contact = contacts.find(
            (c) =>
              (incoming.from && c.wa_id === incoming.from) ||
              (incoming.from_user_id && c.user_id === incoming.from_user_id),
          );
          const senderName = contact?.profile?.name?.trim() || senderIdentifier;
          const normalizedSender = normalizeWhatsAppPhone(senderIdentifier);
          const displayPhone = normalizedSender ? `+${normalizedSender}` : senderIdentifier;

          const companyClients = await db
            .select()
            .from(clients)
            .where(eq(clients.companyId, companyId));

          let client = companyClients.find((c) => {
            if (!c.phone) return false;
            const norm = normalizeWhatsAppPhone(c.phone);
            return Boolean(norm && normalizedSender && norm === normalizedSender);
          });

          if (!client) {
            [client] = await db
              .insert(clients)
              .values({
                companyId,
                name: senderName,
                companyName: senderName,
                phone: displayPhone,
                status: "lead",
                notes: "أُنشئ تلقائياً من رسالة واردة عبر واتساب (Meta Cloud API).",
              })
              .returning();
          } else {
            [client] = await db
              .update(clients)
              .set({ lastContactAt: new Date(), updatedAt: new Date() })
              .where(eq(clients.id, client.id))
              .returning();
          }

          let [conversation] = await db
            .select()
            .from(conversations)
            .where(
              and(
                eq(conversations.companyId, companyId),
                eq(conversations.clientId, client.id),
                eq(conversations.channel, "whatsapp"),
                ne(conversations.status, "resolved"),
              ),
            )
            .limit(1);

          if (!conversation) {
            [conversation] = await db
              .insert(conversations)
              .values({
                companyId,
                clientId: client.id,
                channel: "whatsapp",
                subject: `محادثة واتساب مع ${client.companyName}`,
                status: "open",
                priority: "normal",
                unreadCount: 0,
              })
              .returning();
          }

          await db.insert(messages).values({
            conversationId: conversation.id,
            direction: "inbound",
            senderName,
            body: body.slice(0, 5000),
            language: /[\u0600-\u06FF]/.test(body) ? "ar" : "en",
            deliveryStatus: "received",
            externalId,
          });

          await db
            .update(conversations)
            .set({
              lastMessageAt: new Date(),
              status: "open",
              unreadCount: sql`${conversations.unreadCount} + 1`,
            })
            .where(eq(conversations.id, conversation.id));

          await logActivity(
            companyId,
            "message",
            `رسالة واتساب من ${client.companyName}`,
            body.slice(0, 240),
            false,
          );
          processed += 1;
        }
      }
    }

    return NextResponse.json({ ok: true, processed, updatedStatuses });
  } catch (error) {
    console.error("WhatsApp webhook error:", error);
    return NextResponse.json(
      { error: "Failed to process WhatsApp webhook" },
      { status: 500 },
    );
  }
}
