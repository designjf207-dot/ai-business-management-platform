"use client";

import Link from "next/link";
import { ArrowLeft, Bot, CalendarDays, CheckCircle2, CircleDollarSign, Clock3, MessageSquareText, Plus, ReceiptText, ShoppingBag, Sparkles, TriangleAlert, UsersRound } from "lucide-react";
import { useState } from "react";
import { useWorkspace } from "./workspace-context";
import { Avatar, Badge, Button, EmptyState, StatusBadge } from "@/components/ui";
import { ChannelIcon, MetricCard, RevenueBars, SectionHeader } from "./shared";
import { formatDate, formatMoney, relativeTime } from "@/lib/utils";

export function Overview() {
  const { data, openForm, setAssistantOpen } = useWorkspace();
  const [now] = useState(() => Date.now());
  const { company, user, invoices, orders, conversations, appointments, tasks, activities, clients } = data;
  const invoiceRows = invoices.filter((item) => item.kind === "invoice");
  const collected = invoiceRows.reduce((sum, item) => sum + Number(item.paidAmount), 0);
  const outstanding = invoiceRows.filter((item) => !["paid", "draft", "cancelled"].includes(item.status)).reduce((sum, item) => sum + Math.max(0, Number(item.total) - Number(item.paidAmount)), 0);
  const activeOrders = orders.filter((item) => ["new", "confirmed", "in_progress"].includes(item.status));
  const unread = conversations.reduce((sum, item) => sum + item.unreadCount, 0);
  const urgentTasks = tasks.filter((item) => item.status !== "done").sort((a, b) => {
    const rank = (value: string) => value === "urgent" ? 0 : value === "high" ? 1 : 2;
    return rank(a.priority) - rank(b.priority) || new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime();
  });
  const upcoming = appointments.filter((item) => item.status === "scheduled" && new Date(item.startsAt) >= new Date(now - 3600000)).slice(0, 4);
  const overdue = invoiceRows.filter((item) => item.status === "overdue" || (!["paid", "draft"].includes(item.status) && new Date(item.dueDate) < new Date()));
  const monthly = buildMonthly(invoiceRows);
  const todayAppointments = upcoming.filter((item) => new Date(item.startsAt).toDateString() === new Date().toDateString());
  const clientName = (id: string | null) => clients.find((item) => item.id === id)?.companyName || "عميل غير مرتبط";

  return <div>
    <SectionHeader title={`صباح الخير، ${user.name.split(" ")[0]}`} description={new Intl.DateTimeFormat("ar-SA", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date())} action={<><Button variant="secondary" onClick={() => openForm("invoices")}><ReceiptText size={16} />فاتورة جديدة</Button><Button onClick={() => setAssistantOpen(true)}><Sparkles size={16} />اسأل مُدير</Button></>} />

    <section className="relative mb-5 overflow-hidden rounded-[24px] bg-forest px-5 py-6 text-white sm:px-7 sm:py-7">
      <div className="subtle-grid absolute inset-0 opacity-40" />
      <div className="animate-breathe absolute -left-16 -top-24 size-72 rounded-full bg-[#5c8b5c]/25 blur-3xl" />
      <div className="relative grid items-center gap-6 lg:grid-cols-[1fr_auto]">
        <div><div className="mb-3 flex items-center gap-2 text-xs font-semibold text-lime"><Bot size={17} />موجز المدير الذكي<span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-normal text-white/65">محدث الآن</span></div><h2 className="max-w-2xl text-balance text-xl font-semibold leading-9 sm:text-2xl">{overdue.length || urgentTasks.length ? "هناك بعض التفاصيل التي تستحق انتباهك قبل أن يبدأ زحام اليوم." : "العمل يسير بهدوء. لا توجد تعطيلات عاجلة حالياً."}</h2><p className="mt-2 max-w-2xl text-sm leading-7 text-white/60">{overdue.length ? `${overdue.length} فواتير متأخرة تحتاج متابعة، و` : ""}{unread} رسائل غير مقروءة، و{todayAppointments.length} مواعيد اليوم. رتّب المهام حسب أثرها على التدفق النقدي وتجربة العميل.</p></div>
        <button onClick={() => setAssistantOpen(true)} className="group flex items-center justify-between gap-8 rounded-2xl bg-lime px-5 py-4 text-right text-forest transition hover:bg-[#cff06a]"><span><span className="block text-xs opacity-65">اختصار ذكي ({data.integrations.aiProvider === "gemini" ? "Gemini" : data.integrations.openAI ? "AI" : "محلي"})</span><span className="mt-1 block text-sm font-bold">ما الذي يحتاج انتباهي؟</span></span><ArrowLeft size={19} className="transition-transform group-hover:-translate-x-1" /></button>
      </div>
    </section>

    <div className="mb-5 grid grid-cols-2 gap-3 xl:grid-cols-4">
      <MetricCard label="إجمالي التحصيل المسجل" value={formatMoney(collected, company.currency)} note={`${invoiceRows.filter((item) => item.status === "paid").length} فواتير مدفوعة بالكامل`} icon={<CircleDollarSign size={20} />} />
      <MetricCard label="مبالغ لم تُحصّل" value={formatMoney(outstanding, company.currency)} note={`${overdue.length} مستندات متأخرة`} icon={<Clock3 size={20} />} tone={overdue.length ? "danger" : "default"} />
      <MetricCard label="قيمة الطلبات النشطة" value={formatMoney(activeOrders.reduce((sum, item) => sum + Number(item.amount), 0), company.currency)} note={`${activeOrders.length} طلبات في مسار التنفيذ`} icon={<ShoppingBag size={20} />} />
      <MetricCard label="بانتظار الرد" value={String(unread)} note={`${conversations.filter((item) => item.status === "open").length} محادثات مفتوحة`} icon={<MessageSquareText size={20} />} />
    </div>

    <div className="mb-5 grid gap-5 xl:grid-cols-[1.5fr_1fr]">
      <section className="panel p-5 sm:p-6"><div className="mb-6 flex items-center justify-between"><div><h3 className="text-sm font-bold">حركة التحصيل</h3><p className="mt-1 text-xs text-[#8a948d]">المدفوعات المسجلة حسب تاريخ إصدار الفاتورة</p></div><Link href="/dashboard/reports" className="flex items-center gap-1 text-xs font-semibold text-emerald hover:underline">التقرير الكامل<ArrowLeft size={13} /></Link></div><RevenueBars values={monthly.values} labels={monthly.labels} currency={company.currency} /><div className="mt-4 flex items-center justify-between border-t border-line pt-4 text-xs"><span className="text-[#849087]">متوسط التحصيل الشهري</span><span className="font-bold">{formatMoney(monthly.values.reduce((a, b) => a + b, 0) / 6, company.currency)}</span></div></section>
      <section className="panel p-5 sm:p-6"><div className="mb-4 flex items-center justify-between"><div><h3 className="text-sm font-bold">ما يحتاج انتباهك</h3><p className="mt-1 text-xs text-[#8a948d]">مرتبة حسب الأولوية والاستحقاق</p></div><Badge tone={urgentTasks.length ? "amber" : "green"}>{urgentTasks.length} مفتوحة</Badge></div>{urgentTasks.length ? <div className="divide-y divide-line">{urgentTasks.slice(0, 4).map((task) => <Link href="/dashboard/tasks" key={task.id} className="group flex gap-3 py-3.5 first:pt-1"><span className={`mt-1 flex size-7 shrink-0 items-center justify-center rounded-lg ${task.priority === "urgent" ? "bg-[#fff0eb] text-[#b95541]" : "bg-[#fff6df] text-[#9d711c]"}`}><TriangleAlert size={14} /></span><span className="min-w-0 flex-1"><span className="block truncate text-[13px] font-semibold group-hover:text-emerald">{task.title}</span><span className="mt-1 block text-[11px] text-[#879189]">{task.assignedTo} · {formatDate(task.dueAt, "ar-SA", true)}</span></span><ArrowLeft size={14} className="mt-2 shrink-0 text-[#b0b8b2] transition group-hover:-translate-x-1" /></Link>)}</div> : <EmptyState icon={<CheckCircle2 />} title="كل شيء تحت السيطرة" description="لا توجد مهام مفتوحة. أضف مهمة أو استمتع بصفاء قائمتك." action={<Button size="sm" variant="secondary" onClick={() => openForm("tasks")}><Plus size={14} />مهمة</Button>} />}</section>
    </div>

    <div className="mb-5 grid gap-5 xl:grid-cols-[1fr_1.4fr]">
      <section className="panel p-5 sm:p-6"><div className="mb-4 flex items-center justify-between"><h3 className="flex items-center gap-2 text-sm font-bold"><CalendarDays size={17} className="text-emerald" />المواعيد القادمة</h3><Link href="/dashboard/calendar" className="text-xs font-semibold text-emerald">الجدول</Link></div>{upcoming.length ? <div className="space-y-3">{upcoming.map((appointment) => <div key={appointment.id} className="flex items-center gap-3 rounded-xl border border-line p-3"><div className="flex w-12 shrink-0 flex-col items-center rounded-lg bg-[#edf3eb] py-2"><span className="text-lg font-bold leading-5">{new Date(appointment.startsAt).getDate()}</span><span className="text-[10px] text-[#738078]">{new Intl.DateTimeFormat("ar", { month: "short" }).format(new Date(appointment.startsAt))}</span></div><div className="min-w-0 flex-1"><p className="truncate text-[13px] font-semibold">{appointment.title}</p><p className="mt-1 truncate text-[11px] text-[#849087]">{new Intl.DateTimeFormat("ar-SA", { hour: "numeric", minute: "2-digit" }).format(new Date(appointment.startsAt))} · {appointment.staffName}</p></div><Avatar name={clientName(appointment.clientId)} className="size-8 text-[10px]" /></div>)}</div> : <EmptyState icon={<CalendarDays />} title="جدولك متاح" description="لا توجد مواعيد قادمة. أنشئ موعداً واربطه بعميل ومسؤول." action={<Button size="sm" onClick={() => openForm("appointments")}>إضافة موعد</Button>} />}</section>
      <section className="panel overflow-hidden"><div className="flex items-center justify-between px-5 py-4 sm:px-6"><div><h3 className="text-sm font-bold">أحدث الطلبات</h3><p className="mt-1 text-xs text-[#8a948d]">لقطة مباشرة من مسار المبيعات</p></div><Button size="sm" variant="ghost" onClick={() => openForm("orders")}><Plus size={14} />طلب</Button></div>{orders.length ? <div className="overflow-x-auto"><table className="w-full min-w-[600px] text-right text-xs"><thead className="bg-[#f8faf7] text-[#879189]"><tr><th className="px-6 py-2.5 font-medium">الطلب</th><th className="px-3 py-2.5 font-medium">العميل</th><th className="px-3 py-2.5 font-medium">الحالة</th><th className="px-6 py-2.5 text-left font-medium">القيمة</th></tr></thead><tbody className="divide-y divide-line">{orders.slice(0, 5).map((order) => <tr key={order.id} className="hover:bg-[#fafbf9]"><td className="px-6 py-3.5"><Link href="/dashboard/orders" className="font-semibold hover:text-emerald">{order.title}</Link><span className="mt-1 block text-[10px] text-[#929b94]">{order.orderNumber}</span></td><td className="px-3 py-3.5 text-[#657269]">{clientName(order.clientId)}</td><td className="px-3 py-3.5"><StatusBadge status={order.status} /></td><td className="px-6 py-3.5 text-left font-semibold ltr">{formatMoney(order.amount, company.currency)}</td></tr>)}</tbody></table></div> : <EmptyState icon={<ShoppingBag />} title="لا توجد طلبات بعد" description="أنشئ أول طلب واربطه بالعميل وبنود الخدمة." action={<Button onClick={() => openForm("orders")}>إنشاء طلب</Button>} />}</section>
    </div>

    <section className="panel p-5 sm:p-6"><div className="mb-5 flex items-center justify-between"><div><h3 className="text-sm font-bold">نبض مساحة العمل</h3><p className="mt-1 text-xs text-[#8a948d]">ما فعله الفريق والمساعد مؤخراً</p></div><UsersRound size={18} className="text-[#8a958c]" /></div>{activities.length ? <div className="grid gap-x-8 gap-y-5 md:grid-cols-2">{activities.slice(0, 6).map((activity) => <div key={activity.id} className="flex gap-3"><div className={`mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg ${activity.isAi ? "bg-[#eaf3df] text-[#527a36]" : "bg-[#edf1ed] text-[#6f7e73]"}`}>{activity.isAi ? <Sparkles size={14} /> : <ChannelIcon channel={activity.type} size={14} />}</div><div className="min-w-0"><p className="text-[13px] font-semibold">{activity.title}</p><p className="mt-1 line-clamp-2 text-[11px] leading-5 text-[#818c84]">{activity.description}</p><p className="mt-1 text-[10px] text-[#a0a8a2]">{activity.actor} · {relativeTime(activity.createdAt)}</p></div></div>)}</div> : <p className="py-6 text-center text-sm text-[#879189]">سيظهر هنا نشاط فريقك وأوامر المساعد.</p>}</section>
  </div>;
}

function buildMonthly(rows: ReturnType<typeof useWorkspace>["data"]["invoices"]) {
  const values: number[] = [];
  const labels: string[] = [];
  const now = new Date();
  for (let offset = 5; offset >= 0; offset -= 1) {
    const date = new Date(now.getFullYear(), now.getMonth() - offset, 1);
    values.push(rows.filter((item) => { const issued = new Date(item.issueDate); return issued.getMonth() === date.getMonth() && issued.getFullYear() === date.getFullYear(); }).reduce((sum, item) => sum + Number(item.paidAmount), 0));
    labels.push(new Intl.DateTimeFormat("ar", { month: "short" }).format(date));
  }
  return { values, labels };
}
