import { NextResponse } from "next/server";
import { and, asc, eq, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import { clients, companies, conversations, messages, webhookEvents, type Company } from "@/db/schema";
import { logActivity } from "@/lib/resource-service";
import {
  fetchWhatsAppMedia,
  normalizeWhatsAppPhone,
  phonesMatch,
  sendWhatsAppText,
  transcribeAudioWithGemini,
  translateMetaError,
  verifyMetaSignature,
  verifyTokenMatches,
} from "@/lib/whatsapp";
import { getPlatformWhatsAppRow, resolveWhatsAppCredentialsForCompany } from "@/lib/platform";
import { generateConversationDraft } from "@/lib/assistant";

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
  to?: string;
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
        message_echoes?: MetaWhatsAppMessage[];
        statuses?: MetaWhatsAppStatus[];
      };
    }>;
  }>;
};

async function recordWebhookEvent(data: {
  companyId?: string | null;
  method: "GET" | "POST";
  phoneNumberId?: string | null;
  status: string;
  httpStatus: number;
  summary: string;
  errorMessage?: string | null;
}) {
  try {
    await db.insert(webhookEvents).values({
      companyId: data.companyId ?? null,
      provider: "whatsapp",
      method: data.method,
      phoneNumberId: data.phoneNumberId ?? null,
      status: data.status,
      httpStatus: data.httpStatus,
      summary: data.summary.slice(0, 500),
      errorMessage: data.errorMessage ? data.errorMessage.slice(0, 500) : null,
    });
  } catch (err) {
    console.error("Failed to record webhook event:", err);
  }
}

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

  const plat = await getPlatformWhatsAppRow();
  if (plat?.defaultInboundCompanyId) {
    const [preferred] = await db
      .select()
      .from(companies)
      .where(eq(companies.id, plat.defaultInboundCompanyId))
      .limit(1);
    if (preferred) return preferred;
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
    await recordWebhookEvent({
      method: "GET",
      status: "verified",
      httpStatus: 200,
      summary: "تم التحقق من رابط Webhook بنجاح من Meta",
    });
    return new Response(challenge, {
      status: 200,
      headers: { "Content-Type": "text/plain" },
    });
  }
  await recordWebhookEvent({
    method: "GET",
    status: "forbidden",
    httpStatus: 403,
    summary: "فشل التحقق من Verify Token",
    errorMessage: "الرمز المرسل من Meta لا يطابق WHATSAPP_VERIFY_TOKEN",
  });
  return new Response("Forbidden", { status: 403 });
}

