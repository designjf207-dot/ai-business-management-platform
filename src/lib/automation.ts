import { and, eq, ne } from "drizzle-orm";
import { db } from "@/db";
import {
  appointments,
  clients,
  companies,
  conversations,
  invoices,
  orders,
  tasks,
} from "@/db/schema";
import { logActivity } from "@/lib/resource-service";
import { formatDate, formatMoney } from "@/lib/utils";
import { sendWhatsAppText } from "@/lib/whatsapp";
import { resolveWhatsAppCredentialsForCompany } from "@/lib/platform";

export type AutomationRunSummary = {
  created: number;
  delivered: number;
  failed: number;
  overdueInvoices: number;
  staleClients: number;
  slaConversations: number;
  overdueOrders: number;
  upcomingAppointments: number;
  delivery: string;
};

export async function runAutomation(companyId: string): Promise<AutomationRunSummary> {
  const [company] = await db
    .select()
    .from(companies)
    .where(eq(companies.id, companyId))
    .limit(1);

  if (!company) {
    return {
      created: 0,
      delivered: 0,
      failed: 0,
      overdueInvoices: 0,
      staleClients: 0,
      slaConversations: 0,
      overdueOrders: 0,
      upcomingAppointments: 0,
      delivery: "disabled",
    };
  }

  const doReminders = Boolean(company.autoReminders);
  const doFollowups = Boolean(company.autoFollowups);
  if (!doReminders && !doFollowups) {
    return {
      created: 0,
      delivered: 0,
      failed: 0,
      overdueInvoices: 0,
      staleClients: 0,
      slaConversations: 0,
      overdueOrders: 0,
      upcomingAppointments: 0,
      delivery: "disabled",
    };
  }

  const [
    invoiceRows,
    clientRows,
    orderRows,
    conversationRows,
    appointmentRows,
    openTasks,
  ] = await Promise.all([
    db
      .select()
      .from(invoices)
      .where(
        and(
          eq(invoices.companyId, companyId),
          eq(invoices.kind, "invoice"),
          ne(invoices.status, "paid"),
          ne(invoices.status, "draft"),
          ne(invoices.status, "cancelled"),
        ),
      ),
    db.select().from(clients).where(eq(clients.companyId, companyId)),
    db.select().from(orders).where(eq(orders.companyId, companyId)),
    db.select().from(conversations).where(eq(conversations.companyId, companyId)),
    db.select().from(appointments).where(eq(appointments.companyId, companyId)),
    db
      .select({
        relatedType: tasks.relatedType,
        relatedId: tasks.relatedId,
      })
      .from(tasks)
      .where(and(eq(tasks.companyId, companyId), ne(tasks.status, "done"))),
  ]);

  const hasOpenTask = (type: string, id: string) =>
    openTasks.some((t) => t.relatedType === type && t.relatedId === id);

  let created = 0;
  let delivered = 0;
  let failed = 0;
  let overdueInvoices = 0;
  let staleClients = 0;
  let slaConversations = 0;
  let overdueOrders = 0;
  let upcomingAppointments = 0;

  const now = Date.now();
  const webhook = process.env.REMINDER_WEBHOOK_URL;
  const { creds: waCreds } = await resolveWhatsAppCredentialsForCompany(company);
  const waAutoEnabled =
    Boolean(waCreds.phoneNumberId && waCreds.accessToken) &&
    (Boolean(company.whatsappAutoReminders) ||
      (waCreds.source !== "company" &&
        process.env.WHATSAPP_AUTO_REMINDERS === "true"));

  // 1) Invoice overdue flip + reminders
  if (doReminders) {
    for (const invoice of invoiceRows) {
      const due = new Date(invoice.dueDate).getTime();
      const daysToDue = Math.ceil((due - now) / 86400000);
      if (daysToDue > 2) continue;
      if (daysToDue < 0) overdueInvoices += 1;

      if (
        invoice.lastReminderAt &&
        now - new Date(invoice.lastReminderAt).getTime() < 20 * 3600000
      ) {
        continue;
      }

      const client = clientRows.find((item) => item.id === invoice.clientId);
      const balance = Math.max(0, Number(invoice.total) - Number(invoice.paidAmount));
      if (balance <= 0) continue;

      if (!hasOpenTask("invoice", invoice.id)) {
        await db.insert(tasks).values({
          companyId,
          title:
            daysToDue < 0
              ? `تحصيل الفاتورة المتأخرة ${invoice.documentNumber}`
              : `تذكير باستحقاق ${invoice.documentNumber}`,
          description: `${client?.companyName || "العميل"} — الرصيد ${formatMoney(balance, company.currency)}. ${daysToDue < 0 ? `متأخرة ${Math.abs(daysToDue)} يوم.` : `تستحق خلال ${daysToDue} يوم.`} راجع قناة التواصل قبل الإرسال الخارجي.`,
          category: "collections",
          priority: daysToDue < 0 ? "urgent" : "high",
          dueAt: new Date(now + 2 * 3600000),
          relatedType: "invoice",
          relatedId: invoice.id,
          assignedTo: "المحاسبة",
          source: "automation",
        });
        openTasks.push({ relatedType: "invoice", relatedId: invoice.id });
      }

      let deliveryTitle = `تجهيز تذكير ${invoice.documentNumber}`;
      let deliveryDescription = `${client?.companyName || "العميل"} — تم إنشاء متابعة داخلية بالرصيد المستحق.`;

      if (!webhook && waAutoEnabled && client?.phone) {
        const reminderText =
          company.reminderTone === "formal"
            ? `تذكير رسمي بشأن الفاتورة رقم ${invoice.documentNumber} بمبلغ متبقٍ قدره ${formatMoney(balance, company.currency)}. يُرجى تأكيد السداد أو مشاركة إيصال التحويل.`
            : `أهلاً ${client.name || ""}، نود تذكيركم بلطف بالفاتورة رقم ${invoice.documentNumber} والرصيد المتبقي ${formatMoney(balance, company.currency)}. إذا تم التحويل بالفعل نرجو مشاركة الإشعار لتحديث الحساب.`;
        const waResult = await sendWhatsAppText(client.phone, reminderText, waCreds);
        if (waResult.ok) {
          delivered += 1;
          deliveryTitle = `إرسال تذكير واتساب ${invoice.documentNumber}`;
          deliveryDescription = `${client.companyName} — تم إرسال التذكير مباشرة عبر Meta WhatsApp Cloud API.`;
        } else {
          failed += 1;
          deliveryTitle = `تعذر إرسال تذكير واتساب ${invoice.documentNumber}`;
          deliveryDescription = `${client.companyName} — بقيت المتابعة الداخلية محفوظة. فشل واتساب: ${waResult.error}.`;
        }
      } else if (webhook) {
        try {
          const response = await fetch(webhook, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              ...(process.env.REMINDER_WEBHOOK_TOKEN
                ? { Authorization: `Bearer ${process.env.REMINDER_WEBHOOK_TOKEN}` }
                : {}),
            },
            body: JSON.stringify({
              event: "invoice.reminder",
              companyId,
              invoice: {
                id: invoice.id,
                number: invoice.documentNumber,
                balance,
                currency: company.currency,
                dueDate: invoice.dueDate,
                stage: invoice.reminderStage + 1,
              },
              client: client
                ? {
                    id: client.id,
                    name: client.name,
                    companyName: client.companyName,
                    email: client.email,
                    phone: client.phone,
                  }
                : null,
              tone: company.reminderTone,
            }),
            signal: AbortSignal.timeout(12000),
          });
          if (!response.ok) throw new Error(`Webhook returned ${response.status}`);
          delivered += 1;
          deliveryTitle = `إرسال تذكير ${invoice.documentNumber}`;
          deliveryDescription = `${client?.companyName || "العميل"} — استلم webhook حدث التذكير بنجاح.`;
        } catch (error) {
          failed += 1;
          deliveryTitle = `تعذر إرسال تذكير ${invoice.documentNumber}`;
          deliveryDescription = `${client?.companyName || "العميل"} — فشل webhook: ${error instanceof Error ? error.message : "خطأ اتصال"}.`;
        }
      }

      await db
        .update(invoices)
        .set({
          status:
            daysToDue < 0
              ? "overdue"
              : invoice.status === "overdue"
                ? "sent"
                : invoice.status,
          reminderStage: invoice.reminderStage + 1,
          lastReminderAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(invoices.id, invoice.id));

      await logActivity(companyId, "reminder", deliveryTitle, deliveryDescription, true);
      created += 1;
    }
  }

  // 2–5) Smart Operational Follow-ups (idempotent, zero duplicates)
  if (doFollowups) {
    // 2) Stale clients (7+ days no contact -> follow-up task; 14+ days active -> at_risk)
    for (const client of clientRows) {
      if (!["active", "lead"].includes(client.status)) continue;
      const daysSilent = Math.floor(
        (now - new Date(client.lastContactAt).getTime()) / 86400000,
      );
      if (daysSilent < 7) continue;

      if (client.status === "active" && daysSilent >= 14) {
        await db
          .update(clients)
          .set({ status: "at_risk", updatedAt: new Date() })
          .where(eq(clients.id, client.id));
        await logActivity(
          companyId,
          "client",
          `تنبيه تلقائي: ${client.companyName} يحتاج متابعة`,
          `لم يُسجَّل تواصل منذ ${daysSilent} يوماً، وتم تغيير حالته تلقائياً إلى «يحتاج متابعة».`,
          true,
        );
      }

      if (!hasOpenTask("client", client.id)) {
        await db.insert(tasks).values({
          companyId,
          title: `متابعة العميل ${client.companyName} (${daysSilent} يوم دون تواصل)`,
          description: `آخر تواصل كان ${formatDate(client.lastContactAt)}. أرسل رسالة اطمئنان أو عرضاً مخصصاً للحفاظ على العلاقة.`,
          category: "sales",
          priority: daysSilent >= 14 ? "high" : "normal",
          dueAt: new Date(now + 24 * 3600000),
          relatedType: "client",
          relatedId: client.id,
          assignedTo: "المبيعات",
          source: "automation",
        });
        openTasks.push({ relatedType: "client", relatedId: client.id });
        staleClients += 1;
        created += 1;
      }
    }

    // 3) Inbox SLA watch (unread > 4 hours -> escalate priority + reminder task)
    for (const conv of conversationRows) {
      if (conv.status !== "open" || conv.unreadCount <= 0) continue;
      const hoursWaiting = (now - new Date(conv.lastMessageAt).getTime()) / 3600000;
      if (hoursWaiting < 4) continue;

      if (conv.priority === "normal" || conv.priority === "low") {
        await db
          .update(conversations)
          .set({ priority: "high" })
          .where(eq(conversations.id, conv.id));
      }

      if (!hasOpenTask("conversation", conv.id)) {
        await db.insert(tasks).values({
          companyId,
          title: `رد متأخر على محادثة: ${conv.subject}`,
          description: `توجد ${conv.unreadCount} رسالة غير مقروءة بانتظار الرد منذ ${Math.round(hoursWaiting)} ساعة.`,
          category: "operations",
          priority: hoursWaiting >= 12 ? "urgent" : "high",
          dueAt: new Date(now + 3600000),
          relatedType: "conversation",
          relatedId: conv.id,
          assignedTo: conv.assignee || "المساعد الذكي",
          source: "automation",
        });
        openTasks.push({ relatedType: "conversation", relatedId: conv.id });
        slaConversations += 1;
        created += 1;
      }
    }

    // 4) Overdue or due-today orders
    for (const order of orderRows) {
      if (!["new", "confirmed", "in_progress"].includes(order.status) || !order.dueDate) {
        continue;
      }
      const hoursToDue = (new Date(order.dueDate).getTime() - now) / 3600000;
      if (hoursToDue > 12) continue;

      if (!hasOpenTask("order", order.id)) {
        const late = hoursToDue < 0;
        await db.insert(tasks).values({
          companyId,
          title: late
            ? `تجاوز موعد التسليم: ${order.orderNumber} — ${order.title}`
            : `تسليم قريب اليوم: ${order.orderNumber} — ${order.title}`,
          description: `موعد التسليم ${formatDate(order.dueDate, "ar-SA", true)}. المسؤول: ${order.assignedTo}.`,
          category: "delivery",
          priority: late ? "urgent" : "high",
          dueAt: new Date(now + 2 * 3600000),
          relatedType: "order",
          relatedId: order.id,
          assignedTo: order.assignedTo || "المدير",
          source: "automation",
        });
        openTasks.push({ relatedType: "order", relatedId: order.id });
        overdueOrders += 1;
        created += 1;
      }
    }

    // 5) Upcoming appointments within 24 hours
    for (const apt of appointmentRows) {
      if (apt.status !== "scheduled") continue;
      const msUntil = new Date(apt.startsAt).getTime() - now;
      if (msUntil < 0 || msUntil > 24 * 3600000) continue;

      if (!hasOpenTask("appointment", apt.id)) {
        await db.insert(tasks).values({
          companyId,
          title: `تحضير لموعد قادم: ${apt.title}`,
          description: `الموعد يبدأ ${formatDate(apt.startsAt, "ar-SA", true)} (${apt.location}) مع ${apt.staffName}.`,
          category: "operations",
          priority: msUntil <= 3 * 3600000 ? "high" : "normal",
          dueAt: new Date(apt.startsAt),
          relatedType: "appointment",
          relatedId: apt.id,
          assignedTo: apt.staffName || "المدير",
          source: "automation",
        });
        openTasks.push({ relatedType: "appointment", relatedId: apt.id });
        upcomingAppointments += 1;
        created += 1;
      }
    }
  }

  return {
    created,
    delivered,
    failed,
    overdueInvoices,
    staleClients,
    slaConversations,
    overdueOrders,
    upcomingAppointments,
    delivery: failed ? "failed" : delivered ? "webhook" : "internal",
  };
}
