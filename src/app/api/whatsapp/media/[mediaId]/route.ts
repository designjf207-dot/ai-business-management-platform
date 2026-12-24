import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { conversations, messages } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { fetchWhatsAppMedia } from "@/lib/whatsapp";
import { resolveWhatsAppCredentialsForCompany } from "@/lib/platform";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ mediaId: string }> };

export async function GET(_request: Request, context: Context) {
  try {
    const auth = await requireAuth();
    const { mediaId } = await context.params;
    const [row] = await db
      .select({
        mediaMime: messages.mediaMime,
        mediaFilename: messages.mediaFilename,
      })
      .from(messages)
      .innerJoin(conversations, eq(messages.conversationId, conversations.id))
      .where(
        and(
          eq(messages.mediaId, mediaId),
          eq(conversations.companyId, auth.user.companyId),
        ),
      )
      .limit(1);

    if (!row) {
      return NextResponse.json({ error: "الوسائط غير موجودة" }, { status: 404 });
    }

    const { creds } = await resolveWhatsAppCredentialsForCompany(auth.company);
    const result = await fetchWhatsAppMedia(mediaId, creds);
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: 502 });
    }

    const headers = new Headers({
      "Content-Type": row.mediaMime || result.contentType,
      "Cache-Control": "private, max-age=3600",
    });
    if (row.mediaFilename) {
      headers.set(
        "Content-Disposition",
        `inline; filename="${encodeURIComponent(row.mediaFilename)}"`,
      );
    }

    return new Response(result.data, { status: 200, headers });
  } catch {
    return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
  }
}
