import type { Appointment, Client, Conversation, Invoice, Order, Task } from "@/lib/types";
import { isInternationalPhone } from "@/lib/utils";

export type ClientHealth = {
  score: number;
  label: string;
  tone: "green" | "amber" | "red";
  daysSinceContact: number;
  paid: number;
  outstanding: number;
  overdueCount: number;
  activeOrders: number;
  unreadCount: number;
  channelsReady: number;
  nextAction: {
    title: string;
    detail: string;
    tone: "urgent" | "warn" | "good";
    actionKind: "inbox" | "invoice" | "order" | "edit" | "appointment";
    actionLabel: string;
  };
};

export function computeClientHealth(params: {
  client: Client;
  orders: Order[];
  invoices: Invoice[];
  conversations: Conversation[];
  appointments: Appointment[];
  tasks: Task[];
  now?: number;
}): ClientHealth {
  const { client, orders, invoices, conversations } = params;
  const now = params.now ?? Date.now();

  const daysSinceContact = Math.max(
    0,
    Math.floor((now - new Date(client.lastContactAt).getTime()) / 86400000),
  );

  const onlyInvoices = invoices.filter((i) => i.kind === "invoice");
  const issued = onlyInvoices
    .filter((i) => !["draft", "cancelled"].includes(i.status))
    .reduce((s, i) => s + Number(i.total), 0);
  const paid = onlyInvoices.reduce((s, i) => s + Number(i.paidAmount), 0);
  const outstanding = onlyInvoices
    .filter((i) => !["paid", "draft", "cancelled"].includes(i.status))
    .reduce((s, i) => s + Math.max(0, Number(i.total) - Number(i.paidAmount)), 0);
  const overdueInvoices = onlyInvoices.filter(
    (i) =>
      i.status === "overdue" ||
      (!["paid", "draft", "cancelled"].includes(i.status) &&
        new Date(i.dueDate).getTime() < now),
  );
  const activeOrders = orders.filter((o) =>
    ["new", "confirmed", "in_progress"].includes(o.status),
  ).length;
  const unreadCount = conversations.reduce((s, c) => s + c.unreadCount, 0);

  const hasWa = Boolean(client.phone && isInternationalPhone(client.phone));
  const hasIg = Boolean(client.instagramId || client.instagramHandle);
  const hasMsgr = Boolean(client.messengerPsid);
  const hasEmail = Boolean(client.email && client.email.includes("@"));
  const channelsReady = [hasWa, hasIg, hasMsgr, hasEmail].filter(Boolean).length;

  // Transparent 0–100 score calculation
  let score = 70;
  // Recency
  if (daysSinceContact <= 2) score += 12;
  else if (daysSinceContact <= 7) score += 6;
  else if (daysSinceContact >= 30) score -= 22;
  else if (daysSinceContact >= 14) score -= 14;
  else score -= 6;

  // Payment discipline
  if (issued > 0) {
    const ratio = paid / issued;
    score += Math.round((ratio - 0.5) * 24);
  }
  if (overdueInvoices.length > 0) {
    score -= Math.min(25, overdueInvoices.length * 10);
  }

  // Engagement & reachability
  if (activeOrders > 0) score += 6;
  if (channelsReady >= 2) score += 6;
  else if (channelsReady === 0) score -= 12;
  if (client.segment === "vip") score += 4;
  if (unreadCount > 0) score -= 5;
  if (client.status === "at_risk") score -= 8;

  score = Math.max(5, Math.min(100, score));

  const label = score >= 75 ? "ممتاز" : score >= 50 ? "مستقر" : "يحتاج انتباه";
  const tone: "green" | "amber" | "red" =
    score >= 75 ? "green" : score >= 50 ? "amber" : "red";

  let nextAction: ClientHealth["nextAction"];
  if (unreadCount > 0) {
    nextAction = {
      title: `رد على ${unreadCount} رسائل غير مقروءة الآن`,
      detail: "العميل بانتظار ردك — سرعة الاستجابة ترفع احتمالية إغلاق الصفقة.",
      tone: "urgent",
      actionKind: "inbox",
      actionLabel: "الرد من صندوق الوارد",
    };
  } else if (overdueInvoices.length > 0) {
    nextAction = {
      title: `تحصيل ${overdueInvoices.length} فاتورة متأخرة`,
      detail: `تذكير ودي عبر واتساب أو البريد لتسريع تحصيل الرصيد المستحق.`,
      tone: "urgent",
      actionKind: "invoice",
      actionLabel: "مراجعة الفواتير",
    };
  } else if (channelsReady === 0) {
    nextAction = {
      title: "استكمل بيانات التواصل للعميل",
      detail: "أضف رقم دولي لواتساب أو حساب إنستغرام أو بريد لتفعيل التواصل السريع.",
      tone: "warn",
      actionKind: "edit",
      actionLabel: "استكمال البيانات",
    };
  } else if (daysSinceContact >= 14) {
    nextAction = {
      title: `متابعة العميل (${daysSinceContact} يوم دون تواصل)`,
      detail: "أرسل رسالة اطمئنان أو عرضاً جديداً قبل أن تبرد العلاقة.",
      tone: "warn",
      actionKind: "inbox",
      actionLabel: "إرسال متابعة",
    };
  } else if (activeOrders === 0 && orders.length > 0) {
    nextAction = {
      title: "فرصة إعادة بيع أو عرض جديد",
      detail: "العميل أنجز طلباته السابقة بنجاح — حجز مكالمة أو إرسال عرض قد يحقق صفقة جديدة.",
      tone: "good",
      actionKind: "order",
      actionLabel: "إنشاء طلب / عرض",
    };
  } else {
    nextAction = {
      title: "العلاقة ممتازة ومنتظمة",
      detail: "استمر في توثيق التحديثات ومراجعة الفواتير والطلبات في مواعيدها.",
      tone: "good",
      actionKind: "appointment",
      actionLabel: "جدولة متابعة",
    };
  }

  return {
    score,
    label,
    tone,
    daysSinceContact,
    paid,
    outstanding,
    overdueCount: overdueInvoices.length,
    activeOrders,
    unreadCount,
    channelsReady,
    nextAction,
  };
}
