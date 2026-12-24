import { NextResponse } from "next/server";
import { eq, desc, isNull, or } from "drizzle-orm";
import { db } from "@/db";
import { companies, webhookEvents } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { detectAiProvider } from "@/lib/workspace";
import { isDirectEmailConfigured } from "@/lib/email";
import {
  inspectWhatsAppConnection,
  resolveWhatsAppCredentials,
  sendWhatsAppTemplate,
  sendWhatsAppText,
} from "@/lib/whatsapp";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const auth = await requireAuth();
    const creds = resolveWhatsAppCredentials(auth.company);
    const whatsapp = await inspectWhatsAppConnection(creds);
    // Persist latest token health so global warning banners stay accurate
    if (whatsapp.configured) {
      await db
        .update(companies)
        .set({
          whatsappTokenType:
            whatsapp.tokenType === "unknown"
              ? whatsapp.tokenIsPermanent
                ? "permanent"
                : auth.company.whatsappTokenType
              : whatsapp.tokenType,
          whatsappTokenExpiresAt: whatsapp.tokenExpiresAt
            ? new Date(whatsapp.tokenExpiresAt)
            : whatsapp.tokenIsPermanent
              ? null
              : auth.company.whatsappTokenExpiresAt,
          whatsappTokenLastCheckedAt: new Date(),
        })
        .where(eq(companies.id, auth.user.companyId))
        .catch(() => undefined);
    }
    const origin = new URL(request.url).origin;
    const recentWebhooks = await db
      .select({
        id: webhookEvents.id,
        method: webhookEvents.method,
        phoneNumberId: webhookEvents.phoneNumberId,
        status: webhookEvents.status,
        httpStatus: webhookEvents.httpStatus,
        summary: webhookEvents.summary,
        errorMessage: webhookEvents.errorMessage,
        createdAt: webhookEvents.createdAt,
      })
      .from(webhookEvents)
      .where(
        or(
          eq(webhookEvents.companyId, auth.user.companyId),
          isNull(webhookEvents.companyId),
        ),
      )
      .orderBy(desc(webhookEvents.createdAt))
      .limit(6)
      .catch(() => []);

    return NextResponse.json({
      whatsapp,
      webhookUrl: `${origin}/api/webhooks/whatsapp`,
      verifyTokenConfigured: Boolean(process.env.WHATSAPP_VERIFY_TOKEN),
      emailDirectConfigured: isDirectEmailConfigured(),
      inboxWebhookConfigured: Boolean(process.env.INBOX_WEBHOOK_TOKEN),
      recentWebhooks,
      aiProvider: detectAiProvider(),
      aiModel:
        process.env.GEMINI_API_KEY
          ? process.env.GEMINI_MODEL || "gemini-3.5-flash-lite"
          : process.env.OPENROUTER_API_KEY
            ? process.env.OPENROUTER_MODEL || "openai/gpt-4o-mini"
            : process.env.OPENAI_API_KEY
              ? process.env.OPENAI_MODEL || "gpt-4o-mini"
              : "local",
      remindersMode: process.env.REMINDER_WEBHOOK_URL
        ? "webhook"
        : auth.company.whatsappAutoReminders ||
            (creds.source === "env" && process.env.WHATSAPP_AUTO_REMINDERS === "true")
          ? "whatsapp"
          : "internal",
    });
  } catch {
    return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuth();
    const body = await request.json();
    const to = String(body.to || "").trim();
    const mode = body.mode === "template" ? "template" : "text";
    const text =
      String(body.message || "").trim() ||
      `رسالة اختبار من منصة مُدير (${auth.company.name}) — الربط يعمل بنجاح ✅`;
    const creds = resolveWhatsAppCredentials(auth.company);

    const result =
      mode === "template"
        ? await sendWhatsAppTemplate(
            to,
            String(body.templateName || "hello_world"),
            String(body.language || "en_US"),
            [],
            creds,
          )
        : await sendWhatsAppText(to, text, creds);

    if (!result.ok) {
      return NextResponse.json(
        { ok: false, error: result.error, errorCode: result.errorCode },
        { status: 400 },
      );
    }

    return NextResponse.json({ ok: true, messageId: result.messageId });
  } catch {
    return NextResponse.json({ error: "تعذر إرسال رسالة الاختبار" }, { status: 500 });
  }
}
