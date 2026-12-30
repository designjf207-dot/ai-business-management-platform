import { NextResponse } from "next/server";
import { and, eq, ne } from "drizzle-orm";
import { db } from "@/db";
import { clients, conversations, messages } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { fetchMetaConversations } from "@/lib/meta-messaging";
import {
  getPlatformWhatsAppRow,
  resolveWhatsAppCredentialsForCompany,
} from "@/lib/platform";
import { logActivity } from "@/lib/resource-service";

export const dynamic = "force-dynamic";

export async function POST() {
  try {
    const auth = await requireAuth();
    const companyId = auth.user.companyId;
    const { creds } = await resolveWhatsAppCredentialsForCompany(auth.company);
    const plat = await getPlatformWhatsAppRow();

    if (!creds.accessToken) {
      return NextResponse.json(
        { error: "لا يوجد رمز Meta دائم مضبوط بعد على المنصة." },
        { status: 400 },
      );
    }

    const synced = await fetchMetaConversations({
      systemToken: creds.accessToken,
      pageId: plat?.metaPageId || undefined,
      igId: plat?.metaIgId || undefined,
      limit: 20,
    });

    const threads = [...synced.messenger, ...synced.instagram];
    let clientsCreated = 0;
    let conversationsCreated = 0;
    let messagesImported = 0;

    for (const thread of threads) {
      const lookupCol =
        thread.channel === "instagram" ? clients.instagramId : clients.messengerPsid;

      let [client] = await db
        .select()
        .from(clients)
        .where(
          and(
            eq(clients.companyId, companyId),
            eq(lookupCol, thread.participantId),
          ),
        )
        .limit(1);

      // Secondary match by Instagram handle so existing clients don't duplicate
      if (!client && thread.channel === "instagram" && thread.participantUsername) {
        const cleanHandle = thread.participantUsername.replace(/^@/, "").toLowerCase();
        const allCompanyClients = await db
          .select()
          .from(clients)
          .where(eq(clients.companyId, companyId));
        const matchedByHandle = allCompanyClients.find(
          (c) => c.instagramHandle?.trim().toLowerCase() === cleanHandle,
        );
        if (matchedByHandle) {
          client = matchedByHandle;
          if (!client.instagramId) {
            [client] = await db
              .update(clients)
              .set({ instagramId: thread.participantId, updatedAt: new Date() })
              .where(eq(clients.id, client.id))
              .returning();
          }
        }
      }

      const newestMsgAt = thread.messages.at(-1)?.createdAt || new Date();

      if (!client) {
        [client] = await db
          .insert(clients)
          .values({
            companyId,
            name: thread.participantName,
            companyName: thread.participantName,
            instagramId: thread.channel === "instagram" ? thread.participantId : "",
            instagramHandle:
              thread.channel === "instagram" ? thread.participantUsername : "",
            messengerPsid: thread.channel === "messenger" ? thread.participantId : "",
            source: thread.channel,
            status: "lead",
            lastContactAt: newestMsgAt,
            notes: `تم استيراده تلقائياً بمزامنة ${thread.channel === "instagram" ? "Instagram DM" : "Facebook Messenger"}.`,
          })
          .returning();
        clientsCreated += 1;
      } else {
        const shouldBump =
          newestMsgAt.getTime() > new Date(client.lastContactAt).getTime();
        if (shouldBump) {
          [client] = await db
            .update(clients)
            .set({ lastContactAt: newestMsgAt, updatedAt: new Date() })
            .where(eq(clients.id, client.id))
            .returning();
        }
      }

      let [conv] = await db
        .select()
        .from(conversations)
        .where(
          and(
            eq(conversations.companyId, companyId),
            eq(conversations.clientId, client.id),
            eq(conversations.channel, thread.channel),
            ne(conversations.status, "resolved"),
          ),
        )
        .limit(1);

      if (!conv) {
        [conv] = await db
          .insert(conversations)
          .values({
            companyId,
            clientId: client.id,
            channel: thread.channel,
            subject: `محادثة ${thread.channel === "instagram" ? "إنستغرام" : "ماسنجر"} مع ${client.companyName}`,
            status: "open",
            priority: "normal",
            unreadCount: 0,
            lastMessageAt: newestMsgAt,
          })
          .returning();
        conversationsCreated += 1;
      }

      let importedForThread = 0;
      for (const msg of thread.messages) {
        const [exists] = await db
          .select({ id: messages.id })
          .from(messages)
          .where(eq(messages.externalId, msg.id))
          .limit(1);
        if (exists) continue;
        await db.insert(messages).values({
          conversationId: conv.id,
          direction: msg.direction,
          senderName: msg.senderName,
          body: msg.body.slice(0, 5000),
          language: /[\u0600-\u06FF]/.test(msg.body) ? "ar" : "en",
          deliveryStatus: msg.direction === "outbound" ? "delivered" : "received",
          externalId: msg.id,
          mediaUrl: msg.mediaUrl,
          mediaType: msg.mediaType,
          createdAt: msg.createdAt,
        });
        importedForThread += 1;
        messagesImported += 1;
      }

      if (importedForThread > 0 && newestMsgAt > new Date(conv.lastMessageAt)) {
        await db
          .update(conversations)
          .set({ lastMessageAt: newestMsgAt })
          .where(eq(conversations.id, conv.id));
      }
    }

    if (messagesImported > 0 || clientsCreated > 0) {
      await logActivity(
        companyId,
        "message",
        "مزامنة محادثات Meta (ماسنجر + إنستغرام)",
        `استُوردت ${messagesImported} رسائل جديدة و${clientsCreated} عملاء جدد.`,
        true,
      );
    }

    return NextResponse.json({
      ok: synced.ok,
      threadsFound: threads.length,
      messengerThreads: synced.messenger.length,
      instagramThreads: synced.instagram.length,
      clientsCreated,
      conversationsCreated,
      messagesImported,
      warnings: synced.warnings,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "تعذرت المزامنة من Meta" },
      { status: 500 },
    );
  }
}
