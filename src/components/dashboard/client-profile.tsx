"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Bot,
  CalendarDays,
  Camera,
  Check,
  CheckCheck,
  CheckCircle2,
  Clock3,
  Download,
  ExternalLink,
  ListChecks,
  Mail,
  MessageCircle,
  MessageSquarePlus,
  Pencil,
  Phone,
  Plus,
  ReceiptText,
  Save,
  Send,
  ShoppingBag,
  Sparkles,
  Star,
  Tag,
  X,
} from "lucide-react";
import { useWorkspace, type AnyRecord } from "./workspace-context";
import { Avatar, Badge, Button, EmptyState, StatusBadge } from "@/components/ui";
import { ChannelIcon } from "./shared";
import {
  formatDate,
  formatMoney,
  gmailComposeUrl,
  instagramDmUrl,
  isInternationalPhone,
  mailtoUrl,
  relativeTime,
  whatsappWebUrl,
} from "@/lib/utils";
import { computeClientHealth } from "@/lib/client-intelligence";
import { downloadCsv } from "@/lib/export";

type Tab = "timeline" | "conversations" | "orders" | "invoices" | "appointments" | "tasks" | "notes";

type TimelineEntry = {
  id: string;
  at: Date;
  kind: "message" | "order" | "invoice" | "appointment" | "task";
  title: string;
  subtitle: string;
  meta: string;
  tone: string;
};

