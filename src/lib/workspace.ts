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
} from "@/db/schema";
import { getAuthContext, safeUser } from "@/lib/auth";
import { runAutomation } from "@/lib/automation";
import { isWhatsAppConfigured } from "@/lib/whatsapp";
import type { WorkspaceData } from "@/lib/types";

export async function getWorkspaceData(): Promise<WorkspaceData | null> {
  const auth = await getAuthContext();
  if (!auth) return null;
  const companyId = auth.user.companyId;
  await runAutomation(companyId);
  const [clientRows, orderRows, invoiceRows, conversationRows, messageRows, appointmentRows, taskRows, activityRows, logRows, refreshedCompany] = await Promise.all([
    db.select().from(clients).where(eq(clients.companyId, companyId)).orderBy(desc(clients.updatedAt)),
    db.select().from(orders).where(eq(orders.companyId, companyId)).orderBy(desc(orders.createdAt)),
    db.select().from(invoices).where(eq(invoices.companyId, companyId)).orderBy(desc(invoices.createdAt)),
    db.select().from(conversations).where(eq(conversations.companyId, companyId)).orderBy(desc(conversations.lastMessageAt)),
    db.select({ message: messages }).from(messages).innerJoin(conversations, eq(messages.conversationId, conversations.id)).where(eq(conversations.companyId, companyId)).orderBy(asc(messages.createdAt)),
    db.select().from(appointments).where(eq(appointments.companyId, companyId)).orderBy(asc(appointments.startsAt)),
    db.select().from(tasks).where(eq(tasks.companyId, companyId)).orderBy(asc(tasks.dueAt)),
    db.select().from(activities).where(eq(activities.companyId, companyId)).orderBy(desc(activities.createdAt)).limit(40),
    db.select().from(assistantLogs).where(eq(assistantLogs.companyId, companyId)).orderBy(desc(assistantLogs.createdAt)).limit(20),
    db.select().from(companies).where(eq(companies.id, companyId)).limit(1),
  ]);
  return {
    user: safeUser(auth.user),
    company: refreshedCompany[0] || auth.company,
    clients: clientRows,
    orders: orderRows,
    invoices: invoiceRows,
    conversations: conversationRows,
    messages: messageRows.map((row) => row.message),
    appointments: appointmentRows,
    tasks: taskRows,
    activities: activityRows,
    assistantLogs: logRows,
    integrations: {
      inbox: Boolean(process.env.INBOX_WEBHOOK_TOKEN || process.env.WHATSAPP_VERIFY_TOKEN),
      outbox: Boolean(process.env.MESSAGE_WEBHOOK_URL || isWhatsAppConfigured()),
      reminders: Boolean(process.env.REMINDER_WEBHOOK_URL || (isWhatsAppConfigured() && process.env.WHATSAPP_AUTO_REMINDERS === "true")),
      openAI: Boolean(process.env.GEMINI_API_KEY || process.env.OPENROUTER_API_KEY || process.env.OPENAI_API_KEY),
    },
  };
}
