"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  ArrowLeft,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock3,
  Copy,
  MessageSquareText,
  Plus,
  ReceiptText,
  Sparkles,
  Sun,
  UsersRound,
} from "lucide-react";
import { useWorkspace } from "./workspace-context";
import { Avatar, Badge, Button, EmptyState } from "@/components/ui";
import { SectionHeader } from "./shared";
import { formatDate, formatMoney } from "@/lib/utils";

export function MyDay() {
  const { data, save, openForm, setAssistantOpen, notify } = useWorkspace();
  const [now] = useState(() => Date.now());
  const [copiedPlan, setCopiedPlan] = useState(false);
  const todayStr = new Date(now).toDateString();

  const openTasks = useMemo(
    () =>
      data.tasks
        .filter((t) => t.status !== "done")
        .sort((a, b) => {
          const rank = (p: string) => (p === "urgent" ? 0 : p === "high" ? 1 : p === "normal" ? 2 : 3);
          return rank(a.priority) - rank(b.priority) || new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime();
        }),
    [data.tasks],
  );
  const completedToday = useMemo(
    () => data.tasks.filter((t) => t.status === "done" && new Date(t.updatedAt).toDateString() === todayStr).length,
    [data.tasks, todayStr],
  );
  const overdueTasks = useMemo(
    () => openTasks.filter((t) => new Date(t.dueAt).getTime() < now),
    [openTasks, now],
  );
  const todayAppointments = useMemo(
    () =>
      data.appointments
        .filter((a) => a.status === "scheduled" && new Date(a.startsAt).toDateString() === todayStr)
        .sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime()),
    [data.appointments, todayStr],
  );
  const unreadConvs = useMemo(
    () => data.conversations.filter((c) => c.unreadCount > 0),
    [data.conversations],
  );
  const dueInvoices = useMemo(
    () =>
      data.invoices.filter(
        (i) =>
          i.kind === "invoice" &&
          !["paid", "draft", "cancelled"].includes(i.status) &&
          (i.status === "overdue" || new Date(i.dueDate).getTime() <= now + 3 * 86400000),
      ),
    [data.invoices, now],
  );
  const silentClients = useMemo(
    () =>
      data.clients
        .filter((c) => (now - new Date(c.lastContactAt).getTime()) / 86400000 >= 14)
        .slice(0, 5),
    [data.clients, now],
  );

  const totalFocus = openTasks.length + completedToday;
  const progressPct = totalFocus > 0 ? Math.round((completedToday / totalFocus) * 100) : 100;
  const momentumText =
    progressPct >= 80
      ? "إنجاز رائع! بقي القليل لإنهاء يومك بهدوء."
      : overdueTasks.length > 0
        ? `ابدأ بـ ${overdueTasks.length} مهام متأخرة لتفريغ ذهنك سريعاً.`
        : unreadConvs.length > 0
          ? `ردّ على ${unreadConvs.length} محادثات عملاء لرفع سرعة الإغلاق.`
          : "يومك مرتّب ومتوازن — ركّز على أعلى 3 أولويات.";

  async function copyDailyPlan() {
    const lines = [
      `خطة اليوم — ${data.company.name} (${formatDate(new Date(now))})`,
      `• المهام المتأخرة: ${overdueTasks.length}`,
      `• مواعيد اليوم: ${todayAppointments.length}`,
      `• محادثات بانتظار الرد: ${unreadConvs.length}`,
      `• فواتير قريبة/متأخرة: ${dueInvoices.length}`,
      ...(openTasks.slice(0, 5).map((t, idx) => `${idx + 1}. ${t.title}`)),
    ];
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setCopiedPlan(true);
      notify("تم نسخ ملخص خطة اليوم — جاهز للمشاركة عبر واتساب");
      window.setTimeout(() => setCopiedPlan(false), 1800);
    } catch {
      notify("تعذر النسخ تلقائياً", "error");
    }
  }

  return (
    <div>
      <SectionHeader
        eyebrow="مساحتك الشخصية اليوم"
        title={`يومي — ${data.user.name.split(" ")[0]}`}
        description="كل ما يحتاج قرارك أو إنجازك اليوم في شاشة واحدة مرتّبة حسب الأهمية والأثر."
        action={
          <>
            <Button variant="secondary" onClick={copyDailyPlan}>
              {copiedPlan ? <Check size={15} /> : <Copy size={15} />}
              {copiedPlan ? "نُسخت الخطة" : "نسخ خطة اليوم"}
            </Button>
            <Button variant="secondary" onClick={() => openForm("tasks")}>
              <Plus size={15} />
              مهمة سريعة
            </Button>
            <Button variant="lime" onClick={() => setAssistantOpen(true)}>
              <Sparkles size={15} />
              رتّب يومي بالذكاء
            </Button>
          </>
        }
      />

      {/* Calm Daily Momentum Bar */}
      <div className="panel mb-5 flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div className="min-w-0">
          <p className="text-xs font-bold text-ink">{momentumText}</p>
          <p className="mt-1 text-[11px] text-muted">
            تقدّم الإنجاز اليوم: <b className="text-emerald">{progressPct}%</b> ({completedToday} من {totalFocus || 0})
          </p>
        </div>
        <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)] sm:w-56">
          <div
            className="h-full rounded-full bg-emerald transition-all duration-500"
            style={{ width: `${Math.min(100, Math.max(progressPct, completedToday > 0 ? 8 : 0))}%` }}
          />
        </div>
      </div>

      {/* Quick Daily Summary Strip */}
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="panel flex items-center gap-3 p-4">
          <span className="flex size-10 items-center justify-center rounded-xl bg-[var(--danger-bg)] text-[var(--danger)]">
            <Clock3 size={18} />
          </span>
          <div>
            <p className="text-[11px] text-muted">مهام متأخرة</p>
            <p className="text-xl font-bold text-ink">{overdueTasks.length}</p>
          </div>
        </div>
        <div className="panel flex items-center gap-3 p-4">
          <span className="flex size-10 items-center justify-center rounded-xl bg-[var(--success-bg)] text-emerald">
            <CalendarDays size={18} />
          </span>
          <div>
            <p className="text-[11px] text-muted">مواعيد اليوم</p>
            <p className="text-xl font-bold text-ink">{todayAppointments.length}</p>
          </div>
        </div>
        <div className="panel flex items-center gap-3 p-4">
          <span className="flex size-10 items-center justify-center rounded-xl bg-[var(--warning-bg)] text-[var(--warning)]">
            <MessageSquareText size={18} />
          </span>
          <div>
            <p className="text-[11px] text-muted">محادثات بانتظارك</p>
            <p className="text-xl font-bold text-ink">{unreadConvs.length}</p>
          </div>
        </div>
        <div className="panel flex items-center gap-3 p-4">
          <span className="flex size-10 items-center justify-center rounded-xl bg-lime text-[#103C35]">
            <CheckCircle2 size={18} />
          </span>
          <div>
            <p className="text-[11px] text-muted">أنجزته اليوم</p>
            <p className="text-xl font-bold text-ink">{completedToday}</p>
          </div>
        </div>
      </div>

      <div className="grid gap-5 xl:grid-cols-[1.35fr_1fr]">
        {/* Prioritized Tasks */}
        <section className="panel p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
              <Sun size={17} className="text-emerald" />
              أولويات الإنجاز
            </h3>
            <Link href="/dashboard/tasks" className="text-xs font-semibold text-emerald hover:underline">
              كل المهام
            </Link>
          </div>
          {openTasks.length ? (
            <div className="divide-y divide-line">
              {openTasks.slice(0, 8).map((task) => {
                const isLate = new Date(task.dueAt).getTime() < now;
                return (
                  <div key={task.id} className="flex items-center gap-3 py-3">
                    <button
                      onClick={() => save("tasks", { status: "done" }, task.id).catch(() => undefined)}
                      className="flex size-6 shrink-0 items-center justify-center rounded-full border border-line text-transparent transition hover:border-emerald hover:bg-[var(--success-bg)] hover:text-emerald"
                      aria-label="تعليم كمنجزة"
                    >
                      <CheckCircle2 size={14} />
                    </button>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-semibold text-ink">{task.title}</p>
                      <p className="mt-0.5 text-[11px] text-muted">
                        {task.assignedTo} · {formatDate(task.dueAt, "ar-SA", true)}
                      </p>
                    </div>
                    <Badge tone={task.priority === "urgent" || isLate ? "red" : task.priority === "high" ? "amber" : "gray"}>
                      {isLate ? "متأخرة" : task.priority === "urgent" ? "عاجلة" : task.priority === "high" ? "عالية" : "عادية"}
                    </Badge>
                  </div>
                );
              })}
            </div>
          ) : (
            <EmptyState
              icon={<CheckCircle2 />}
              title="قائمة يومك نظيفة تماماً"
              description="لا توجد مهام مفتوحة حالياً."
            />
          )}
        </section>

        <div className="space-y-5">
          {/* Due Invoices */}
          <section className="panel p-5">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
                <ReceiptText size={16} className="text-emerald" />
                فواتير مستحقة قريباً / متأخرة
              </h3>
              <Link href="/dashboard/billing" className="text-xs font-semibold text-emerald hover:underline">
                الفوترة
              </Link>
            </div>
            {dueInvoices.length ? (
              <div className="space-y-2">
                {dueInvoices.slice(0, 4).map((inv) => {
                  const balance = Math.max(0, Number(inv.total) - Number(inv.paidAmount));
                  return (
                    <Link
                      key={inv.id}
                      href="/dashboard/billing"
                      className="flex items-center justify-between gap-2 rounded-xl border border-line p-3 text-xs transition hover:border-[var(--line-strong)]"
                    >
                      <span className="font-semibold text-ink">{inv.documentNumber}</span>
                      <span className="font-bold text-[var(--danger)] ltr">
                        {formatMoney(balance, data.company.currency)}
                      </span>
                    </Link>
                  );
                })}
              </div>
            ) : (
              <p className="py-3 text-xs text-muted">لا توجد فواتير مستحقة خلال 3 أيام.</p>
            )}
          </section>

          {/* Unread Inbox */}
          <section className="panel p-5">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
                <MessageSquareText size={16} className="text-emerald" />
                رسائل تنتظر ردك
              </h3>
              <Link href="/dashboard/inbox" className="text-xs font-semibold text-emerald hover:underline">
                صندوق الوارد
              </Link>
            </div>
            {unreadConvs.length ? (
              <div className="space-y-2">
                {unreadConvs.slice(0, 4).map((c) => (
                  <Link
                    key={c.id}
                    href={c.clientId ? `/dashboard/inbox?client=${c.clientId}` : "/dashboard/inbox"}
                    className="flex items-center justify-between gap-2 rounded-xl border border-line p-3 text-xs transition hover:border-[var(--line-strong)]"
                  >
                    <span className="truncate font-semibold text-ink">{c.subject}</span>
                    <Badge tone="red">{c.unreadCount}</Badge>
                  </Link>
                ))}
              </div>
            ) : (
              <p className="py-3 text-xs text-muted">كل الرسائل مقروءة ومجاب عنها.</p>
            )}
          </section>

          {/* Clients to follow up */}
          <section className="panel p-5">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
                <UsersRound size={16} className="text-emerald" />
                عملاء يحتاجون متابعة اليوم
              </h3>
              <Link href="/dashboard/clients" className="text-xs font-semibold text-emerald hover:underline">
                العملاء
              </Link>
            </div>
            {silentClients.length ? (
              <div className="space-y-2">
                {silentClients.map((c) => (
                  <Link
                    key={c.id}
                    href={`/dashboard/clients/${c.id}`}
                    className="flex items-center gap-2.5 rounded-xl border border-line p-2.5 transition hover:border-[var(--line-strong)]"
                  >
                    <Avatar name={c.companyName} className="size-8 text-[10px]" />
                    <span className="flex-1 truncate text-xs font-semibold text-ink">{c.companyName}</span>
                    <ArrowLeft size={13} className="text-muted" />
                  </Link>
                ))}
              </div>
            ) : (
              <p className="py-3 text-xs text-muted">جميع العملاء ضمن متابعة حديثة.</p>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
