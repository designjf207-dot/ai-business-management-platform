import { NextResponse } from "next/server";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { clients, conversations, messages } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import {
  sendWhatsAppTemplate,
  sendWhatsAppText,
} from "@/lib/whatsapp";
import { resolveWhatsAppCredentialsForCompany, getPlatformWhatsAppRow } from "@/lib/platform";
import { sendMetaDirectMessage } from "@/lib/meta-messaging";
import { isDirectEmailConfigured, sendDirectEmail } from "@/lib/email";

type Context = { params: Promise<{ id: string }> };

async function ownedConversation(id: string, companyId: string) {
  const [conversation] = await db
    .select()
    .from(conversations)
    .where(and(eq(conversations.id, id), eq(conversations.companyId, companyId)))
    .limit(1);
  return conversation;
}

export async function GET(_request: Request, context: Context) {
  try {
    const auth = await requireAuth();
    const { id } = await context.params;
    if (!(await ownedConversation(id, auth.user.companyId))) {
      return NextResponse.json({ error: "المحادثة غير موجودة" }, { status: 404 });
    }
    const records = await db
      .select()
      .from(messages)
      .where(eq(messages.conversationId, id))
      .orderBy(asc(messages.createdAt));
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
    if (!conversation) {
      return NextResponse.json({ error: "المحادثة غير موجودة" }, { status: 404 });
    }
    const input = await request.json();
    const retryMessageId = typeof input.retryMessageId === "string" ? input.retryMessageId : "";
    const template = input.template as
      | { name?: string; language?: string; params?: string[] }
      | undefined;

    let inserted: typeof messages.$inferSelect;
    let body = String(input.body || "").trim();

    if (retryMessageId) {
      const [existing] = await db
        .select()
        .from(messages)
        .where(
          and(eq(messages.id, retryMessageId), eq(messages.conversationId, id)),
        )
        .limit(1);
      if (!existing) {
        return NextResponse.json({ error: "الرسالة غير موجودة" }, { status: 404 });
      }
      inserted = existing;
      body = existing.body;
    } else if (template?.name) {
      body = `[قالب واتساب: ${template.name}]`;
      const [created] = await db
        .insert(messages)
        .values({
          conversationId: id,
          body,
          direction: "outbound",
          senderName: auth.user.name,
          language: template.language?.startsWith("ar") ? "ar" : "en",
          isAi: false,
          deliveryStatus: "recorded",
        })
        .returning();
      inserted = created;
    } else {
      if (!body) {
        return NextResponse.json({ error: "لا يمكن إرسال رسالة فارغة" }, { status: 400 });
      }
      if (body.length > 5000) {
        return NextResponse.json({ error: "الرسالة أطول من الحد المسموح" }, { status: 400 });
      }
      const [created] = await db
        .insert(messages)
        .values({
          conversationId: id,
          body,
          direction: "outbound",
          senderName: auth.user.name,
          language: /[\u0600-\u06FF]/.test(body) ? "ar" : "en",
          isAi: Boolean(input.isAi),
          deliveryStatus: "recorded",
        })
        .returning();
      inserted = created;
    }

    let record = inserted;
    let delivery: "recorded" | "delivered" | "failed" = "recorded";
    let deliveryError: string | undefined;

    const { creds: waCreds } = await resolveWhatsAppCredentialsForCompany(auth.company);
    const waReady = Boolean(waCreds.phoneNumberId && waCreds.accessToken);
    const skipAutoSend = input.handoff === true;

    if (skipAutoSend) {
      delivery = "recorded";
    } else if (conversation.channel === "whatsapp" && waReady) {
      const client = conversation.clientId
        ? (
            await db
              .select()
              .from(clients)
              .where(eq(clients.id, conversation.clientId))
              .limit(1)
          )[0]
        : undefined;
      if (client?.phone) {
        const waResult = template?.name
          ? await sendWhatsAppTemplate(
              client.phone,
              template.name,
              template.language || "en_US",
              Array.isArray(template.params) ? template.params : [],
              waCreds,
            )
          : await sendWhatsAppText(client.phone, body, waCreds);

        if (waResult.ok) {
          delivery = "delivered";
          record = (
            await db
              .update(messages)
              .set({
                deliveryStatus: "delivered",
                externalId: waResult.messageId,
                errorMessage: null,
              })
              .where(eq(messages.id, inserted.id))
              .returning()
          )[0];
        } else {
          delivery = "failed";
          deliveryError = waResult.error;
          record = (
            await db
              .update(messages)
              .set({
                deliveryStatus: "failed",
                errorMessage: waResult.error,
              })
              .where(eq(messages.id, inserted.id))
              .returning()
          )[0];
        }
      } else {
        delivery = "failed";
        deliveryError = "رقم هاتف العميل غير مسجّل.";
        record = (
          await db
            .update(messages)
            .set({ deliveryStatus: "failed", errorMessage: deliveryError })
            .where(eq(messages.id, inserted.id))
            .returning()
        )[0];
      }
    } else if (
      (conversation.channel === "messenger" || conversation.channel === "instagram") &&
      waCreds.accessToken
    ) {
      const client = conversation.clientId
        ? (
            await db
              .select()
              .from(clients)
              .where(eq(clients.id, conversation.clientId))
              .limit(1)
          )[0]
        : undefined;
      const recipientId =
        conversation.channel === "instagram"
          ? client?.instagramId?.trim() || ""
          : client?.messengerPsid?.trim() || "";
      if (recipientId) {
        const plat = await getPlatformWhatsAppRow();
        const metaRes = await sendMetaDirectMessage({
          systemToken: waCreds.accessToken,
          pageId: plat?.metaPageId || undefined,
          channel: conversation.channel,
          recipientId,
          text: body,
        });
        if (metaRes.ok) {
          delivery = "delivered";
          record = (
            await db
              .update(messages)
              .set({
                deliveryStatus: "delivered",
                externalId: metaRes.messageId,
                errorMessage: null,
              })
              .where(eq(messages.id, inserted.id))
              .returning()
          )[0];
        } else {
          delivery = "failed";
          deliveryError = metaRes.error;
          record = (
            await db
              .update(messages)
              .set({ deliveryStatus: "failed", errorMessage: metaRes.error })
              .where(eq(messages.id, inserted.id))
              .returning()
          )[0];
        }
      } else {
        delivery = "recorded";
        deliveryError =
          conversation.channel === "instagram"
            ? "لم يُحفظ معرّف إنستغرام بعد — اضغط «مزامنة Meta» أو استخدم «نسخ وفتح Instagram DM»."
            : "لم يُحفظ معرّف ماسنجر بعد — اضغط «مزامنة Meta» أو اطلب من العميل إرسال رسالة للصفحة أولاً.";
      }
    } else if (conversation.channel === "email" && isDirectEmailConfigured()) {
      const client = conversation.clientId
        ? (
            await db
              .select()
              .from(clients)
              .where(eq(clients.id, conversation.clientId))
              .limit(1)
          )[0]
        : undefined;
      if (client?.email) {
        const emailResult = await sendDirectEmail({
          to: client.email,
          subject: conversation.subject,
          text: body,
          fromName: auth.company.name,
        });
        if (emailResult.ok) {
          delivery = "delivered";
          record = (
            await db
              .update(messages)
              .set({
                deliveryStatus: "delivered",
                externalId: emailResult.messageId,
                errorMessage: null,
              })
              .where(eq(messages.id, inserted.id))
              .returning()
          )[0];
        } else {
          delivery = "failed";
          deliveryError = emailResult.error;
          record = (
            await db
              .update(messages)
              .set({ deliveryStatus: "failed", errorMessage: emailResult.error })
              .where(eq(messages.id, inserted.id))
              .returning()
          )[0];
        }
      } else {
        delivery = "failed";
        deliveryError = "البريد الإلكتروني للعميل غير مسجّل.";
        record = (
          await db
            .update(messages)
            .set({ deliveryStatus: "failed", errorMessage: deliveryError })
            .where(eq(messages.id, inserted.id))
            .returning()
        )[0];
      }
    } else if (process.env.MESSAGE_WEBHOOK_URL) {
      const client = conversation.clientId
        ? (
            await db
              .select()
              .from(clients)
              .where(eq(clients.id, conversation.clientId))
              .limit(1)
          )[0]
        : undefined;
      try {
        const response = await fetch(process.env.MESSAGE_WEBHOOK_URL, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(process.env.MESSAGE_WEBHOOK_TOKEN
              ? { Authorization: `Bearer ${process.env.MESSAGE_WEBHOOK_TOKEN}` }
              : {}),
          },
          body: JSON.stringify({
            event: "message.outbound",
            messageId: inserted.id,
            companyId: auth.user.companyId,
            conversation: {
              id,
              channel: conversation.channel,
              subject: conversation.subject,
            },
            client: client
              ? {
                  name: client.name,
                  companyName: client.companyName,
                  email: client.email,
                  phone: client.phone,
                }
              : null,
            body,
            language: inserted.language,
          }),
          signal: AbortSignal.timeout(12000),
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const providerResult = (await response.json().catch(() => ({}))) as {
          externalId?: string;
        };
        delivery = "delivered";
        record = (
          await db
            .update(messages)
            .set({
              deliveryStatus: "delivered",
              externalId: providerResult.externalId || null,
              errorMessage: null,
            })
            .where(eq(messages.id, inserted.id))
            .returning()
        )[0];
      } catch (err) {
        delivery = "failed";
        deliveryError = err instanceof Error ? err.message : "فشل اتصال webhook";
        record = (
          await db
            .update(messages)
            .set({ deliveryStatus: "failed", errorMessage: deliveryError })
            .where(eq(messages.id, inserted.id))
            .returning()
        )[0];
      }
    }

    await db
      .update(conversations)
      .set({ lastMessageAt: new Date(), status: "pending", unreadCount: 0 })
      .where(eq(conversations.id, id));
    if (conversation.clientId) {
      await db
        .update(clients)
        .set({ lastContactAt: new Date(), updatedAt: new Date() })
        .where(eq(clients.id, conversation.clientId))
        .catch(() => undefined);
    }
    return NextResponse.json(
      { record, delivery, deliveryError },
      { status: retryMessageId ? 200 : 201 },
    );
  } catch {
    return NextResponse.json({ error: "تعذر حفظ الرد" }, { status: 500 });
  }
}
