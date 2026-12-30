import { NextResponse } from "next/server";
import { and, asc, eq, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  clients,
  companies,
  conversations,
  messages,
  webhookEvents,
} from "@/db/schema";
import { logActivity } from "@/lib/resource-service";
import { generateConversationDraft } from "@/lib/assistant";
import {
  fetchMetaSenderName,
  sendMetaDirectMessage,
} from "@/lib/meta-messaging";
import {
  getPlatformWhatsAppRow,
  resolveWhatsAppCredentialsForCompany,
} from "@/lib/platform";
import { verifyMetaSignature, verifyTokenMatches } from "@/lib/whatsapp";

export const dynamic = "force-dynamic";

type MetaMessagingEvent = {
  sender?: { id?: string };
  recipient?: { id?: string };
  timestamp?: number;
  message?: {
    mid?: string;
    text?: string;
    is_echo?: boolean;
    attachments?: Array<{ type?: string; payload?: { url?: string } }>;
  };
  delivery?: { mids?: string[]; watermark?: number };
  read?: { watermark?: number };
  postback?: { title?: string; payload?: string };
};

type MetaUnifiedPayload = {
  object?: string;
  entry?: Array<{
    id?: string;
    messaging?: MetaMessagingEvent[];
  }>;
};

async function recordEvent(data: {
  companyId?: string | null;
  provider: string;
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
      provider: data.provider,
      method: data.method,
      phoneNumberId: data.phoneNumberId ?? null,
      status: data.status,
      httpStatus: data.httpStatus,
      summary: data.summary.slice(0, 500),
      errorMessage: data.errorMessage ? data.errorMessage.slice(0, 500) : null,
    });
  } catch {
    // ignore logging failure
  }
}

async function resolveTargetCompany() {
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
    await recordEvent({
      provider: "meta",
      method: "GET",
      status: "verified",
      httpStatus: 200,
      summary: "تم التحقق من رابط Meta (ماسنجر/إنستغرام) بنجاح",
    });
    return new Response(challenge, {
      status: 200,
      headers: { "Content-Type": "text/plain" },
    });
  }
  await recordEvent({
    provider: "meta",
    method: "GET",
    status: "forbidden",
    httpStatus: 403,
    summary: "فشل التحقق من Verify Token لرابط Meta",
  });
  return new Response("Forbidden", { status: 403 });
}

