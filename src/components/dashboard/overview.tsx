"use client";

import Link from "next/link";
import {
  Activity,
  ArrowLeft,
  Bot,
  CalendarDays,
  CheckCircle2,
  CircleAlert,
  CircleDollarSign,
  Clock3,
  MessageSquareText,
  Plus,
  ReceiptText,
  ShieldAlert,
  ShoppingBag,
  Sparkles,
  TriangleAlert,
  UsersRound,
} from "lucide-react";
import { useMemo, useState } from "react";
import { useWorkspace } from "./workspace-context";
import { Avatar, Badge, Button, EmptyState, StatusBadge } from "@/components/ui";
import { ChannelIcon, MetricCard, ProgressBar, RevenueBars, SectionHeader } from "./shared";
import { computeClientHealth } from "@/lib/client-intelligence";
import { formatDate, formatMoney, relativeTime } from "@/lib/utils";

export function Overview() {
  const { data, openForm, setAssistantOpen } = useWorkspace();
  const [now] = useState(() => Date.now());
  const { company, user, invoices, orders, conversations, appointments, tasks, activities, clients } = data;

  const invoiceRows = useMemo(() => invoices.filter((item) => item.kind === "invoice"), [invoices]);
  const collected = useMemo(
    () => invoiceRows.reduce((sum, item) => sum + Number(item.paidAmount), 0),
    [invoiceRows],
  );
  const totalBilled = useMemo(
    () =>
      invoiceRows
        .filter((item) => !["draft", "cancelled"].includes(item.status))
        .reduce((sum, item) => sum + Number(item.total), 0),
    [invoiceRows],
  );
  const collectionRate = totalBilled > 0 ? Math.round((collected / totalBilled) * 100) : 0;

  const outstanding = useMemo(
    () =>
      invoiceRows
        .filter((item) => !["paid", "draft", "cancelled"].includes(item.status))
        .reduce((sum, item) => sum + Math.max(0, Number(item.total) - Number(item.paidAmount)), 0),
    [invoiceRows],
  );

  const overdue = useMemo(
    () =>
      invoiceRows.filter(
        (item) =>
          item.status === "overdue" ||
          (!["paid", "draft", "cancelled"].includes(item.status) && new Date(item.dueDate).getTime() < now),
      ),
    [invoiceRows, now],
  );
  const overdueAmount = useMemo(
    () => overdue.reduce((sum, item) => sum + Math.max(0, Number(item.total) - Number(item.paidAmount)), 0),
    [overdue],
  );

  const activeOrders = useMemo(
    () => orders.filter((item) => ["new", "confirmed", "in_progress"].includes(item.status)),
    [orders],
  );
  const unread = useMemo(
    () => conversations.reduce((sum, item) => sum + item.unreadCount, 0),
    [conversations],
  );

  const urgentTasks = useMemo(
    () =>
      tasks
        .filter((item) => item.status !== "done")
        .sort((a, b) => {
          const rank = (value: string) => (value === "urgent" ? 0 : value === "high" ? 1 : 2);
          return rank(a.priority) - rank(b.priority) || new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime();
        }),
    [tasks],
  );
  const overdueTasks = useMemo(
    () => urgentTasks.filter((item) => new Date(item.dueAt).getTime() < now),
    [urgentTasks, now],
  );

  const upcoming = useMemo(
    () =>
      appointments
        .filter((item) => item.status === "scheduled" && new Date(item.startsAt).getTime() >= now - 3600000)
        .sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime())
        .slice(0, 4),
    [appointments, now],
  );
  const todayAppointments = useMemo(() => {
    const todayStr = new Date(now).toDateString();
    return upcoming.filter((item) => new Date(item.startsAt).toDateString() === todayStr);
  }, [upcoming, now]);

  const atRiskClients = useMemo(() => {
    return clients
      .map((client) => ({
        client,
        health: computeClientHealth({
          client,
          orders: orders.filter((o) => o.clientId === client.id),
          invoices: invoices.filter((i) => i.clientId === client.id),
          conversations: conversations.filter((c) => c.clientId === client.id),
          appointments: appointments.filter((a) => a.clientId === client.id),
          tasks: tasks.filter((t) => t.relatedType === "client" && t.relatedId === client.id),
          now,
        }),
      }))
      .filter((entry) => entry.health.tone === "red" || entry.health.tone === "amber")
      .sort((a, b) => a.health.score - b.health.score);
  }, [clients, orders, invoices, conversations, appointments, tasks, now]);

  const monthly = useMemo(() => buildMonthly(invoiceRows, now), [invoiceRows, now]);
  const clientName = (id: string | null) => clients.find((item) => item.id === id)?.companyName || "عميل غير مرتبط";

  // Live company health status
  const riskPoints =
    (overdue.length > 0 ? 2 : 0) +
    (unread > 3 ? 1 : 0) +
    (overdueTasks.length > 0 ? 1 : 0) +
    (atRiskClients.filter((c) => c.health.tone === "red").length > 0 ? 1 : 0);

  const healthMeta =
    riskPoints >= 3
      ? { label: "يحتاج تدخلاً عاجلاً", badgeTone: "red" as const, dot: "bg-[#f59387]" }
      : riskPoints >= 1
        ? { label: "يحتاج متابعة اليوم", badgeTone: "amber" as const, dot: "bg-[#f2c96b]" }
        : { label: "الوضع سليم ومستقر", badgeTone: "lime" as const, dot: "bg-lime" };

  // Priority actions strip (only real non-zero items)
  const priorityActions = [
    overdue.length > 0 && {
      key: "overdue",
      title: `${overdue.length} فواتير متأخرة`,
      detail: formatMoney(overdueAmount, company.currency),
      href: "/dashboard/billing",
      cta: "مراجعة التحصيل",
      tone: "danger" as const,
      icon: ReceiptText,
    },
    unread > 0 && {
      key: "unread",
      title: `${unread} رسائل غير مقروءة`,
      detail: `${conversations.filter((c) => c.unreadCount > 0).length} محادثات بانتظارك`,
      href: "/dashboard/inbox",
      cta: "افتح الوارد",
      tone: "emerald" as const,
      icon: MessageSquareText,
    },
    atRiskClients.length > 0 && {
      key: "risk-clients",
      title: `${atRiskClients.length} عملاء يحتاجون متابعة`,
      detail: `أبرزهم: ${atRiskClients[0].client.companyName}`,
      href: `/dashboard/clients/${atRiskClients[0].client.id}`,
      cta: "افتح الملف",
      tone: "warning" as const,
      icon: UsersRound,
    },
    (overdueTasks.length > 0 || urgentTasks.filter((t) => t.priority === "urgent").length > 0) && {
      key: "urgent-tasks",
      title: `${Math.max(overdueTasks.length, urgentTasks.filter((t) => t.priority === "urgent").length)} مهام عاجلة`,
      detail: overdueTasks.length ? `${overdueTasks.length} تجاوزت موعدها` : "أولوية قصوى اليوم",
      href: "/dashboard/tasks",
      cta: "إنجاز المهام",
      tone: "warning" as const,
      icon: ShieldAlert,
    },
  ].filter(Boolean) as Array<{
    key: string;
    title: string;
    detail: string;
    href: string;
    cta: string;
    tone: "danger" | "warning" | "emerald";
    icon: typeof ReceiptText;
  }>;

  const formattedDate = new Intl.DateTimeFormat("ar-SA", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(now));

  return (
    <div>
      <SectionHeader
        eyebrow="مركز قيادة الأعمال · Emerald Intelligence"
        title={`صباح الخير، ${user.name.split(" ")[0]}`}
        description={formattedDate}
        action={
          <>
            <Button variant="secondary" onClick={() => openForm("invoices")}>
              <ReceiptText size={16} />
              فاتورة جديدة
            </Button>
            <Button variant="lime" onClick={() => setAssistantOpen(true)}>
              <Sparkles size={16} />
              اسأل مُدير
            </Button>
          </>
        }
      />

      {/* Executive AI Command Hero */}
      <section className="ai-accent-card relative mb-5 overflow-hidden rounded-[24px] px-5 py-6 text-white sm:px-7 sm:py-7">
        <div className="subtle-grid absolute inset-0 opacity-35" />
        <div className="animate-breathe absolute -left-20 -top-24 size-72 rounded-full bg-[#C8F169]/12 blur-3xl" />
        <div className="relative grid items-center gap-6 lg:grid-cols-[1fr_auto]">
          <div>
            <div className="mb-3 flex flex-wrap items-center gap-2 text-xs font-semibold">
              <span className="inline-flex items-center gap-1.5 text-lime">
                <Bot size={16} />
                موجز مُدير الذكي
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[.08] px-2.5 py-0.5 text-[10px] font-semibold text-white/90">
                <span className={`size-1.5 rounded-full ${healthMeta.dot}`} />
                {healthMeta.label}
              </span>
              <span className="rounded-full bg-white/[.08] px-2 py-0.5 text-[10px] font-normal text-white/65">
                {data.integrations.aiProvider === "gemini" ? "Gemini نشط" : data.integrations.openAI ? "AI نشط" : "محرك محلي"}
              </span>
            </div>

            <h2 className="max-w-2xl text-balance text-xl font-semibold leading-9 sm:text-2xl">
              {overdue.length || urgentTasks.length
                ? "هناك أولويات مباشرة تستحق قرارك قبل أن يزدحم اليوم."
                : "أعمالك تسير بهدوء وانتظام. لا توجد اختناقات عاجلة حالياً."}
            </h2>

            <p className="mt-2 max-w-2xl text-sm leading-7 text-white/70">
              {overdue.length
                ? `${overdue.length} فواتير متأخرة بقيمة ${formatMoney(overdueAmount, company.currency)}، `
                : "لا توجد فواتير متأخرة، "}
              {unread} رسائل غير مقروءة، {todayAppointments.length} مواعيد اليوم، و{atRiskClients.length} عملاء يحتاجون متابعة.
            </p>
          </div>

          <button
            onClick={() => setAssistantOpen(true)}
            className="group flex items-center justify-between gap-6 rounded-2xl bg-lime px-5 py-4 text-right text-[#103C35] shadow-[0_10px_30px_rgba(200,241,105,0.18)] transition hover:bg-[var(--lime-hover)]"
          >
            <span>
              <span className="block text-[11px] font-medium opacity-75">
                اختصار ذكي ({data.integrations.aiProvider === "gemini" ? "Gemini" : data.integrations.openAI ? "AI" : "محلي"})
              </span>
              <span className="mt-1 block text-sm font-bold">ما الذي يحتاج انتباهي؟</span>
            </span>
            <ArrowLeft size={18} className="shrink-0 transition-transform group-hover:-translate-x-1" />
          </button>
        </div>
      </section>

      {/* Priority Action Strip — Real non-zero risks & operational triggers */}
      {priorityActions.length > 0 && (
        <section className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="الإجراءات ذات الأولوية">
          {priorityActions.map((item) => {
            const Icon = item.icon;
            const toneStyles =
              item.tone === "danger"
                ? "border-[var(--danger-border)] bg-[var(--danger-bg)] text-[var(--danger)]"
                : item.tone === "warning"
                  ? "border-[var(--warning-border)] bg-[var(--warning-bg)] text-[var(--warning)]"
                  : "border-[var(--success-border)] bg-[var(--success-bg)] text-[var(--success)]";
            return (
              <Link
                key={item.key}
                href={item.href}
                className="panel group flex items-center gap-3 p-3.5 transition hover:-translate-y-0.5 hover:border-[var(--line-strong)] hover:shadow-[var(--shadow-sm)]"
              >
                <span className={`flex size-10 shrink-0 items-center justify-center rounded-xl border ${toneStyles}`}>
                  <Icon size={17} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-bold text-ink">{item.title}</p>
                  <p className="mt-0.5 truncate text-[11px] text-muted">{item.detail}</p>
                </div>
                <ArrowLeft size={15} className="shrink-0 text-muted transition group-hover:-translate-x-1 group-hover:text-emerald" />
              </Link>
            );
          })}
        </section>
      )}

      {/* Core KPI Row */}
      <div className="mb-5 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <MetricCard
          href="/dashboard/billing"
          label="إجمالي التحصيل المسجل"
          value={formatMoney(collected, company.currency)}
          note={`نسبة التحصيل ${collectionRate}% · ${invoiceRows.filter((item) => item.status === "paid").length} مدفوعة`}
          icon={<CircleDollarSign size={20} />}
        />
        <MetricCard
          href="/dashboard/billing"
          label="مبالغ لم تُحصّل"
          value={formatMoney(outstanding, company.currency)}
          note={overdue.length ? `${overdue.length} مستندات متأخرة` : "لا توجد مستندات متأخرة"}
          icon={<Clock3 size={20} />}
          tone={overdue.length ? "danger" : "default"}
        />
        <MetricCard
          href="/dashboard/orders"
          label="قيمة الطلبات النشطة"
          value={formatMoney(
            activeOrders.reduce((sum, item) => sum + Number(item.amount), 0),
            company.currency,
          )}
          note={`${activeOrders.length} طلبات في مسار التنفيذ`}
          icon={<ShoppingBag size={20} />}
        />
        <MetricCard
          href="/dashboard/inbox"
          label="بانتظار الرد"
          value={String(unread)}
          note={`${conversations.filter((item) => item.status === "open").length} محادثات مفتوحة`}
          icon={<MessageSquareText size={20} />}
        />
      </div>

      {/* Main Command Grid: Cashflow + Attention Queue */}
      <div className="mb-5 grid gap-5 xl:grid-cols-[1.5fr_1fr]">
        <section className="panel p-5 sm:p-6">
          <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-ink">حركة التحصيل والتدفق النقدي</h3>
              <p className="mt-1 text-xs text-muted">المدفوعات المسجلة خلال آخر 6 أشهر</p>
            </div>
            <Link
              href="/dashboard/reports"
              className="flex items-center gap-1 text-xs font-semibold text-emerald hover:underline"
            >
              التقرير الكامل
              <ArrowLeft size={13} />
            </Link>
          </div>
          <RevenueBars values={monthly.values} labels={monthly.labels} currency={company.currency} />
          <div className="mt-5 grid gap-4 border-t border-line pt-4 sm:grid-cols-2">
            <div>
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <span className="text-muted">معدل التحصيل من الفواتير الصادرة</span>
                <span className="font-bold text-ink">{collectionRate}%</span>
              </div>
              <ProgressBar value={collectionRate} />
            </div>
            <div className="flex items-center justify-between text-xs sm:justify-end sm:gap-3">
              <span className="text-muted">متوسط التحصيل الشهري</span>
              <span className="font-bold text-ink">
                {formatMoney(monthly.values.reduce((a, b) => a + b, 0) / 6, company.currency)}
              </span>
            </div>
          </div>
        </section>

        <section className="panel p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-ink">قائمة الأولويات والمهام</h3>
              <p className="mt-1 text-xs text-muted">مرتبة حسب الخطورة وتاريخ الاستحقاق</p>
            </div>
            <Badge tone={urgentTasks.length ? "amber" : "green"}>{urgentTasks.length} مفتوحة</Badge>
          </div>
          {urgentTasks.length ? (
            <div className="divide-y divide-line">
              {urgentTasks.slice(0, 4).map((task) => {
                const isOverdue = new Date(task.dueAt).getTime() < now;
                return (
                  <Link href="/dashboard/tasks" key={task.id} className="group flex gap-3 py-3.5 first:pt-1">
                    <span
                      className={`mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-xl border ${
                        task.priority === "urgent" || isOverdue
                          ? "border-[var(--danger-border)] bg-[var(--danger-bg)] text-[var(--danger)]"
                          : "border-[var(--warning-border)] bg-[var(--warning-bg)] text-[var(--warning)]"
                      }`}
                    >
                      {isOverdue ? <CircleAlert size={14} /> : <TriangleAlert size={14} />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-semibold text-ink group-hover:text-emerald">
                        {task.title}
                      </span>
                      <span className="mt-1 block text-[11px] text-muted">
                        {task.assignedTo} · {formatDate(task.dueAt, "ar-SA", true)}
                        {isOverdue && " · متأخرة"}
                      </span>
                    </span>
                    <ArrowLeft
                      size={14}
                      className="mt-2 shrink-0 text-muted transition group-hover:-translate-x-1 group-hover:text-emerald"
                    />
                  </Link>
                );
              })}
            </div>
          ) : (
            <EmptyState
              icon={<CheckCircle2 />}
              title="كل شيء تحت السيطرة"
              description="لا توجد مهام مفتوحة. أضف مهمة أو استمتع بصفاء قائمتك."
              action={
                <Button size="sm" variant="secondary" onClick={() => openForm("tasks")}>
                  <Plus size={14} />
                  مهمة
                </Button>
              }
            />
          )}
        </section>
      </div>

      {/* Secondary Grid: Appointments + Latest Orders */}
      <div className="mb-5 grid gap-5 xl:grid-cols-[1fr_1.4fr]">
        <section className="panel p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
              <CalendarDays size={17} className="text-emerald" />
              المواعيد القادمة
            </h3>
            <Link href="/dashboard/calendar" className="text-xs font-semibold text-emerald hover:underline">
              الجدول
            </Link>
          </div>
          {upcoming.length ? (
            <div className="space-y-3">
              {upcoming.map((appointment) => (
                <div
                  key={appointment.id}
                  className="flex items-center gap-3 rounded-xl border border-line bg-[var(--surface-hover)]/40 p-3 transition hover:border-[var(--line-strong)]"
                >
                  <div className="flex w-12 shrink-0 flex-col items-center rounded-xl bg-[var(--success-bg)] py-2 text-emerald">
                    <span className="text-lg font-bold leading-5">{new Date(appointment.startsAt).getDate()}</span>
                    <span className="text-[10px] font-medium opacity-80">
                      {new Intl.DateTimeFormat("ar", { month: "short" }).format(new Date(appointment.startsAt))}
                    </span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-semibold text-ink">{appointment.title}</p>
                    <p className="mt-1 truncate text-[11px] text-muted">
                      {new Intl.DateTimeFormat("ar-SA", { hour: "numeric", minute: "2-digit" }).format(
                        new Date(appointment.startsAt),
                      )}{" "}
                      · {appointment.staffName}
                    </p>
                  </div>
                  <Avatar name={clientName(appointment.clientId)} className="size-8 text-[10px]" />
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              icon={<CalendarDays />}
              title="جدولك متاح"
              description="لا توجد مواعيد قادمة. أنشئ موعداً واربطه بعميل ومسؤول."
              action={
                <Button size="sm" onClick={() => openForm("appointments")}>
                  إضافة موعد
                </Button>
              }
            />
          )}
        </section>

        <section className="panel overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 sm:px-6">
            <div>
              <h3 className="text-sm font-bold text-ink">أحدث الطلبات</h3>
              <p className="mt-1 text-xs text-muted">لقطة مباشرة من مسار المبيعات والتنفيذ</p>
            </div>
            <Button size="sm" variant="ghost" onClick={() => openForm("orders")}>
              <Plus size={14} />
              طلب
            </Button>
          </div>
          {orders.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px] text-right text-xs">
                <thead className="bg-[var(--surface-subtle)] text-muted">
                  <tr>
                    <th className="px-6 py-2.5 font-semibold">الطلب</th>
                    <th className="px-3 py-2.5 font-semibold">العميل</th>
                    <th className="px-3 py-2.5 font-semibold">الحالة</th>
                    <th className="px-6 py-2.5 text-left font-semibold">القيمة</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {orders.slice(0, 5).map((order) => (
                    <tr key={order.id} className="transition hover:bg-[var(--surface-hover)]">
                      <td className="px-6 py-3.5">
                        <Link href="/dashboard/orders" className="font-semibold text-ink hover:text-emerald">
                          {order.title}
                        </Link>
                        <span className="mt-1 block text-[10px] text-muted">{order.orderNumber}</span>
                      </td>
                      <td className="px-3 py-3.5 text-muted">{clientName(order.clientId)}</td>
                      <td className="px-3 py-3.5">
                        <StatusBadge status={order.status} />
                      </td>
                      <td className="px-6 py-3.5 text-left font-bold text-ink ltr">
                        {formatMoney(order.amount, company.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState
              icon={<ShoppingBag />}
              title="لا توجد طلبات بعد"
              description="أنشئ أول طلب واربطه بالعميل وبنود الخدمة."
              action={<Button onClick={() => openForm("orders")}>إنشاء طلب</Button>}
            />
          )}
        </section>
      </div>

      {/* At-risk Clients & Workspace Pulse */}
      <div className="grid gap-5 xl:grid-cols-[1.5fr_1fr]">
        <section className="panel p-5 sm:p-6">
          <div className="mb-5 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-ink">نبض مساحة العمل</h3>
              <p className="mt-1 text-xs text-muted">ما فعله الفريق ومُدير الذكي مؤخراً</p>
            </div>
            <Activity size={18} className="text-emerald" />
          </div>
          {activities.length ? (
            <div className="grid gap-x-8 gap-y-5 md:grid-cols-2">
              {activities.slice(0, 6).map((activity) => (
                <div key={activity.id} className="flex gap-3">
                  <div
                    className={`mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-xl ${
                      activity.isAi
                        ? "bg-lime text-[#103C35]"
                        : "bg-[var(--surface-subtle)] text-muted"
                    }`}
                  >
                    {activity.isAi ? <Sparkles size={14} /> : <ChannelIcon channel={activity.type} size={14} />}
                  </div>
                  <div className="min-w-0">
                    <p className="text-[13px] font-semibold text-ink">{activity.title}</p>
                    <p className="mt-1 line-clamp-2 text-[11px] leading-5 text-muted">{activity.description}</p>
                    <p className="mt-1 text-[10px] text-[var(--muted-soft)]">
                      {activity.actor} · {relativeTime(activity.createdAt)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="py-6 text-center text-sm text-muted">سيظهر هنا نشاط فريقك وأوامر المساعد.</p>
          )}
        </section>

        <section className="panel p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-ink">عملاء يحتاجون متابعة</h3>
              <p className="mt-1 text-xs text-muted">بناءً على مؤشر صحة العميل 360°</p>
            </div>
            <Link href="/dashboard/clients" className="text-xs font-semibold text-emerald hover:underline">
              الكل
            </Link>
          </div>
          {atRiskClients.length ? (
            <div className="space-y-2.5">
              {atRiskClients.slice(0, 4).map(({ client, health }) => (
                <Link
                  key={client.id}
                  href={`/dashboard/clients/${client.id}`}
                  className="group flex items-center gap-3 rounded-xl border border-line p-3 transition hover:border-[var(--line-strong)] hover:bg-[var(--surface-hover)]"
                >
                  <Avatar name={client.companyName} className="size-9 text-xs" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-semibold text-ink group-hover:text-emerald">
                      {client.companyName}
                    </p>
                    <p className="mt-0.5 truncate text-[11px] text-muted">{health.nextAction.title}</p>
                  </div>
                  <Badge tone={health.tone}>{health.score}%</Badge>
                </Link>
              ))}
            </div>
          ) : (
            <EmptyState
              icon={<UsersRound />}
              title="علاقات العملاء ممتازة"
              description="جميع العملاء في نطاق صحي ومُتابَع."
            />
          )}
        </section>
      </div>
    </div>
  );
}

function buildMonthly(rows: ReturnType<typeof useWorkspace>["data"]["invoices"], nowMs: number) {
  const values: number[] = [];
  const labels: string[] = [];
  const now = new Date(nowMs);
  for (let offset = 5; offset >= 0; offset -= 1) {
    const date = new Date(now.getFullYear(), now.getMonth() - offset, 1);
    values.push(
      rows
        .filter((item) => {
          const issued = new Date(item.issueDate);
          return issued.getMonth() === date.getMonth() && issued.getFullYear() === date.getFullYear();
        })
        .reduce((sum, item) => sum + Number(item.paidAmount), 0),
    );
    labels.push(new Intl.DateTimeFormat("ar", { month: "short" }).format(date));
  }
  return { values, labels };
}
