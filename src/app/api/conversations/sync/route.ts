import { NextResponse } from "next/server";
import { and, asc, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { clients, conversations, messages } from "@/db/schema";
import { requireAuth } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const auth = await requireAuth();
    const companyId = auth.user.companyId;
    const { searchParams } = new URL(request.url);
    const conversationId = searchParams.get("conversationId")?.trim();
    const clientId = searchParams.get("clientId")?.trim();

    const [convRows, clientRows] = await Promise.all([
      db
        .select()
        .from(conversations)
        .where(eq(conversations.companyId, companyId))
        .orderBy(desc(conversations.lastMessageAt)),
      db
        .select()
        .from(clients)
        .where(eq(clients.companyId, companyId))
        .orderBy(desc(clients.updatedAt)),
    ]);

    let threadMessages: Array<(typeof messages.$inferSelect) & { channel?: string }> = [];
    if (clientId) {
      threadMessages = (
        await db
          .select({ message: messages, channel: conversations.channel })
          .from(messages)
          .innerJoin(conversations, eq(messages.conversationId, conversations.id))
          .where(
            and(
              eq(conversations.companyId, companyId),
              eq(conversations.clientId, clientId),
            ),
          )
          .orderBy(asc(messages.createdAt))
      ).map((r) => ({ ...r.message, channel: r.channel }));
    } else if (conversationId) {
      const owned = convRows.find((c) => c.id === conversationId);
      if (owned) {
        threadMessages = (
          await db
            .select()
            .from(messages)
            .where(eq(messages.conversationId, conversationId))
            .orderBy(asc(messages.createdAt))
        ).map((m) => ({ ...m, channel: owned.channel }));
      }
    }

    const unreadCount = convRows.reduce((sum, item) => sum + item.unreadCount, 0);
    return NextResponse.json({
      conversations: convRows,
      clients: clientRows,
      messages: threadMessages,
      unreadCount,
      syncedAt: new Date().toISOString(),
    });
  } catch {
    return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
  }
}