export async function POST(request: Request) {
  const rawBody = await request.text();
  const signature = request.headers.get("x-hub-signature-256");

  let payload: MetaUnifiedPayload;
  try {
    payload = JSON.parse(rawBody) as MetaUnifiedPayload;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const channel: "messenger" | "instagram" | null =
    payload.object === "page"
      ? "messenger"
      : payload.object === "instagram"
        ? "instagram"
        : null;

  if (!channel) {
    return NextResponse.json({ ok: true, ignored: true });
  }

  const targetCompany = await resolveTargetCompany();
  if (!targetCompany) {
    return NextResponse.json({ ok: true, ignored: true });
  }

  if (!verifyMetaSignature(rawBody, signature, targetCompany.whatsappAppSecret)) {
    await recordEvent({
      companyId: targetCompany.id,
      provider: channel,
      method: "POST",
      status: "invalid_signature",
      httpStatus: 401,
      summary: `توقيع غير صالح من ${channel}`,
    });
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  try {
    const { creds } = await resolveWhatsAppCredentialsForCompany(targetCompany);
    const plat = await getPlatformWhatsAppRow();
    let processed = 0;

    for (const entry of payload.entry ?? []) {
      const pageId = entry.id || plat?.metaPageId || "";
      for (const ev of entry.messaging ?? []) {
        // Handle delivery receipts
        if (ev.delivery?.mids?.length) {
          for (const dmid of ev.delivery.mids) {
            await db
              .update(messages)
              .set({ deliveryStatus: "delivered", errorMessage: null })
              .where(eq(messages.externalId, dmid));
          }
          continue;
        }
        if (ev.read?.watermark) {
          continue;
        }

        const isEcho = Boolean(ev.message?.is_echo);
        const senderId = isEcho ? ev.recipient?.id?.trim() : ev.sender?.id?.trim();
        const mid = ev.message?.mid?.trim() || null;
        const firstAtt = ev.message?.attachments?.[0];
        const mediaUrl = firstAtt?.payload?.url || null;
        const mediaType = firstAtt?.type || null;
        const text =
          ev.message?.text?.trim() ||
          ev.postback?.title?.trim() ||
          (mediaType
            ? mediaType === "image"
              ? `صورة عبر ${channel === "instagram" ? "إنستغرام" : "ماسنجر"}`
              : mediaType === "audio"
                ? `رسالة صوتية عبر ${channel === "instagram" ? "إنستغرام" : "ماسنجر"}`
                : mediaType === "video"
                  ? `فيديو عبر ${channel === "instagram" ? "إنستغرام" : "ماسنجر"}`
                  : `[مرفق ${channel === "instagram" ? "إنستغرام" : "ماسنجر"}: ${mediaType}]`
            : "");

        if (!senderId || !text) continue;

        if (mid) {
          const [existing] = await db
            .select({ id: messages.id })
            .from(messages)
            .where(eq(messages.externalId, mid))
            .limit(1);
          if (existing) continue;
        }

        const lookupCol =
          channel === "instagram" ? clients.instagramId : clients.messengerPsid;
        let [client] = await db
          .select()
          .from(clients)
          .where(
            and(
              eq(clients.companyId, targetCompany.id),
              eq(lookupCol, senderId),
            ),
          )
          .limit(1);

        const remoteName = !client && creds.accessToken
          ? await fetchMetaSenderName(creds.accessToken, pageId, senderId, channel)
          : null;

        // Secondary match by instagramHandle if client already exists
        if (!client && channel === "instagram" && remoteName?.startsWith("@")) {
          const handle = remoteName.slice(1).toLowerCase();
          const allClients = await db
            .select()
            .from(clients)
            .where(eq(clients.companyId, targetCompany.id));
          client = allClients.find(
            (c) => c.instagramHandle?.trim().toLowerCase() === handle,
          ) as typeof client;
          if (client) {
            [client] = await db
              .update(clients)
              .set({ instagramId: senderId, lastContactAt: new Date(), updatedAt: new Date() })
              .where(eq(clients.id, client.id))
              .returning();
          }
        }

        if (!client) {
          const display =
            remoteName ||
            `${channel === "instagram" ? "عميل إنستغرام" : "عميل ماسنجر"} ${senderId.slice(-4)}`;
          [client] = await db
            .insert(clients)
            .values({
              companyId: targetCompany.id,
              name: display,
              companyName: display,
              instagramId: channel === "instagram" ? senderId : "",
              instagramHandle:
                channel === "instagram" && remoteName?.startsWith("@")
                  ? remoteName.slice(1)
                  : "",
              messengerPsid: channel === "messenger" ? senderId : "",
              source: channel,
              status: "lead",
              notes: `أُنشئ تلقائياً من رسالة واردة عبر ${channel === "instagram" ? "Instagram DM" : "Facebook Messenger"}.`,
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
              eq(conversations.companyId, targetCompany.id),
              eq(conversations.clientId, client.id),
              eq(conversations.channel, channel),
              ne(conversations.status, "resolved"),
            ),
          )
          .limit(1);

        if (!conversation) {
          [conversation] = await db
            .insert(conversations)
            .values({
              companyId: targetCompany.id,
              clientId: client.id,
              channel,
              subject: `محادثة ${channel === "instagram" ? "إنستغرام" : "ماسنجر"} مع ${client.companyName}`,
              status: "open",
              priority: "normal",
              unreadCount: 0,
            })
            .returning();
        }

        await db.insert(messages).values({
          conversationId: conversation.id,
          direction: isEcho ? "outbound" : "inbound",
          senderName: isEcho ? "صفحة Meta" : client.name,
          body: text.slice(0, 5000),
          language: /[\u0600-\u06FF]/.test(text) ? "ar" : "en",
          deliveryStatus: isEcho ? "delivered" : "received",
          externalId: mid,
          mediaUrl,
          mediaType,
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
          targetCompany.id,
          "message",
          `رسالة ${channel === "instagram" ? "إنستغرام" : "ماسنجر"} من ${client.companyName}`,
          text.slice(0, 240),
          false,
        );
        processed += 1;

        if (!isEcho && targetCompany.autoWhatsappAiReply && creds.accessToken) {
          try {
            const ai = await generateConversationDraft(targetCompany.id, conversation.id);
            if (ai.draft?.trim()) {
              const sent = await sendMetaDirectMessage({
                systemToken: creds.accessToken,
                pageId,
                channel,
                recipientId: senderId,
                text: ai.draft.trim(),
              });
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
            }
          } catch {
            // skip AI error silently
          }
        }
      }
    }

    await recordEvent({
      companyId: targetCompany.id,
      provider: channel,
      method: "POST",
      phoneNumberId: payload.entry?.[0]?.id || null,
      status: processed > 0 ? "inbound_saved" : "empty_event",
      httpStatus: 200,
      summary: `${channel === "instagram" ? "إنستغرام" : "ماسنجر"} · رسائل محفوظة: ${processed}`,
    });

    return NextResponse.json({ ok: true, processed });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Meta webhook error" },
      { status: 500 },
    );
  }
}