export function ClientProfile({ clientId }: { clientId: string }) {
  const { data, setData, openForm, save, notify } = useWorkspace();
  const [tab, setTab] = useState<Tab>("timeline");
  const [now] = useState(() => Date.now());
  const [noteDraft, setNoteDraft] = useState<string | null>(null);
  const [savingNote, setSavingNote] = useState(false);
  const [newTag, setNewTag] = useState("");
  const [quickMsg, setQuickMsg] = useState("");
  const [quickSending, setQuickSending] = useState(false);
  const [aiBrief, setAiBrief] = useState("");
  const [aiLoading, setAiLoading] = useState(false);

  const client = data.clients.find((c) => c.id === clientId);
  const orders = useMemo(
    () => (client ? data.orders.filter((o) => o.clientId === client.id) : []),
    [data.orders, client],
  );
  const invoices = useMemo(
    () => (client ? data.invoices.filter((i) => i.clientId === client.id) : []),
    [data.invoices, client],
  );
  const conversations = useMemo(
    () => (client ? data.conversations.filter((c) => c.clientId === client.id) : []),
    [data.conversations, client],
  );
  const appointments = useMemo(
    () => (client ? data.appointments.filter((a) => a.clientId === client.id) : []),
    [data.appointments, client],
  );
  const convIds = useMemo(() => new Set(conversations.map((c) => c.id)), [conversations]);
  const orderIds = useMemo(() => new Set(orders.map((o) => o.id)), [orders]);
  const invIds = useMemo(() => new Set(invoices.map((i) => i.id)), [invoices]);
  const clientMessages = useMemo(
    () => data.messages.filter((m) => convIds.has(m.conversationId)),
    [data.messages, convIds],
  );
  const clientTasks = useMemo(
    () =>
      client
        ? data.tasks.filter(
            (t) =>
              (t.relatedType === "client" && t.relatedId === client.id) ||
              (t.relatedType === "order" && t.relatedId && orderIds.has(t.relatedId)) ||
              (t.relatedType === "invoice" && t.relatedId && invIds.has(t.relatedId)) ||
              (t.relatedType === "conversation" && t.relatedId && convIds.has(t.relatedId)),
          )
        : [],
    [data.tasks, client, orderIds, invIds, convIds],
  );

  const timeline = useMemo<TimelineEntry[]>(() => {
    const entries: TimelineEntry[] = [
      ...clientMessages.slice(-25).map((m) => ({
        id: `m-${m.id}`,
        at: new Date(m.createdAt),
        kind: "message" as const,
        title: m.direction === "outbound" ? `رد إلى العميل (${m.senderName})` : `رسالة واردة من ${m.senderName}`,
        subtitle: m.body,
        meta:
          m.direction === "outbound"
            ? m.deliveryStatus === "delivered"
              ? "تم التسليم"
              : m.deliveryStatus === "failed"
                ? "فشل الإرسال"
                : "محفوظ"
            : "واردة",
        tone: m.direction === "outbound" ? "bg-forest text-white" : "bg-[#e8f5ed] text-emerald",
      })),
      ...orders.map((o) => ({
        id: `o-${o.id}`,
        at: new Date(o.createdAt),
        kind: "order" as const,
        title: `طلب ${o.orderNumber}: ${o.title}`,
        subtitle: `${formatMoney(o.amount, data.company.currency)} · المسؤول: ${o.assignedTo}`,
        meta: o.status,
        tone: "bg-[#f2eef8] text-[#6d5c94]",
      })),
      ...invoices.map((i) => ({
        id: `i-${i.id}`,
        at: new Date(i.issueDate),
        kind: "invoice" as const,
        title: `${i.kind === "quote" ? "عرض سعر" : "فاتورة"} ${i.documentNumber}`,
        subtitle: `الإجمالي ${formatMoney(i.total, data.company.currency)} · المدفوع ${formatMoney(i.paidAmount, data.company.currency)}`,
        meta: i.status,
        tone: i.status === "overdue" ? "bg-[#fff0ec] text-[#b64837]" : "bg-[#edf3fb] text-[#2b5485]",
      })),
      ...appointments.map((a) => ({
        id: `a-${a.id}`,
        at: new Date(a.startsAt),
        kind: "appointment" as const,
        title: `موعد: ${a.title}`,
        subtitle: `${a.staffName} · ${a.location}`,
        meta: a.status,
        tone: "bg-[#fff6e3] text-[#9b6c16]",
      })),
      ...clientTasks.map((t) => ({
        id: `t-${t.id}`,
        at: new Date(t.dueAt),
        kind: "task" as const,
        title: `مهمة: ${t.title}`,
        subtitle: `${t.assignedTo} · ${t.description}`,
        meta: t.status === "done" ? "منجزة" : "مفتوحة",
        tone: t.status === "done" ? "bg-[var(--success-bg)] text-emerald" : "bg-[#fff2ee] text-[#a54635]",
      })),
    ];
    return entries.sort((a, b) => b.at.getTime() - a.at.getTime());
  }, [clientMessages, orders, invoices, appointments, clientTasks, data.company.currency]);

  if (!client) {
    return (
      <div className="panel">
        <EmptyState
          title="العميل غير موجود"
          description="ربما تم حذف ملف هذا العميل."
          action={
            <Link href="/dashboard/clients">
              <Button variant="secondary">
                <ArrowRight size={15} />
                العودة إلى العملاء
              </Button>
            </Link>
          }
        />
      </div>
    );
  }

  const health = computeClientHealth({
    client,
    orders,
    invoices,
    conversations,
    appointments,
    tasks: clientTasks,
    now,
  });
  const tags = Array.isArray(client.tags) ? client.tags : [];
  const phoneOk = Boolean(client.phone && isInternationalPhone(client.phone));
  const waUrl = whatsappWebUrl(client.phone);
  const igDmUrl = instagramDmUrl(client.instagramHandle);
  const mailUrl = mailtoUrl(client.email, `متابعة من ${data.company.name}`);
  const gmailUrl = gmailComposeUrl(client.email, `متابعة من ${data.company.name}`);
  const activeConv =
    conversations
      .filter((c) => c.channel === "whatsapp")
      .sort((a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime())[0] ||
    [...conversations].sort(
      (a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime(),
    )[0];

  const effectiveNote = noteDraft !== null ? noteDraft : client.notes || "";

  async function toggleVip() {
    const nextSegment = client!.segment === "vip" ? "standard" : "vip";
    await save("clients", { segment: nextSegment }, client!.id).catch(() => undefined);
  }

  async function changeStatus(status: string) {
    await save("clients", { status }, client!.id).catch(() => undefined);
  }

  async function addTag() {
    const t = newTag.trim().replace(/^#/, "");
    if (!t || tags.includes(t)) return;
    setNewTag("");
    await save("clients", { tags: [...tags, t] }, client!.id).catch(() => undefined);
  }

  async function removeTag(tag: string) {
    await save("clients", { tags: tags.filter((x) => x !== tag) }, client!.id).catch(() => undefined);
  }

  async function saveInlineNote() {
    setSavingNote(true);
    try {
      await save("clients", { notes: effectiveNote }, client!.id);
      setNoteDraft(null);
    } finally {
      setSavingNote(false);
    }
  }

  async function sendQuickMessage() {
    if (!quickMsg.trim() || !activeConv) return;
    setQuickSending(true);
    try {
      const res = await fetch(`/api/conversations/${activeConv.id}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: quickMsg.trim() }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "تعذر إرسال الرسالة");
      setData((curr) => ({
        ...curr,
        messages: [...curr.messages, json.record],
        conversations: curr.conversations.map((c) =>
          c.id === activeConv.id ? { ...c, lastMessageAt: json.record.createdAt, status: "pending" } : c,
        ),
        clients: curr.clients.map((c) =>
          c.id === client!.id ? { ...c, lastContactAt: json.record.createdAt } : c,
        ),
      }));
      setQuickMsg("");
      notify(
        json.delivery === "delivered"
          ? "تم إرسال الرسالة بنجاح ✅"
          : json.delivery === "failed"
            ? `فشل الإرسال: ${json.deliveryError || "تحقق من إعدادات القناة"}`
            : "تم حفظ الرسالة في السجل",
        json.delivery === "failed" ? "error" : "success",
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : "تعذر الإرسال", "error");
    } finally {
      setQuickSending(false);
    }
  }

  async function generateAiBrief() {
    setAiLoading(true);
    try {
      const res = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          command: `أعطني ملخصاً تنفيذياً سريعاً ونصيحة متابعة للعميل ${client!.companyName}`,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "تعذر توليد الملخص");
      setAiBrief(json.response);
    } catch (err) {
      notify(err instanceof Error ? err.message : "تعذر توليد الملخص", "error");
    } finally {
      setAiLoading(false);
    }
  }

  function exportStatement() {
    downloadCsv(`statement-${client!.companyName}.csv`, [
      ["النوع", "الرقم / العنوان", "التاريخ", "الحالة", "الإجمالي", "المدفوع", "المتبقي"],
      ...invoices.map((i) => [
        i.kind === "quote" ? "عرض سعر" : "فاتورة",
        i.documentNumber,
        formatDate(i.issueDate),
        i.status,
        i.total,
        i.paidAmount,
        i.kind === "invoice" ? Math.max(0, Number(i.total) - Number(i.paidAmount)) : 0,
      ]),
      ...orders.map((o) => ["طلب", `${o.orderNumber} ${o.title}`, formatDate(o.createdAt), o.status, o.amount, "", ""]),
    ]);
    notify("تم تنزيل كشف حساب العميل (CSV)");
  }

  function triggerNextAction() {
    if (health.nextAction.actionKind === "invoice") setTab("invoices");
    else if (health.nextAction.actionKind === "edit") openForm("clients", client as unknown as AnyRecord);
    else if (health.nextAction.actionKind === "order") openForm("orders", undefined, { clientId: client!.id });
    else if (health.nextAction.actionKind === "appointment") openForm("appointments", undefined, { clientId: client!.id });
    else setTab("conversations");
  }

  const ringColor =
    health.tone === "green"
      ? "border-emerald text-emerald bg-[#edf8f2]"
      : health.tone === "amber"
        ? "border-[#d19a2e] text-[#9b6c16] bg-[#fff9ec]"
        : "border-[#c75643] text-[#a54132] bg-[#fff2ef]";

  return (
    <div>
      {/* Top Action Breadcrumb */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <Link
          href="/dashboard/clients"
          className="inline-flex items-center gap-2 text-xs font-semibold text-[#6b776f] hover:text-ink"
        >
          <ArrowRight size={15} />
          العودة إلى مركز العملاء
        </Link>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" loading={aiLoading} onClick={generateAiBrief}>
            <Bot size={14} />
            ملخص ذكي (AI)
          </Button>
          <Button size="sm" variant="secondary" onClick={exportStatement}>
            <Download size={14} />
            كشف حساب
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => openForm("clients", client as unknown as AnyRecord)}
          >
            <Pencil size={14} />
            تعديل
          </Button>
        </div>
      </div>

      {/* Hero Command Header */}
      <section className="panel mb-5 p-5 sm:p-6">
        <div className="flex flex-col gap-5 xl:flex-row xl:items-start xl:justify-between">
          <div className="flex items-start gap-4">
            <Avatar name={client.companyName} className="size-16 shrink-0 text-lg" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-bold text-ink">{client.companyName}</h1>
                <select
                  value={client.status}
                  onChange={(e) => changeStatus(e.target.value)}
                  className="rounded-full border border-line bg-[#f5f8f4] px-2.5 py-1 text-[11px] font-bold text-ink outline-none"
                  aria-label="تغيير حالة العميل"
                >
                  <option value="lead">عميل محتمل</option>
                  <option value="active">نشط</option>
                  <option value="at_risk">يحتاج متابعة</option>
                </select>
                <button
                  type="button"
                  onClick={toggleVip}
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-bold transition ${
                    client.segment === "vip"
                      ? "border-[#e6c16c] bg-[#fff5db] text-[#9a6b14]"
                      : "border-line bg-white text-muted hover:text-[#9a6b14]"
                  }`}
                >
                  <Star size={11} className={client.segment === "vip" ? "fill-current" : ""} />
                  {client.segment === "vip" ? "عميل VIP" : "ترقية لـ VIP"}
                </button>
              </div>
              <p className="mt-1 text-sm text-[#6b776f]">
                {client.name} · آخر تواصل {relativeTime(client.lastContactAt)}
              </p>

              {/* Inline Smart Tags */}
              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                <Tag size={12} className="text-muted" />
                {tags.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center gap-1 rounded-full bg-[#edf2ec] px-2.5 py-0.5 text-[10.5px] font-medium text-[#4c5e52]"
                  >
                    #{tag}
                    <button
                      type="button"
                      onClick={() => removeTag(tag)}
                      className="text-[#8b968e] hover:text-[#b64837]"
                      aria-label={`حذف الوسم ${tag}`}
                    >
                      <X size={10} />
                    </button>
                  </span>
                ))}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    addTag();
                  }}
                  className="inline-flex items-center"
                >
                  <input
                    className="w-24 rounded-full border border-dashed border-[#c7d3c6] bg-white px-2.5 py-0.5 text-[10.5px] outline-none focus:w-32 focus:border-emerald"
                    placeholder="+ وسم جديد"
                    value={newTag}
                    onChange={(e) => setNewTag(e.target.value)}
                  />
                </form>
              </div>
            </div>
          </div>

          {/* Client Health Gauge + Quick Actions */}
          <div className="flex flex-wrap items-center gap-4">
            <div className={`flex items-center gap-3 rounded-2xl border-2 px-4 py-2.5 ${ringColor}`}>
              <div>
                <p className="text-2xl font-black leading-none">{health.score}</p>
                <p className="mt-0.5 text-[9px] font-bold opacity-75">من 100</p>
              </div>
              <div>
                <p className="flex items-center gap-1 text-[11px] font-bold">
                  <Activity size={12} />
                  صحة العلاقة
                </p>
                <p className="text-xs font-semibold">{health.label}</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link href={`/dashboard/inbox?client=${client.id}`}>
                <Button variant="secondary" size="sm">
                  <MessageCircle size={15} />
                  صندوق الوارد
                </Button>
              </Link>
              <Button size="sm" variant="secondary" onClick={() => openForm("appointments", undefined, { clientId: client.id })}>
                <CalendarDays size={15} />
                موعد
              </Button>
              <Button size="sm" variant="secondary" onClick={() => openForm("invoices", undefined, { clientId: client.id })}>
                <ReceiptText size={15} />
                فاتورة
              </Button>
              <Button size="sm" onClick={() => openForm("orders", undefined, { clientId: client.id })}>
                <ShoppingBag size={15} />
                طلب
              </Button>
            </div>
          </div>
        </div>

        {/* AI Brief Output */}
        {aiBrief && (
          <div className="mt-4 flex items-start justify-between gap-3 rounded-2xl border border-[#d6e4cc] bg-[#f4f8ee] p-4 text-xs leading-6 text-[#3f5927]">
            <div className="flex gap-2.5">
              <Sparkles size={16} className="mt-0.5 shrink-0 text-emerald" />
              <p dir="auto">{aiBrief}</p>
            </div>
            <button onClick={() => setAiBrief("")} className="text-[#78886e] hover:text-ink" aria-label="إخفاء">
              <X size={14} />
            </button>
          </div>
        )}

        {/* Next Best Action Banner */}
        <div
          className={`mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-xs ${
            health.nextAction.tone === "urgent"
              ? "border-[#f2cfc6] bg-[#fff4f1] text-[#9b3d2d]"
              : health.nextAction.tone === "warn"
                ? "border-[#f2deb4] bg-[#fffaf0] text-[#8a6115]"
                : "border-[#cde5d5] bg-[#f1faf4] text-[#226a44]"
          }`}
        >
          <div>
            <p className="font-bold">⚡ الخطوة التالية المقترحة: {health.nextAction.title}</p>
            <p className="mt-0.5 text-[11px] opacity-85">{health.nextAction.detail}</p>
          </div>
          <Button size="sm" variant="secondary" onClick={triggerNextAction}>
            {health.nextAction.actionLabel}
          </Button>
        </div>

        {/* 4-Channel Readiness Matrix */}
        <div className="mt-4 grid gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
          <div className="flex items-center justify-between gap-2 rounded-xl border border-line bg-[var(--surface-subtle)] p-3 text-xs">
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 font-bold text-emerald">
                <MessageCircle size={13} />
                واتساب Cloud
              </p>
              <p className="mt-0.5 truncate font-mono text-[10.5px] text-[#6d7a71] ltr">
                {client.phone || "غير مضاف"}
              </p>
              {client.phone && !phoneOk && (
                <p className="mt-0.5 flex items-center gap-1 text-[9.5px] font-bold text-[#b64837]">
                  <AlertTriangle size={10} />
                  بدون رمز الدولة
                </p>
              )}
            </div>
            {waUrl && phoneOk ? (
              <a href={waUrl} target="_blank" rel="noreferrer" className="shrink-0 rounded-lg bg-[#e6f5ec] px-2.5 py-1 text-[10px] font-bold text-emerald hover:bg-[#d2ecdd]">
                فتح
              </a>
            ) : (
              <button onClick={() => openForm("clients", client as unknown as AnyRecord)} className="shrink-0 text-[10px] font-bold text-emerald underline">
                {client.phone ? "تصحيح" : "+ إضافة"}
              </button>
            )}
          </div>

          <div className="flex items-center justify-between gap-2 rounded-xl border border-line bg-[var(--surface-subtle)] p-3 text-xs">
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 font-bold text-[#9c3262]">
                <Camera size={13} />
                إنستغرام DM
              </p>
              <p className="mt-0.5 truncate text-[10.5px] text-[#6d7a71] ltr">
                {client.instagramHandle ? `@${client.instagramHandle}` : client.instagramId ? "مربوط مباشر ✓" : "غير مضاف"}
              </p>
            </div>
            {igDmUrl ? (
              <a href={igDmUrl} target="_blank" rel="noreferrer" className="shrink-0 rounded-lg bg-[#fdf0f5] px-2.5 py-1 text-[10px] font-bold text-[#9c3262] hover:bg-[#f8dbe7]">
                مراسلة
              </a>
            ) : (
              <button onClick={() => openForm("clients", client as unknown as AnyRecord)} className="shrink-0 text-[10px] font-bold text-[#9c3262] underline">
                + إضافة
              </button>
            )}
          </div>

          <div className="flex items-center justify-between gap-2 rounded-xl border border-line bg-[var(--surface-subtle)] p-3 text-xs">
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 font-bold text-[#0866ff]">
                <MessageCircle size={13} />
                ماسنجر
              </p>
              <p className="mt-0.5 truncate text-[10.5px] text-[#6d7a71]">
                {client.messengerPsid ? "مربوط للرد المباشر ✓" : "يرتبط عند أول رسالة"}
              </p>
            </div>
            {client.messengerPsid ? (
              <Link href={`/dashboard/inbox?client=${client.id}`} className="shrink-0 rounded-lg bg-[#eef4ff] px-2.5 py-1 text-[10px] font-bold text-[#0866ff]">
                محادثة
              </Link>
            ) : (
              <span className="shrink-0 text-[10px] text-[#9aa39c]">—</span>
            )}
          </div>

          <div className="flex items-center justify-between gap-2 rounded-xl border border-line bg-[var(--surface-subtle)] p-3 text-xs">
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 font-bold text-[#2b5485]">
                <Mail size={13} />
                البريد الإلكتروني
              </p>
              <p className="mt-0.5 truncate text-[10.5px] text-[#6d7a71] ltr">
                {client.email || "غير مضاف"}
              </p>
            </div>
            {gmailUrl || mailUrl ? (
              <a href={gmailUrl || mailUrl || "#"} target="_blank" rel="noreferrer" className="shrink-0 rounded-lg bg-[#edf3fb] px-2.5 py-1 text-[10px] font-bold text-[#2b5485] hover:bg-[#dce7f6]">
                إرسال
              </a>
            ) : (
              <button onClick={() => openForm("clients", client as unknown as AnyRecord)} className="shrink-0 text-[10px] font-bold text-[#2b5485] underline">
                + إضافة
              </button>
            )}
          </div>
        </div>

        {/* KPI Bar */}
        <div className="mt-5 grid grid-cols-2 gap-3 border-t border-line pt-5 lg:grid-cols-4">
          <div className="rounded-xl bg-[#f3f6f1] p-3.5">
            <p className="text-[11px] text-[#7a867d]">قيمة التعاملات</p>
            <p className="mt-1.5 text-lg font-bold">{formatMoney(client.lifetimeValue, data.company.currency)}</p>
          </div>
          <div className="rounded-xl bg-[#edf6f0] p-3.5">
            <p className="text-[11px] text-[#4e7a5f]">المدفوع فعلياً</p>
            <p className="mt-1.5 text-lg font-bold text-emerald">{formatMoney(health.paid, data.company.currency)}</p>
          </div>
          <div className={`rounded-xl p-3.5 ${health.outstanding > 0 ? "bg-[#fff2ee]" : "bg-[#f3f6f1]"}`}>
            <p className="text-[11px] text-[#7a867d]">الرصيد المستحق</p>
            <p className={`mt-1.5 text-lg font-bold ${health.outstanding > 0 ? "text-[#b65340]" : ""}`}>
              {formatMoney(health.outstanding, data.company.currency)}
            </p>
          </div>
          <div className="rounded-xl bg-[#f3f6f1] p-3.5">
            <p className="text-[11px] text-[#7a867d]">القنوات / الطلبات / الرسائل</p>
            <p className="mt-1.5 text-lg font-bold">
              {health.channelsReady}/4 · {orders.length} · {clientMessages.length}
            </p>
          </div>
        </div>
      </section>

      {/* Navigation Tabs */}
      <div className="no-scrollbar mb-4 flex gap-1 overflow-x-auto rounded-2xl border border-line bg-white p-1.5">
        {(
          [
            ["timeline", `الخط الزمني الشامل (${timeline.length})`],
            ["conversations", `الرسائل (${clientMessages.length})`],
            ["orders", `الطلبات (${orders.length})`],
            ["invoices", `الفواتير (${invoices.length})`],
            ["tasks", `المهام (${clientTasks.length})`],
            ["appointments", `المواعيد (${appointments.length})`],
            ["notes", "الملاحظات"],
          ] as Array<[Tab, string]>
        ).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`whitespace-nowrap rounded-xl px-4 py-2 text-xs font-semibold transition ${
              tab === key ? "bg-forest text-white" : "text-[#748178] hover:bg-[#f2f5f0]"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      <section className="panel p-5 sm:p-6">
        {tab === "timeline" && (
          timeline.length ? (
            <div className="space-y-3">
              {timeline.slice(0, 35).map((entry) => (
                <div key={entry.id} className="flex items-start gap-3 rounded-xl border border-line bg-[var(--surface-subtle)] p-3.5">
                  <span className={`flex size-8 shrink-0 items-center justify-center rounded-xl ${entry.tone}`}>
                    {entry.kind === "message" ? <MessageCircle size={14} /> : entry.kind === "order" ? <ShoppingBag size={14} /> : entry.kind === "invoice" ? <ReceiptText size={14} /> : entry.kind === "appointment" ? <CalendarDays size={14} /> : <ListChecks size={14} />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-bold text-ink">{entry.title}</p>
                      <span className="text-[10px] text-muted">{relativeTime(entry.at)}</span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-[11px] leading-5 text-[#616f66]" dir="auto">
                      {entry.subtitle}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              icon={<Clock3 />}
              title="الخط الزمني فارغ بعد"
              description="كل رسالة وطلب وفاتورة وموعد ومهمة مرتبطة بالعميل ستظهر هنا بالترتيب الزمني."
            />
          )
        )}

        {tab === "conversations" && (
          <div className="space-y-4">
            {clientMessages.length ? (
              <div className="max-h-[420px] space-y-3 overflow-y-auto rounded-2xl bg-[#f8faf7] p-4">
                {clientMessages.slice(-25).map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex ${msg.direction === "outbound" ? "justify-end" : "justify-start"}`}
                  >
                    <div
                      className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-xs leading-6 sm:max-w-[70%] ${
                        msg.direction === "outbound"
                          ? msg.deliveryStatus === "failed"
                            ? "border border-[#e6b7ad] bg-[#fff2ef] text-[#7c3224]"
                            : "bg-forest text-white"
                          : "border border-line bg-white text-ink"
                      }`}
                    >
                      <p dir="auto">{msg.body}</p>
                      <div className="mt-1 flex items-center gap-1.5 text-[9px] opacity-75">
                        <span>{msg.senderName}</span>
                        <span>·</span>
                        <span>{relativeTime(msg.createdAt)}</span>
                        {msg.direction === "outbound" && (
                          <>
                            <CheckCheck size={11} />
                            <span>
                              {msg.deliveryStatus === "delivered"
                                ? "تم التسليم"
                                : msg.deliveryStatus === "failed"
                                  ? "فشل"
                                  : "محفوظ"}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState
                icon={<MessageSquarePlus />}
                title="لا رسائل بعد مع هذا العميل"
                description="ابدأ محادثة جديدة وستظهر كل رسائله وطلباته هنا."
                action={
                  <Button onClick={() => openForm("conversations", undefined, { clientId: client.id })}>
                    <MessageSquarePlus size={15} />
                    بدء محادثة
                  </Button>
                }
              />
            )}

            {/* Quick Reply Composer inside Client 360° */}
            {activeConv && (
              <div className="flex flex-col gap-2 rounded-2xl border border-line bg-white p-3 sm:flex-row sm:items-end">
                <textarea
                  className="input min-h-14 flex-1 resize-none"
                  dir="auto"
                  placeholder={`رد سريع عبر ${activeConv.channel === "whatsapp" ? "واتساب" : activeConv.channel === "messenger" ? "ماسنجر" : activeConv.channel === "instagram" ? "إنستغرام" : activeConv.channel}...`}
                  value={quickMsg}
                  onChange={(e) => setQuickMsg(e.target.value)}
                  onKeyDown={(e) => {
                    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") sendQuickMessage();
                  }}
                />
                <div className="flex gap-2">
                  <Button size="sm" loading={quickSending} disabled={!quickMsg.trim()} onClick={sendQuickMessage}>
                    <Send size={13} />
                    إرسال فوري
                  </Button>
                  <Link href={`/dashboard/inbox?client=${client.id}`}>
                    <Button variant="secondary" size="sm">
                      <ExternalLink size={13} />
                    </Button>
                  </Link>
                </div>
              </div>
            )}
          </div>
        )}

        {tab === "orders" && (
          orders.length ? (
            <div className="divide-y divide-line">
              {orders.map((order) => (
                <div key={order.id} className="flex flex-wrap items-center justify-between gap-3 py-3.5">
                  <div className="flex items-center gap-3">
                    <span className="flex size-9 items-center justify-center rounded-xl bg-[var(--success-bg)] text-emerald">
                      <ChannelIcon channel={order.channel} size={15} />
                    </span>
                    <div>
                      <p className="text-xs font-bold">{order.title}</p>
                      <p className="mt-1 text-[10px] text-[#8c968e]">
                        {order.orderNumber} · {order.assignedTo}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <StatusBadge status={order.status} />
                    <span className="text-xs font-bold ltr">
                      {formatMoney(order.amount, data.company.currency)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              title="لا توجد طلبات لهذا العميل"
              description="أنشئ أول طلب واربطه بملفه."
              action={<Button onClick={() => openForm("orders", undefined, { clientId: client.id })}>إنشاء طلب</Button>}
            />
          )
        )}

        {tab === "invoices" && (
          invoices.length ? (
            <div className="divide-y divide-line">
              {invoices.map((inv) => (
                <div key={inv.id} className="flex flex-wrap items-center justify-between gap-3 py-3.5">
                  <div>
                    <p className="text-xs font-bold ltr">{inv.documentNumber}</p>
                    <p className="mt-1 text-[10px] text-[#8c968e]">
                      {inv.kind === "quote" ? "عرض سعر" : "فاتورة"} · استحقاق {formatDate(inv.dueDate)}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <StatusBadge status={inv.status} />
                    <span className="text-xs font-bold ltr">
                      {formatMoney(inv.total, data.company.currency)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              title="لا توجد فواتير أو عروض سعر"
              description="أصدر فاتورة أو عرض سعر مرتبط بهذا العميل."
              action={<Button onClick={() => openForm("invoices", undefined, { clientId: client.id })}>إنشاء فاتورة</Button>}
            />
          )
        )}

        {tab === "tasks" && (
          <div className="space-y-3">
            <div className="flex justify-end">
              <Button
                size="sm"
                variant="secondary"
                onClick={() => openForm("tasks", undefined, { relatedType: "client", relatedId: client.id })}
              >
                <Plus size={13} />
                مهمة لهذا العميل
              </Button>
            </div>
            {clientTasks.length ? (
              <div className="divide-y divide-line">
                {clientTasks.map((t) => (
                  <div key={t.id} className="flex items-center justify-between gap-3 py-3">
                    <div className="flex items-center gap-2.5">
                      <button
                        onClick={() => save("tasks", { status: t.status === "done" ? "open" : "done" }, t.id)}
                        className={`flex size-5 items-center justify-center rounded-md border ${
                          t.status === "done" ? "border-emerald bg-emerald text-white" : "border-[#c4cec5]"
                        }`}
                        aria-label="تبديل حالة المهمة"
                      >
                        {t.status === "done" && <Check size={12} />}
                      </button>
                      <div>
                        <p className={`text-xs font-bold ${t.status === "done" ? "line-through opacity-60" : ""}`}>{t.title}</p>
                        <p className="text-[10px] text-muted">{t.assignedTo} · {formatDate(t.dueAt, "ar-SA", true)}</p>
                      </div>
                    </div>
                    <StatusBadge status={t.priority} />
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState
                icon={<CheckCircle2 />}
                title="لا مهام مرتبطة بهذا العميل"
                description="ستظهر هنا كل مهام المتابعة والتحصيل والتسليم المرتبطة بهذا العميل تلقائياً."
              />
            )}
          </div>
        )}

        {tab === "appointments" && (
          appointments.length ? (
            <div className="divide-y divide-line">
              {appointments.map((apt) => (
                <div key={apt.id} className="flex flex-wrap items-center justify-between gap-3 py-3.5">
                  <div>
                    <p className="text-xs font-bold">{apt.title}</p>
                    <p className="mt-1 text-[10px] text-[#8c968e]">
                      {formatDate(apt.startsAt, "ar-SA", true)} · {apt.staffName} · {apt.location}
                    </p>
                  </div>
                  <StatusBadge status={apt.status} />
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              title="لا مواعيد مجدولة"
              description="احجز اجتماعاً أو مكالمة متابعة مع العميل."
              action={<Button onClick={() => openForm("appointments", undefined, { clientId: client.id })}>إضافة موعد</Button>}
            />
          )
        )}

        {tab === "notes" && (
          <div className="space-y-3">
            <label className="label">ملاحظات الحساب السريعة (تُحفظ مباشرة دون نوافذ منبثقة)</label>
            <textarea
              className="input min-h-36 resize-y"
              dir="auto"
              value={effectiveNote}
              onChange={(e) => setNoteDraft(e.target.value)}
              placeholder="اكتب تفضيلات العميل، شروط التعاقد، أو أي ملاحظات تهم الفريق..."
            />
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-muted">
                {noteDraft !== null && noteDraft !== (client.notes || "") ? "توجد تعديلات غير محفوظة" : "محفوظ ومزامن"}
              </span>
              <Button size="sm" loading={savingNote} disabled={noteDraft === null || noteDraft === (client.notes || "")} onClick={saveInlineNote}>
                <Save size={14} />
                حفظ الملاحظات
              </Button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
