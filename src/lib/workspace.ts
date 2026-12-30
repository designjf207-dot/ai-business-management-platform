import { asc, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  activities,
  appointments,
  assistantLogs,
  clients,
  companies,
  conversations,
  invoices,
  messages,
  orders,
  tasks,
  type Company,
} from "@/db/schema";
import { getAuthContext, safeUser } from "@/lib/auth";
import { resolveWhatsAppCredentialsForCompany } from "@/lib/platform";
import { isDirectEmailConfigured } from "@/lib/email";
import { computeWhatsAppTokenStatus } from "@/lib/utils";
import type { SafeCompany, WorkspaceData } from "@/lib/types";

export const DEMO_EMAIL = "demo@mudir.ai";

export function safeCompany(company: Company): SafeCompany {
  const {
    whatsappAccessToken,
    whatsappAppSecret,
    ...rest
  } = company;
  return {
    ...rest,
    whatsappAccessTokenConfigured: Boolean(whatsappAccessToken),
    whatsappAppSecretConfigured: Boolean(whatsappAppSecret),
  };
}

export function detectAiProvider(): "gemini" | "openrouter" | "openai" | "local" {
  if (process.env.GEMINI_API_KEY) return "gemini";
  if (process.env.OPENROUTER_API_KEY) return "openrouter";
  if (process.env.OPENAI_API_KEY) return "openai";
  return "local";
}

export async function getWorkspaceData(): Promise<WorkspaceData | null> {
  const auth = await getAuthContext();
  if (!auth) return null;
  const companyId = auth.user.companyId;
  // P0 Performance: automation runs via Cron (/api/cron/reminders) and manual trigger (/api/automation/run),
  // never blocking every dashboard page load.
  const [
    clientRows,
    orderRows,
    invoiceRows,
    conversationRows,
    messageRows,
    appointmentRows,
    taskRows,
    activityRows,
    logRows,
    refreshedCompany,
  ] = await Promise.all([
    db.select().from(clients).where(eq(clients.companyId, companyId)).orderBy(desc(clients.updatedAt)).limit(500),
    db.select().from(orders).where(eq(orders.companyId, companyId)).orderBy(desc(orders.createdAt)).limit(500),
    db.select().from(invoices).where(eq(invoices.companyId, companyId)).orderBy(desc(invoices.createdAt)).limit(500),
    db.select().from(conversations).where(eq(conversations.companyId, companyId)).orderBy(desc(conversations.lastMessageAt)).limit(200),
    db.select({ message: messages }).from(messages).innerJoin(conversations, eq(messages.conversationId, conversations.id)).where(eq(conversations.companyId, companyId)).orderBy(desc(messages.createdAt)).limit(1000),
    db.select().from(appointments).where(eq(appointments.companyId, companyId)).orderBy(asc(appointments.startsAt)).limit(500),
    db.select().from(tasks).where(eq(tasks.companyId, companyId)).orderBy(asc(tasks.dueAt)).limit(500),
    db.select().from(activities).where(eq(activities.companyId, companyId)).orderBy(desc(activities.createdAt)).limit(40),
    db.select().from(assistantLogs).where(eq(assistantLogs.companyId, companyId)).orderBy(desc(assistantLogs.createdAt)).limit(20),
    db.select().from(companies).where(eq(companies.id, companyId)).limit(1),
  ]);
  const orderedMessages = messageRows.map((row) => row.message).reverse();

  const company = refreshedCompany[0] || auth.company;
  const { creds: waCreds, platform: waPlatform } =
    await resolveWhatsAppCredentialsForCompany(company);
  const waReady = Boolean(waCreds.phoneNumberId && waCreds.accessToken);
  const effectiveTokenType =
    waCreds.source === "platform"
      ? waPlatform?.tokenType || ""
      : company.whatsappTokenType || "";
  const effectiveTokenExpiresAt =
    waCreds.source === "platform"
      ? waPlatform?.tokenExpiresAt ?? null
      : company.whatsappTokenExpiresAt;
  const autoRemindersWa =
    waReady &&
    (Boolean(company.whatsappAutoReminders) ||
      (waCreds.source !== "company" && process.env.WHATSAPP_AUTO_REMINDERS === "true"));
  const aiProvider = detectAiProvider();

  return {
    user: safeUser(auth.user),
    company: safeCompany(company),
    clients: clientRows,
    orders: orderRows,
    invoices: invoiceRows,
    conversations: conversationRows,
    messages: orderedMessages,
    appointments: appointmentRows,
    tasks: taskRows,
    activities: activityRows,
    assistantLogs: logRows,
    integrations: {
      inbox: Boolean(process.env.INBOX_WEBHOOK_TOKEN || process.env.WHATSAPP_VERIFY_TOKEN),
      outbox: Boolean(process.env.MESSAGE_WEBHOOK_URL || waReady),
      reminders: Boolean(process.env.REMINDER_WEBHOOK_URL || autoRemindersWa),
      openAI: aiProvider !== "local",
      aiProvider,
      whatsapp: waReady,
      whatsappSource: waCreds.source,
      whatsappAppIdConfigured: Boolean(waCreds.appId),
      whatsappAppSecret: Boolean(waCreds.appSecret),
      whatsappAutoReminders: Boolean(autoRemindersWa),
      whatsappTokenStatus: computeWhatsAppTokenStatus(
        waReady,
        effectiveTokenExpiresAt,
        effectiveTokenType,
      ),
      whatsappTokenType: effectiveTokenType,
      whatsappTokenExpiresAt: effectiveTokenExpiresAt,
      emailDirect: isDirectEmailConfigured(),
      isDemo: auth.user.email.toLowerCase() === DEMO_EMAIL,
    },
  };
}