export async function POST(request: Request) {
  const rawBody = await request.text();
  const signature = request.headers.get("x-hub-signature-256");

  let payload: MetaWebhookPayload;
  try {
    payload = JSON.parse(rawBody) as MetaWebhookPayload;
  } catch {
    await recordWebhookEvent({
      method: "POST",
      status: "invalid_json",
      httpStatus: 400,
      summary: "وصل طلب JSON غير صالح",
      errorMessage: "تعذر تحليل محتوى الطلب",
    });
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const firstPhoneId = payload.entry?.[0]?.changes?.[0]?.value?.metadata?.phone_number_id || null;
  const preliminaryCompany = await resolveCompanyForPhoneId(firstPhoneId || undefined);

  if (!verifyMetaSignature(rawBody, signature, preliminaryCompany?.whatsappAppSecret)) {
    await recordWebhookEvent({
      companyId: preliminaryCompany?.id,
      method: "POST",
      phoneNumberId: firstPhoneId,
      status: "invalid_signature",
      httpStatus: 401,
      summary: "رُفض الطلب بسبب عدم تطابق توقيع Meta",
      errorMessage: "تحقق من قيمة App Secret في الإعدادات أو Vercel",
    });
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  if (payload.object !== "whatsapp_business_account") {
    await recordWebhookEvent({
      companyId: preliminaryCompany?.id,
      method: "POST",
      phoneNumberId: firstPhoneId,
      status: "ignored",
      httpStatus: 200,
      summary: `تم تجاهل حدث غير تابع لواتساب: ${String(payload.object || "unknown")}`,
    });
    return NextResponse.json({ ok: true, ignored: true });
  }

  try {
    let processed = 0;
    let updatedStatuses = 0;
    const fieldsSeen: string[] = [];

    for (const entry of payload.entry ?? []) {
      for (const change of entry.changes ?? []) {
        if (change.field) fieldsSeen.push(change.field);
        if (change.field !== "messages" && change.field !== "smb_message_echoes") continue;
        const value = change.value;
        if (!value) continue;

        const targetCompany =
          (await resolveCompanyForPhoneId(value.metadata?.phone_number_id)) ||
          preliminaryCompany;
        if (!targetCompany) continue;
        const companyId = targetCompany.id;
        const { creds: waCreds } = await resolveWhatsAppCredentialsForCompany(targetCompany);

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
        const incomingList =
          change.field === "smb_message_echoes"
            ? value.message_echoes ?? value.messages ?? []
            : value.messages ?? [];
        const isEcho = change.field === "smb_message_echoes";

        for (const incoming of incomingList) {
          const externalId = incoming.id?.trim() || null;
          const senderIdentifier = isEcho
            ? (incoming.to || "").trim()
            : (incoming.from || incoming.from_user_id || "").trim();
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
          if (
            !isEcho &&
            info.mediaType === "audio" &&
            info.mediaId &&
            process.env.GEMINI_API_KEY &&
            waCreds.accessToken
          ) {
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
              (senderIdentifier && c.wa_id === senderIdentifier) ||
              (incoming.from_user_id && c.user_id === incoming.from_user_id),
          );
          const senderName = isEcho
            ? "واتساب بزنس (الهاتف)"
            : contact?.profile?.name?.trim() || senderIdentifier;
          const normalizedSender = normalizeWhatsAppPhone(senderIdentifier);
          const displayPhone = normalizedSender ? `+${normalizedSender}` : senderIdentifier;

          const companyClients = await db
            .select()
            .from(clients)
            .where(eq(clients.companyId, companyId));

          let client = companyClients.find((c) => phonesMatch(c.phone, senderIdentifier));

          if (!client) {
            [client] = await db
              .insert(clients)
              .values({
                companyId,
                name: contact?.profile?.name?.trim() || senderIdentifier,
                companyName: contact?.profile?.name?.trim() || senderIdentifier,
                phone: displayPhone,
                source: "whatsapp",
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
            direction: isEcho ? "outbound" : "inbound",
            senderName,
            body: body.slice(0, 5000),
            language: /[\u0600-\u06FF]/.test(body) ? "ar" : "en",
            deliveryStatus: isEcho ? "delivered" : "received",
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
              status: isEcho ? "pending" : "open",
              ...(isEcho
                ? {}
                : { unreadCount: sql`${conversations.unreadCount} + 1` }),
            })
            .where(eq(conversations.id, conversation.id));

          await logActivity(
            companyId,
            "message",
            isEcho
              ? `رد واتساب من الهاتف إلى ${client.companyName}`
              : `رسالة واتساب من ${client.companyName}`,
            body.slice(0, 240),
            false,
          );
          processed += 1;

          // Optional AI Auto-Reply on inbound WhatsApp messages
          if (
            !isEcho &&
            targetCompany.autoWhatsappAiReply &&
            waCreds.phoneNumberId &&
            waCreds.accessToken &&
            normalizedSender
          ) {
            try {
              const ai = await generateConversationDraft(companyId, conversation.id);
              if (ai.draft?.trim()) {
                const sent = await sendWhatsAppText(normalizedSender, ai.draft.trim(), waCreds);
                await db.insert(messages).values({
                  conversationId: conversation.id,
                  direction: "outbound",
                  senderName: "مُدير الذكي (تلقائي)",
                  body: ai.draft.trim().slice(0, 5000),
                  language: /[\u0600-\u06FF]/.test(ai.draft) ? "ar" : "en",
                  isAi: true,
                  deliveryStatus: sent.ok ? "delivered" : "failed",
                  externalId: sent.ok ? sent.messageId : null,
                  errorMessage: sent.ok ? null : sent.error,
                });
                if (sent.ok) {
                  await db
                    .update(conversations)
                    .set({ status: "pending", lastMessageAt: new Date() })
                    .where(eq(conversations.id, conversation.id));
                  await logActivity(
                    companyId,
                    "message",
                    `رد تلقائي ذكي على ${client.companyName}`,
                    ai.draft.trim().slice(0, 240),
                    true,
                  );
                }
              }
            } catch (aiErr) {
              console.error("AI auto-reply skipped:", aiErr);
            }
          }
        }
      }
    }

    await recordWebhookEvent({
      companyId: preliminaryCompany?.id,
      method: "POST",
      phoneNumberId: firstPhoneId,
      status: processed > 0 ? "inbound_saved" : updatedStatuses > 0 ? "status_updated" : "empty_event",
      httpStatus: 200,
      summary: `حقول: ${fieldsSeen.join(", ") || "none"} · رسائل محفوظة: ${processed} · تحديثات تسليم: ${updatedStatuses}`,
    });

    return NextResponse.json({ ok: true, processed, updatedStatuses });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown webhook error";
    console.error("WhatsApp webhook error:", error);
    await recordWebhookEvent({
      companyId: preliminaryCompany?.id,
      method: "POST",
      phoneNumberId: firstPhoneId,
      status: "error",
      httpStatus: 500,
      summary: "حدث خطأ داخلي أثناء معالجة رسالة واتساب",
      errorMessage: message,
    });
    return NextResponse.json(
      { error: "Failed to process WhatsApp webhook" },
      { status: 500 },
    );
  }
}
