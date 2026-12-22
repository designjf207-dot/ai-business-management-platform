import { NextResponse } from "next/server";
import { and, asc, eq, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import { clients, companies, conversations, messages, type Company } from "@/db/schema";
import { logActivity } from "@/lib/resource-service";
import {
  fetchWhatsAppMedia,
  normalizeWhatsAppPhone,
  resolveWhatsAppCredentials,
  transcribeAudioWithGemini,
  translateMetaError,
  verifyMetaSignature,
  verifyTokenMatches,
} from "@/lib/whatsapp";

export const dynamic = "force-dynamic";

type MetaMediaRef = {
  id?: string;
  mime_type?: string;
  caption?: string;
  filename?: string;
};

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
  image?: MetaMediaRef;
  audio?: MetaMediaRef;
  video?: MetaMediaRef;
  document?: MetaMediaRef;
  sticker?: MetaMediaRef;
  location?: { name?: string; latitude?: number; longitude?: number };
};

type MetaWhatsAppStatus = {
  id?: string;
  status?: string;
  errors?: Array<{ code?: number; title?: string; message?: string }>;
};

type MetaWebhookPayload = {
  object?: string;
  entry?: Array<{
    changes?: Array<{
      field?: string;
      value?: {
        metadata?: {
          display_phone_number?: string;
          phone_number_id?: string;
        };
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

function extractMediaInfo(message: MetaWhatsAppMessage) {
  switch (message.type) {
    case "image":
      return {
        text: message.image?.caption?.trim() || "صورة عبر واتساب",
        mediaId: message.image?.id || null,
        mediaType: "image",
        mediaMime: message.image?.mime_type || "image/jpeg",
        mediaFilename: message.image?.filename || null,
      };
    case "audio":
      return {
        text: "رسالة صوتية عبر واتساب",
        mediaId: message.audio?.id || null,
        mediaType: "audio",
        mediaMime: message.audio?.mime_type || "audio/ogg",
        mediaFilename: null,
      };
    case "video":
      return {
        text: message.video?.caption?.trim() || "فيديو عبر واتساب",
        mediaId: message.video?.id || null,
        mediaType: "video",
        mediaMime: message.video?.mime_type || "video/mp4",
        mediaFilename: null,
      };
    case "document":
      return {
        text:
          message.document?.caption?.trim() ||
          `مستند: ${message.document?.filename || "ملف"}`,
        mediaId: message.document?.id || null,
        mediaType: "document",
        mediaMime: message.document?.mime_type || "application/octet-stream",
        mediaFilename: message.document?.filename || "document",
      };
    case "sticker":
      return {
        text: "ملصق واتساب",
        mediaId: message.sticker?.id || null,
        mediaType: "sticker",
        mediaMime: message.sticker?.mime_type || "image/webp",
        mediaFilename: null,
      };
    case "text":
      return {
        text: message.text?.body?.trim() || "",
        mediaId: null,
        mediaType: null,
        mediaMime: null,
        mediaFilename: null,
      };
    case "button":
      return {
        text: message.button?.text?.trim() || "[زر واتساب]",
        mediaId: null,
        mediaType: null,
        mediaMime: null,
        mediaFilename: null,
      };
    case "interactive":
      return {
        text:
          message.interactive?.button_reply?.title?.trim() ||
          message.interactive?.list_reply?.title?.trim() ||
          "[رد تفاعلي]",
        mediaId: null,
        mediaType: null,
        mediaMime: null,
        mediaFilename: null,
      };
    case "location":
      return {
        text: message.location?.name
          ? `[موقع: ${message.location.name}]`
          : "[مشاركة موقع عبر واتساب]",
        mediaId: null,
        mediaType: null,
        mediaMime: null,
        mediaFilename: null,
      };
    default:
      return {
        text: message.caption?.trim() || `[رسالة واتساب: ${message.type || "unknown"}]`,
        mediaId: null,
        mediaType: null,
        mediaMime: null,
        mediaFilename: null,
      };
  }
}

async function resolveCompanyForPhoneId(phoneNumberId?: string): Promise<Company | null> {
  if (phoneNumberId) {
    const [matched] = await db
      .select()
      .from(companies)
      .where(eq(companies.whatsappPhoneNumberId, phoneNumberId))
      .limit(1);
    if (matched) return matched;
  }

  const configured = process.env.WHATSAPP_COMPANY_ID?.trim();
  if (configured) {
    const [found] = await db
      .select()
      .from(companies)
      .where(eq(companies.id, configured))
      .limit(1);
    if (found) return found;
  }

  const [fallback] = await db
    .select()
    .from(companies)
    .orderBy(asc(companies.createdAt))
    .limit(1);
  return fallback ?? null;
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
  const signature = request.headers.get("x-hub-signature-256");

  let payload: MetaWebhookPayload;
  try {
    payload = JSON.parse(rawBody) as MetaWebhookPayload;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const firstPhoneId = payload.entry?.[0]?.changes?.[0]?.value?.metadata?.phone_number_id;
  const preliminaryCompany = await resolveCompanyForPhoneId(firstPhoneId);

  if (!verifyMetaSignature(rawBody, signature, preliminaryCompany?.whatsappAppSecret)) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  if (payload.object !== "whatsapp_business_account") {
    return NextResponse.json({ ok: true, ignored: true });
  }

  try {
    let processed = 0;
    let updatedStatuses = 0;

    for (const entry of payload.entry ?? []) {
      for (const change of entry.changes ?? []) {
        if (change.field !== "messages") continue;
        const value = change.value;
        if (!value) continue;

        const targetCompany =
          (await resolveCompanyForPhoneId(value.metadata?.phone_number_id)) ||
          preliminaryCompany;
        if (!targetCompany) continue;
        const companyId = targetCompany.id;
        const waCreds = resolveWhatsAppCredentials(targetCompany);

        for (const statusItem of value.statuses ?? []) {
          if (!statusItem.id || !statusItem.status) continue;
          const mapped =
            statusItem.status === "failed"
              ? "failed"
              : ["sent", "delivered", "read"].includes(statusItem.status)
                ? "delivered"
                : null;
          if (!mapped) continue;

          const errInfo = statusItem.errors?.[0];
          const errorMessage =
            mapped === "failed" && errInfo
              ? translateMetaError(
                  errInfo.message || errInfo.title || "فشل تسليم الرسالة",
                  errInfo.code,
                )
              : mapped === "delivered"
                ? null
                : undefined;

          const updated = await db
            .update(messages)
            .set({
              deliveryStatus: mapped,
              ...(errorMessage !== undefined ? { errorMessage } : {}),
            })
            .where(eq(messages.externalId, statusItem.id))
            .returning({ id: messages.id });
          updatedStatuses += updated.length;
        }

        const contacts = value.contacts ?? [];
        for (const incoming of value.messages ?? []) {
          const externalId = incoming.id?.trim() || null;
          const senderIdentifier = (incoming.from || incoming.from_user_id || "").trim();
          const info = extractMediaInfo(incoming);
          if (!senderIdentifier || !info.text) continue;

          if (externalId) {
            const [existing] = await db
              .select({ id: messages.id })
              .from(messages)
              .where(eq(messages.externalId, externalId))
              .limit(1);
            if (existing) continue;
          }

          let body = info.text;
          if (info.mediaType === "audio" && info.mediaId && process.env.GEMINI_API_KEY && waCreds.accessToken) {
            const downloaded = await fetchWhatsAppMedia(info.mediaId, waCreds);
            if (downloaded.ok) {
              const transcript = await transcribeAudioWithGemini(
                downloaded.data,
                downloaded.contentType,
              );
              if (transcript) {
                body = `🎤 ${transcript}`;
              }
            }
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
            mediaId: info.mediaId,
            mediaType: info.mediaType,
            mediaMime: info.mediaMime,
            mediaFilename: info.mediaFilename,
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
