import { and, eq, ne } from "drizzle-orm";
import { db } from "@/db";
import { clients, companies, invoices, tasks } from "@/db/schema";
import { logActivity } from "@/lib/resource-service";
import { formatMoney } from "@/lib/utils";
import { sendWhatsAppText } from "@/lib/whatsapp";
import { resolveWhatsAppCredentialsForCompany } from "@/lib/platform";

export async function runAutomation(companyId: string) {
  const [company] = await db.select().from(companies).where(eq(companies.id, companyId)).limit(1);
  if (!company || !company.autoReminders) return { created: 0, delivered: 0, failed: 0, delivery: "disabled" };
  const [invoiceRows, clientRows, existingTasks] = await Promise.all([
    db.select().from(invoices).where(and(eq(invoices.companyId, companyId), eq(invoices.kind, "invoice"), ne(invoices.status, "paid"), ne(invoices.status, "draft"), ne(invoices.status, "cancelled"))),
    db.select().from(clients).where(eq(clients.companyId, companyId)),
    db.select().from(tasks).where(and(eq(tasks.companyId, companyId), eq(tasks.relatedType, "invoice"), ne(tasks.status, "done"))),
  ]);
  let created = 0;
  let delivered = 0;
  let failed = 0;
  const now = Date.now();
  const webhook = process.env.REMINDER_WEBHOOK_URL;
  const { creds: waCreds } = await resolveWhatsAppCredentialsForCompany(company);
  const waAutoEnabled =
    Boolean(waCreds.phoneNumberId && waCreds.accessToken) &&
    (Boolean(company.whatsappAutoReminders) ||
      (waCreds.source !== "company" && process.env.WHATSAPP_AUTO_REMINDERS === "true"));

  for (const invoice of invoiceRows) {
    const due = new Date(invoice.dueDate).getTime();
    const daysToDue = Math.ceil((due - now) / 86400000);
    if (daysToDue > 2) continue;
    if (invoice.lastReminderAt && now - new Date(invoice.lastReminderAt).getTime() < 20 * 3600000) continue;
    const client = clientRows.find((item) => item.id === invoice.clientId);
    const balance = Math.max(0, Number(invoice.total) - Number(invoice.paidAmount));
    if (balance <= 0) continue;
    const alreadyOpen = existingTasks.some((task) => task.relatedId === invoice.id);
    if (!alreadyOpen) {
      await db.insert(tasks).values({
        companyId,
        title: daysToDue < 0 ? `تحصيل الفاتورة المتأخرة ${invoice.documentNumber}` : `تذكير باستحقاق ${invoice.documentNumber}`,
        description: `${client?.companyName || "العميل"} — الرصيد ${formatMoney(balance, company.currency)}. ${daysToDue < 0 ? `متأخرة ${Math.abs(daysToDue)} يوم.` : `تستحق خلال ${daysToDue} يوم.`} راجع قناة التواصل قبل الإرسال الخارجي.`,
        category: "collections",
        priority: daysToDue < 0 ? "urgent" : "high",
        dueAt: new Date(now + 2 * 3600000),
        relatedType: "invoice",
        relatedId: invoice.id,
        assignedTo: "المحاسبة",
        source: "automation",
      });
    }
    let deliveryTitle = `تجهيز تذكير ${invoice.documentNumber}`;
    let deliveryDescription = `${client?.companyName || "العميل"} — تم إنشاء متابعة داخلية بالرصيد المستحق. الإرسال الخارجي يتطلب ربط قناة.`;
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
            ...(process.env.REMINDER_WEBHOOK_TOKEN ? { Authorization: `Bearer ${process.env.REMINDER_WEBHOOK_TOKEN}` } : {}),
          },
          body: JSON.stringify({
            event: "invoice.reminder",
            companyId,
            invoice: { id: invoice.id, number: invoice.documentNumber, balance, currency: company.currency, dueDate: invoice.dueDate, stage: invoice.reminderStage + 1 },
            client: client ? { id: client.id, name: client.name, companyName: client.companyName, email: client.email, phone: client.phone } : null,
            tone: company.reminderTone,
          }),
          signal: AbortSignal.timeout(12000),
        });
        if (!response.ok) throw new Error(`Webhook returned ${response.status}`);
        delivered += 1;
        deliveryTitle = `إرسال تذكير ${invoice.documentNumber}`;
        deliveryDescription = `${client?.companyName || "العميل"} — استلم webhook قناة الشركة حدث التذكير بنجاح (HTTP ${response.status}).`;
      } catch (error) {
        failed += 1;
        deliveryTitle = `تعذر إرسال تذكير ${invoice.documentNumber}`;
        deliveryDescription = `${client?.companyName || "العميل"} — بقيت المتابعة الداخلية محفوظة. فشل webhook: ${error instanceof Error ? error.message : "خطأ اتصال"}.`;
      }
    }
    await db.update(invoices).set({
      status: daysToDue < 0 ? "overdue" : invoice.status === "overdue" ? "sent" : invoice.status,
      reminderStage: invoice.reminderStage + 1,
      lastReminderAt: new Date(),
      updatedAt: new Date(),
    }).where(eq(invoices.id, invoice.id));
    await logActivity(companyId, "reminder", deliveryTitle, deliveryDescription, true);
    created += 1;
  }
  return { created, delivered, failed, delivery: failed ? "failed" : delivered ? "webhook" : "internal" };
}
