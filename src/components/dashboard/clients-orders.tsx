"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Camera,
  Download,
  ExternalLink,
  LayoutGrid,
  List,
  Mail,
  MessageCircle,
  Phone,
  Plus,
  Search,
  ShoppingBag,
  Sparkles,
  UserRound,
  UsersRound,
  Wallet,
} from "lucide-react";
import { useWorkspace, type AnyRecord } from "./workspace-context";
import { Avatar, Badge, Button, EmptyState, StatusBadge } from "@/components/ui";
import { ChannelIcon, SectionHeader } from "./shared";
import { RecordActions } from "./record-actions";
import {
  formatDate,
  formatMoney,
  gmailComposeUrl,
  instagramDmUrl,
  isInternationalPhone,
  relativeTime,
  whatsappWebUrl,
} from "@/lib/utils";
import { computeClientHealth } from "@/lib/client-intelligence";
import { downloadCsv } from "@/lib/export";
import type { Order } from "@/lib/types";

const SOURCE_LABELS: Record<string, string> = {
  whatsapp: "واتساب",
  instagram: "إنستغرام",
  messenger: "ماسنجر",
  email: "بريد",
  web: "موقع",
  referral: "توصية",
  manual: "يدوي",
};

export function Clients() {
  const { data, openForm, notify } = useWorkspace();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [segmentFilter, setSegmentFilter] = useState("all");
  const [channelFilter, setChannelFilter] = useState("all");
  const [sortBy, setSortBy] = useState<"recent" | "balance" | "ltv" | "health" | "name">("recent");
  const [view, setView] = useState<"grid" | "table">("grid");
  const [now] = useState(() => Date.now());

  const enriched = useMemo(() => {
    return data.clients.map((client) => {
      const orders = data.orders.filter((o) => o.clientId === client.id);
      const invoices = data.invoices.filter((i) => i.clientId === client.id);
      const conversations = data.conversations.filter((c) => c.clientId === client.id);
      const appointments = data.appointments.filter((a) => a.clientId === client.id);
      const tasks = data.tasks.filter((t) => t.relatedType === "client" && t.relatedId === client.id);
      const health = computeClientHealth({
        client,
        orders,
        invoices,
        conversations,
        appointments,
        tasks,
        now,
      });
      return { client, orders, invoices, conversations, health };
    });
  }, [data, now]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = enriched.filter(({ client }) => {
      if (filter !== "all" && client.status !== filter) return false;
      if (segmentFilter === "vip" && client.segment !== "vip") return false;
      if (channelFilter === "whatsapp" && !(client.phone && isInternationalPhone(client.phone))) return false;
      if (channelFilter === "instagram" && !(client.instagramHandle || client.instagramId)) return false;
      if (channelFilter === "messenger" && !client.messengerPsid) return false;
      if (channelFilter === "email" && !client.email) return false;
      if (!q) return true;
      const tagsText = Array.isArray(client.tags) ? client.tags.join(" ") : "";
      return `${client.name} ${client.companyName} ${client.email} ${client.phone} ${client.instagramHandle || ""} ${tagsText}`
        .toLowerCase()
        .includes(q);
    });
    return filtered.sort((a, b) => {
      if (sortBy === "balance") return b.health.outstanding - a.health.outstanding;
      if (sortBy === "ltv") return Number(b.client.lifetimeValue) - Number(a.client.lifetimeValue);
      if (sortBy === "health") return b.health.score - a.health.score;
      if (sortBy === "name") return a.client.companyName.localeCompare(b.client.companyName, "ar");
      return new Date(b.client.lastContactAt).getTime() - new Date(a.client.lastContactAt).getTime();
    });
  }, [enriched, filter, segmentFilter, channelFilter, query, sortBy]);

  const totalOutstanding = enriched.reduce((s, r) => s + r.health.outstanding, 0);
  const avgHealth = enriched.length
    ? Math.round(enriched.reduce((s, r) => s + r.health.score, 0) / enriched.length)
    : 0;
  const vipCount = enriched.filter((r) => r.client.segment === "vip").length;
  const atRiskCount = enriched.filter((r) => r.client.status === "at_risk" || r.health.score < 50).length;

  function exportClients() {
    downloadCsv("mudir-clients.csv", [
      ["الشركة", "جهة الاتصال", "البريد", "الهاتف", "إنستغرام", "ماسنجر", "المصدر", "الوسوم", "الحالة", "التصنيف", "مؤشر الصحة", "قيمة التعاملات", "الرصيد المستحق"],
      ...rows.map(({ client, health }) => [
        client.companyName,
        client.name,
        client.email,
        client.phone,
        client.instagramHandle || "",
        client.messengerPsid ? "مربوط" : "",
        SOURCE_LABELS[client.source || "manual"] || client.source || "",
        Array.isArray(client.tags) ? client.tags.join(" | ") : "",
        client.status,
        client.segment,
        health.score,
        client.lifetimeValue,
        health.outstanding,
      ]),
    ]);
    notify("تم تصدير قائمة العملاء المتقدمة");
  }

  return (
    <div>
      <SectionHeader
        eyebrow="مركز ذكاء العلاقات · CRM 360°"
        title="العملاء"
        description="لوحة تحكم شاملة بكل عميل: مؤشر الصحة الذكي (0–100)، جاهزية القنوات الأربع، التوصية التالية، ووصول فوري للمحادثة والملف."
        action={
          <>
            <div className="flex rounded-xl border border-line bg-white p-1">
              <button
                onClick={() => setView("grid")}
                className={`rounded-lg p-2 transition ${view === "grid" ? "bg-[#eaf0e8] text-emerald" : "text-muted"}`}
                aria-label="عرض بطاقات"
                title="عرض بطاقات ذكية"
              >
                <LayoutGrid size={16} />
              </button>
              <button
                onClick={() => setView("table")}
                className={`rounded-lg p-2 transition ${view === "table" ? "bg-[#eaf0e8] text-emerald" : "text-muted"}`}
                aria-label="عرض جدول"
                title="عرض جدول متقدم"
              >
                <List size={16} />
              </button>
            </div>
            <Button variant="secondary" onClick={exportClients}>
              <Download size={16} />
              تصدير
            </Button>
            <Button onClick={() => openForm("clients")}>
              <Plus size={16} />
              عميل جديد
            </Button>
          </>
        }
      />

      {/* Executive KPI Strip */}
      <div className="mb-5 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <div className="panel flex items-center gap-3.5 p-4">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--success-bg)] text-emerald">
            <UsersRound size={19} />
          </span>
          <div className="min-w-0">
            <p className="text-2xl font-bold">{data.clients.length}</p>
            <p className="text-[11px] text-[#839087]">إجمالي العملاء · {vipCount} VIP</p>
          </div>
        </div>
        <div className="panel flex items-center gap-3.5 p-4">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-[#e8f5ed] text-[#217a4d]">
            <Activity size={19} />
          </span>
          <div className="min-w-0">
            <p className="text-2xl font-bold">
              {avgHealth}
              <span className="text-xs font-medium text-muted"> / 100</span>
            </p>
            <p className="text-[11px] text-[#839087]">متوسط مؤشر صحة العلاقات</p>
          </div>
        </div>
        <div className="panel flex items-center gap-3.5 p-4">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-[#fff3ec] text-[#b45339]">
            <Wallet size={19} />
          </span>
          <div className="min-w-0">
            <p className="truncate text-xl font-bold sm:text-2xl">
              {formatMoney(totalOutstanding, data.company.currency)}
            </p>
            <p className="text-[11px] text-[#839087]">إجمالي المستحقات المفتوحة</p>
          </div>
        </div>
        <div className="panel flex items-center gap-3.5 p-4">
          <span className={`flex size-11 shrink-0 items-center justify-center rounded-2xl ${atRiskCount ? "bg-[#fff0ed] text-[#b64837]" : "bg-[var(--success-bg)] text-emerald"}`}>
            <Sparkles size={19} />
          </span>
          <div className="min-w-0">
            <p className="text-2xl font-bold">{atRiskCount}</p>
            <p className="text-[11px] text-[#839087]">عملاء يحتاجون اهتماماً الآن</p>
          </div>
        </div>
      </div>

      {/* Filter & Search Command Bar */}
      <section className="panel mb-5 p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted" />
            <input
              className="input pr-10"
              placeholder="ابحث بالاسم، الشركة، الرقم، البريد، @إنستغرام أو الوسوم..."
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              className="input w-auto py-2 text-xs"
              value={channelFilter}
              onChange={(e) => setChannelFilter(e.target.value)}
              aria-label="تصفية حسب القناة"
            >
              <option value="all">كل القنوات</option>
              <option value="whatsapp">جاهز واتساب</option>
              <option value="instagram">مربوط إنستغرام</option>
              <option value="messenger">مربوط ماسنجر</option>
              <option value="email">لديه بريد</option>
            </select>
            <select
              className="input w-auto py-2 text-xs"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              aria-label="ترتيب العملاء"
            >
              <option value="recent">الأحدث تواصلاً</option>
              <option value="balance">الأعلى مستحقات</option>
              <option value="ltv">الأعلى قيمة تعاملات</option>
              <option value="health">الأعلى مؤشر صحة</option>
              <option value="name">الاسم أبجدياً</option>
            </select>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
          <div className="no-scrollbar flex gap-1.5 overflow-x-auto">
            {[
              ["all", "الكل"],
              ["active", "نشط"],
              ["lead", "محتمل"],
              ["at_risk", "يحتاج متابعة"],
            ].map(([key, label]) => (
              <button
                key={key}
                onClick={() => setFilter(key)}
                className={`whitespace-nowrap rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                  filter === key ? "bg-forest text-white" : "bg-[#f1f4ef] text-[#6d7a71] hover:bg-[#e5ebe2]"
                }`}
              >
                {label}
              </button>
            ))}
            <button
              onClick={() => setSegmentFilter((s) => (s === "vip" ? "all" : "vip"))}
              className={`whitespace-nowrap rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                segmentFilter === "vip" ? "bg-[#c78b1b] text-white" : "bg-[#fff6e3] text-[#9b6c16]"
              }`}
            >
              ★ VIP فقط ({vipCount})
            </button>
          </div>
          <span className="text-[11px] text-[#839087]">عرض {rows.length} من {data.clients.length} عميل</span>
        </div>
      </section>

      {!rows.length ? (
        <section className="panel">
          <EmptyState
            icon={<UsersRound />}
            title={data.clients.length ? "لا توجد نتائج مطابقة" : "ابدأ ببناء قاعدة عملائك"}
            description={
              data.clients.length
                ? "غيّر البحث أو فلاتر القناة والحالة لعرض عملاء آخرين."
                : "أضف أول عميل لربط رسائله من واتساب وإنستغرام وماسنجر والبريد وطلباته وفواتيره في ملف واحد."
            }
            action={
              data.clients.length ? (
                <Button
                  variant="secondary"
                  onClick={() => {
                    setQuery("");
                    setFilter("all");
                    setSegmentFilter("all");
                    setChannelFilter("all");
                  }}
                >
                  مسح كل الفلاتر
                </Button>
              ) : (
                <Button onClick={() => openForm("clients")}>
                  <Plus size={15} />
                  إضافة أول عميل
                </Button>
              )
            }
          />
        </section>
      ) : view === "grid" ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {rows.map(({ client, orders, health }) => {
            const phoneOk = Boolean(client.phone && isInternationalPhone(client.phone));
            const waUrl = whatsappWebUrl(client.phone);
            const igUrl = instagramDmUrl(client.instagramHandle);
            const mailUrl = gmailComposeUrl(client.email);
            const tags = Array.isArray(client.tags) ? client.tags : [];
            const healthColor =
              health.tone === "green"
                ? "text-[#1e7448] bg-[#e6f5ec] border-[#cde8d7]"
                : health.tone === "amber"
                  ? "text-[#9c6914] bg-[#fff6e3] border-[#f2deb4]"
                  : "text-[#ad4130] bg-[#fff0ec] border-[#f2cfc6]";

            return (
              <article
                key={client.id}
                className="panel group flex flex-col justify-between p-5 transition hover:-translate-y-0.5 hover:border-[#b7cbbd] hover:shadow-[0_12px_28px_rgba(16,38,30,.07)]"
              >
                <div>
                  {/* Card Top */}
                  <div className="flex items-start justify-between gap-3">
                    <Link href={`/dashboard/clients/${client.id}`} className="flex min-w-0 items-center gap-3">
                      <Avatar name={client.companyName} className="size-11 shrink-0 text-sm" />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h3 className="truncate text-sm font-bold text-ink group-hover:text-emerald">
                            {client.companyName}
                          </h3>
                          {client.segment === "vip" && <Badge tone="amber">VIP</Badge>}
                        </div>
                        <p className="mt-0.5 truncate text-xs text-[#7c8880]">
                          {client.name}
                          {client.source && SOURCE_LABELS[client.source]
                            ? ` · ${SOURCE_LABELS[client.source]}`
                            : ""}
                        </p>
                      </div>
                    </Link>
                    <div className="flex shrink-0 items-center gap-1">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${healthColor}`}
                        title={`مؤشر صحة العميل: ${health.score}/100 (${health.label})`}
                      >
                        <Activity size={10} />
                        {health.score}
                      </span>
                      <RecordActions resource="clients" record={client as unknown as AnyRecord} compact />
                    </div>
                  </div>

                  {/* Status + Tags */}
                  <div className="mt-3 flex flex-wrap items-center gap-1.5">
                    <StatusBadge status={client.status} />
                    {health.unreadCount > 0 && (
                      <Badge tone="red">{health.unreadCount} غير مقروءة</Badge>
                    )}
                    {tags.slice(0, 3).map((tag) => (
                      <span
                        key={tag}
                        className="rounded-full bg-[#eef2ed] px-2 py-0.5 text-[10px] font-medium text-[#526257]"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>

                  {/* Channel Readiness Strip */}
                  <div className="mt-4 grid grid-cols-4 gap-1.5 rounded-xl bg-[#f6f8f5] p-2 text-[10px]">
                    {waUrl && phoneOk ? (
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="flex flex-col items-center gap-1 rounded-lg bg-white py-1.5 font-semibold text-emerald shadow-sm hover:bg-[#eaf6ef]"
                        title={`واتساب: ${client.phone}`}
                      >
                        <MessageCircle size={13} />
                        واتساب
                      </a>
                    ) : (
                      <button
                        type="button"
                        onClick={() => openForm("clients", client as unknown as AnyRecord)}
                        className="flex flex-col items-center gap-1 rounded-lg py-1.5 text-[#a8b0aa] hover:bg-white hover:text-[#69766d]"
                        title={client.phone ? "عدّل الرقم للصيغة الدولية" : "أضف رقم واتساب"}
                      >
                        <MessageCircle size={13} />
                        واتساب
                      </button>
                    )}
                    {client.instagramId || igUrl ? (
                      igUrl ? (
                        <a
                          href={igUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="flex flex-col items-center gap-1 rounded-lg bg-white py-1.5 font-semibold text-[#9c3262] shadow-sm hover:bg-[#fdf0f5]"
                          title={client.instagramHandle ? `@${client.instagramHandle}` : "إنستغرام مباشر"}
                        >
                          <Camera size={13} />
                          إنستا
                        </a>
                      ) : (
                        <Link
                          href={`/dashboard/inbox?client=${client.id}`}
                          className="flex flex-col items-center gap-1 rounded-lg bg-white py-1.5 font-semibold text-[#9c3262] shadow-sm hover:bg-[#fdf0f5]"
                        >
                          <Camera size={13} />
                          إنستا
                        </Link>
                      )
                    ) : (
                      <button
                        type="button"
                        onClick={() => openForm("clients", client as unknown as AnyRecord)}
                        className="flex flex-col items-center gap-1 rounded-lg py-1.5 text-[#a8b0aa] hover:bg-white hover:text-[#9c3262]"
                        title="أضف حساب إنستغرام"
                      >
                        <Camera size={13} />
                        إنستا
                      </button>
                    )}
                    {client.messengerPsid ? (
                      <Link
                        href={`/dashboard/inbox?client=${client.id}`}
                        className="flex flex-col items-center gap-1 rounded-lg bg-white py-1.5 font-semibold text-[#0866ff] shadow-sm hover:bg-[#eef4ff]"
                        title="ماسنجر مباشر جاهز"
                      >
                        <MessageCircle size={13} />
                        ماسنجر
                      </Link>
                    ) : (
                      <span
                        className="flex flex-col items-center gap-1 rounded-lg py-1.5 text-[#b5bdb7]"
                        title="يرتبط تلقائياً عندما يراسل العميل الصفحة"
                      >
                        <MessageCircle size={13} />
                        ماسنجر
                      </span>
                    )}
                    {mailUrl ? (
                      <a
                        href={mailUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="flex flex-col items-center gap-1 rounded-lg bg-white py-1.5 font-semibold text-[#2b5485] shadow-sm hover:bg-[#edf3fb]"
                        title={client.email}
                      >
                        <Mail size={13} />
                        بريد
                      </a>
                    ) : (
                      <button
                        type="button"
                        onClick={() => openForm("clients", client as unknown as AnyRecord)}
                        className="flex flex-col items-center gap-1 rounded-lg py-1.5 text-[#a8b0aa] hover:bg-white hover:text-[#2b5485]"
                        title="أضف بريد العميل"
                      >
                        <Mail size={13} />
                        بريد
                      </button>
                    )}
                  </div>

                  {/* Next Best Action Pill */}
                  <div
                    className={`mt-3 rounded-xl px-3 py-2 text-[11px] leading-5 ${
                      health.nextAction.tone === "urgent"
                        ? "bg-[#fff3f0] text-[#9b3d2d]"
                        : health.nextAction.tone === "warn"
                          ? "bg-[#fff9ea] text-[#8a6115]"
                          : "bg-[#f1f7f0] text-[#3f6448]"
                    }`}
                  >
                    <span className="font-bold">الخطوة المقترحة: </span>
                    {health.nextAction.title}
                  </div>
                </div>

                {/* Financial Footer */}
                <div className="mt-4 border-t border-line pt-3">
                  <div className="grid grid-cols-3 gap-2 text-center text-[10px]">
                    <div>
                      <p className="text-muted">الطلبات</p>
                      <p className="mt-0.5 text-xs font-bold">{orders.length}</p>
                    </div>
                    <div>
                      <p className="text-muted">المستحق</p>
                      <p className={`mt-0.5 text-xs font-bold ${health.outstanding > 0 ? "text-[#b65340]" : "text-ink"}`}>
                        {formatMoney(health.outstanding, data.company.currency)}
                      </p>
                    </div>
                    <div>
                      <p className="text-muted">آخر تواصل</p>
                      <p className="mt-0.5 text-[11px] font-semibold text-[#5b695f]">
                        {relativeTime(client.lastContactAt)}
                      </p>
                    </div>
                  </div>
                  <div className="mt-3 flex gap-2">
                    <Link href={`/dashboard/inbox?client=${client.id}`} className="flex-1">
                      <Button variant="secondary" size="sm" className="w-full">
                        <MessageCircle size={13} />
                        مراسلة
                      </Button>
                    </Link>
                    <Link href={`/dashboard/clients/${client.id}`} className="flex-1">
                      <Button size="sm" className="w-full">
                        <UserRound size={13} />
                        ملف 360°
                      </Button>
                    </Link>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <section className="panel overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[960px] text-right">
              <thead className="bg-[var(--surface-subtle)] text-[11px] text-muted">
                <tr>
                  <th className="px-5 py-3 font-medium">العميل</th>
                  <th className="px-3 py-3 font-medium">مؤشر الصحة</th>
                  <th className="px-3 py-3 font-medium">قنوات التواصل السريع</th>
                  <th className="px-3 py-3 font-medium">الحالة</th>
                  <th className="px-3 py-3 font-medium">الطلبات</th>
                  <th className="px-3 py-3 font-medium">الرصيد المستحق</th>
                  <th className="px-3 py-3 font-medium">آخر تواصل</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map(({ client, orders, health }) => {
                  const phoneOk = !client.phone || isInternationalPhone(client.phone);
                  const waUrl = whatsappWebUrl(client.phone);
                  const igUrl = instagramDmUrl(client.instagramHandle);
                  const mailUrl = gmailComposeUrl(client.email);
                  return (
                    <tr key={client.id} className="group transition hover:bg-[var(--surface-subtle)]">
                      <td className="px-5 py-4">
                        <Link href={`/dashboard/clients/${client.id}`} className="flex items-center gap-3 text-right">
                          <Avatar name={client.companyName} />
                          <span>
                            <span className="flex items-center gap-2 text-[13px] font-bold group-hover:text-emerald">
                              {client.companyName}
                              {client.segment === "vip" && <Badge tone="amber">VIP</Badge>}
                            </span>
                            <span className="mt-0.5 block text-[11px] text-muted">{client.name}</span>
                          </span>
                        </Link>
                      </td>
                      <td className="px-3 py-4">
                        <div className="w-24">
                          <div className="flex items-center justify-between text-[10px] font-bold">
                            <span className={health.tone === "green" ? "text-emerald" : health.tone === "amber" ? "text-[#9c6914]" : "text-[#b65340]"}>
                              {health.score}/100
                            </span>
                            <span className="font-normal text-muted">{health.label}</span>
                          </div>
                          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                            <div
                              className={`h-full rounded-full ${health.tone === "green" ? "bg-emerald" : health.tone === "amber" ? "bg-[#d19a2e]" : "bg-[#c65643]"}`}
                              style={{ width: `${health.score}%` }}
                            />
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-4">
                        <div className="space-y-1 text-[11px]">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {mailUrl ? (
                              <a href={mailUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-md bg-[#f2f5f0] px-2 py-0.5 text-[#495b50] hover:bg-[#e1ebe0] ltr">
                                <Mail size={11} />
                                {client.email}
                              </a>
                            ) : (
                              <span className="text-[#a5aea7]">بدون بريد</span>
                            )}
                            {igUrl && (
                              <a href={igUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-md bg-[#fdf0f5] px-2 py-0.5 text-[#9c3262] hover:bg-[#f9dfea] ltr">
                                <Camera size={11} />
                                @{client.instagramHandle}
                              </a>
                            )}
                            {client.messengerPsid && (
                              <Badge tone="blue">ماسنجر</Badge>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5">
                            {client.phone ? (
                              <>
                                <span className={`inline-flex items-center gap-1 ltr ${phoneOk ? "text-[#7a867e]" : "font-semibold text-[#b65340]"}`}>
                                  <Phone size={11} />
                                  {client.phone}
                                  {!phoneOk && <AlertTriangle size={11} />}
                                </span>
                                {waUrl && (
                                  <a href={waUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-md bg-[#e8f5ed] px-1.5 py-0.5 text-[10px] font-semibold text-emerald hover:bg-[#d2ecdd]">
                                    <MessageCircle size={10} />
                                    واتساب
                                  </a>
                                )}
                              </>
                            ) : (
                              <span className="text-[#a5aea7]">بدون هاتف</span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-4"><StatusBadge status={client.status} /></td>
                      <td className="px-3 py-4 text-xs font-semibold">{orders.length}</td>
                      <td className="px-3 py-4 text-xs font-semibold">{formatMoney(health.outstanding, data.company.currency)}</td>
                      <td className="px-3 py-4 text-[11px] text-[#879189]">{relativeTime(client.lastContactAt)}</td>
                      <td className="px-4 py-4">
                        <div className="flex items-center justify-end gap-1">
                          <Link href={`/dashboard/inbox?client=${client.id}`} className="rounded-lg p-1.5 text-[#7c8880] hover:bg-[#e8f5ed] hover:text-emerald" title="فتح المحادثة">
                            <MessageCircle size={14} />
                          </Link>
                          <Link href={`/dashboard/clients/${client.id}`} className="rounded-lg p-1.5 text-[#7c8880] hover:bg-[var(--success-bg)] hover:text-emerald" title="ملف العميل 360°">
                            <ExternalLink size={14} />
                          </Link>
                          <RecordActions resource="clients" record={client as unknown as AnyRecord} compact />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}

const columns = [
  { key: "new", title: "طلبات جديدة", color: "bg-[#6f9aad]" },
  { key: "confirmed", title: "مؤكدة", color: "bg-[#8a7ca4]" },
  { key: "in_progress", title: "قيد التنفيذ", color: "bg-[#d1a348]" },
  { key: "completed", title: "مكتملة", color: "bg-[#579674]" },
];

export function Orders() {
  const { data, openForm, save } = useWorkspace();
  const [view, setView] = useState<"board" | "list">("board");
  const [query, setQuery] = useState("");
  const [showCancelled, setShowCancelled] = useState(false);
  const rows = useMemo(
    () =>
      data.orders.filter(
        (order) =>
          (showCancelled || order.status !== "cancelled") &&
          `${order.title} ${order.orderNumber} ${data.clients.find((client) => client.id === order.clientId)?.companyName || ""}`
            .toLowerCase()
            .includes(query.toLowerCase()),
      ),
    [data.orders, data.clients, query, showCancelled],
  );
  const clientName = (id: string | null) => data.clients.find((item) => item.id === id)?.companyName || "غير مرتبط";

  async function changeStatus(order: Order, status: string) {
    await save("orders", { status }, order.id).catch(() => undefined);
  }

  return (
    <div>
      <SectionHeader
        title="الطلبات والمبيعات"
        description="من أول طلب حتى التسليم: قيمة واضحة ومسؤول وموعد ومرحلة يمكن تحديثها مباشرة."
        action={
          <>
            <div className="flex rounded-xl border border-line bg-white p-1">
              <button onClick={() => setView("board")} className={`rounded-lg p-2 ${view === "board" ? "bg-[#eaf0e8] text-emerald" : "text-muted"}`} aria-label="عرض كانبان">
                <LayoutGrid size={16} />
              </button>
              <button onClick={() => setView("list")} className={`rounded-lg p-2 ${view === "list" ? "bg-[#eaf0e8] text-emerald" : "text-muted"}`} aria-label="عرض جدول">
                <List size={16} />
              </button>
            </div>
            <Button onClick={() => openForm("orders")}>
              <Plus size={16} />
              طلب جديد
            </Button>
          </>
        }
      />
      <div className="mb-5 flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted" />
          <input className="input pr-10" placeholder="ابحث في الطلبات أو العملاء..." value={query} onChange={(event) => setQuery(event.target.value)} />
        </div>
        <label className="flex items-center gap-2 rounded-xl border border-line bg-white px-4 text-xs text-muted">
          <input type="checkbox" checked={showCancelled} onChange={(event) => setShowCancelled(event.target.checked)} className="accent-[#167455]" />
          إظهار الملغاة
        </label>
      </div>
      {!rows.length ? (
        <div className="panel">
          <EmptyState
            icon={<ShoppingBag />}
            title={data.orders.length ? "لا توجد طلبات مطابقة" : "مسار المبيعات جاهز"}
            description={data.orders.length ? "غيّر البحث أو أظهر الطلبات الملغاة." : "أنشئ أول طلب وحدد بنوده ومسؤوله وموعد تسليمه."}
            action={
              <Button onClick={() => openForm("orders")}>
                <Plus size={15} />
                طلب جديد
              </Button>
            }
          />
        </div>
      ) : view === "board" ? (
        <div className="no-scrollbar -mx-1 flex gap-4 overflow-x-auto px-1 pb-4">
          {columns.map((column) => {
            const items = rows.filter((item) => item.status === column.key);
            return (
              <section key={column.key} className="w-[290px] shrink-0 rounded-[20px] bg-[#e9ede7] p-3 sm:w-[310px]">
                <div className="mb-3 flex items-center justify-between px-1">
                  <div className="flex items-center gap-2">
                    <span className={`size-2 rounded-full ${column.color}`} />
                    <h3 className="text-xs font-bold">{column.title}</h3>
                    <span className="rounded-full bg-white/70 px-2 py-0.5 text-[10px] text-muted">{items.length}</span>
                  </div>
                  <span className="text-[10px] font-semibold text-[#758279]">
                    {formatMoney(items.reduce((sum, item) => sum + Number(item.amount), 0), data.company.currency)}
                  </span>
                </div>
                <div className="min-h-32 space-y-3">
                  {items.map((order) => (
                    <article key={order.id} className="rounded-2xl border border-white bg-white p-4 shadow-[0_2px_5px_rgba(20,35,30,.03)] transition hover:-translate-y-0.5 hover:shadow-md">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-[10px] font-semibold text-muted">{order.orderNumber}</p>
                          <h4 className="mt-1.5 text-[13px] font-bold leading-6">{order.title}</h4>
                        </div>
                        <RecordActions resource="orders" record={order as unknown as AnyRecord} compact />
                      </div>
                      <div className="mt-3 flex items-center gap-2 text-[11px] text-[#748178]">
                        <ChannelIcon channel={order.channel} size={13} />
                        {order.clientId ? (
                          <Link href={`/dashboard/clients/${order.clientId}`} className="hover:text-emerald hover:underline">
                            {clientName(order.clientId)}
                          </Link>
                        ) : (
                          clientName(order.clientId)
                        )}
                      </div>
                      <div className="my-3 h-px bg-line" />
                      <div className="flex items-center justify-between">
                        <p className="text-sm font-bold">{formatMoney(order.amount, data.company.currency)}</p>
                        <Avatar name={order.assignedTo} className="size-7 text-[9px]" />
                      </div>
                      <div className="mt-3 flex items-center justify-between gap-2">
                        <span className="text-[10px] text-muted">{order.dueDate ? `التسليم ${formatDate(order.dueDate)}` : "دون موعد"}</span>
                        <select value={order.status} onChange={(event) => changeStatus(order, event.target.value)} className="max-w-24 rounded-lg border border-line bg-[#f8faf7] px-2 py-1 text-[10px] outline-none" aria-label="تغيير حالة الطلب">
                          {columns.map((option) => (
                            <option key={option.key} value={option.key}>{option.title}</option>
                          ))}
                          <option value="cancelled">ملغي</option>
                        </select>
                      </div>
                    </article>
                  ))}
                  {!items.length && (
                    <div className="rounded-2xl border border-dashed border-[#cbd4ca] py-8 text-center text-[11px] text-muted">
                      لا طلبات في هذه المرحلة
                    </div>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      ) : (
        <section className="panel overflow-x-auto">
          <table className="w-full min-w-[850px] text-right">
            <thead className="bg-[var(--surface-subtle)] text-[11px] text-muted">
              <tr>
                <th className="px-5 py-3 font-medium">الطلب</th>
                <th className="px-3 py-3 font-medium">العميل</th>
                <th className="px-3 py-3 font-medium">المسؤول</th>
                <th className="px-3 py-3 font-medium">الحالة</th>
                <th className="px-3 py-3 font-medium">التسليم</th>
                <th className="px-3 py-3 font-medium">القيمة</th>
                <th />
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((order) => (
                <tr key={order.id}>
                  <td className="px-5 py-4">
                    <p className="text-xs font-bold">{order.title}</p>
                    <p className="mt-1 text-[10px] text-muted">{order.orderNumber}</p>
                  </td>
                  <td className="px-3 py-4 text-xs">
                    {order.clientId ? (
                      <Link href={`/dashboard/clients/${order.clientId}`} className="hover:text-emerald hover:underline">
                        {clientName(order.clientId)}
                      </Link>
                    ) : (
                      clientName(order.clientId)
                    )}
                  </td>
                  <td className="px-3 py-4 text-xs text-muted">{order.assignedTo}</td>
                  <td className="px-3 py-4">
                    <select className="input w-auto py-1.5 text-xs" value={order.status} onChange={(event) => changeStatus(order, event.target.value)}>
                      {[...columns.map((item) => item.key), "cancelled"].map((status) => (
                        <option key={status} value={status}>
                          {status === "cancelled" ? "ملغي" : columns.find((item) => item.key === status)?.title}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-3 py-4 text-xs text-[#7f8b82]">{formatDate(order.dueDate)}</td>
                  <td className="px-3 py-4 text-xs font-bold">{formatMoney(order.amount, data.company.currency)}</td>
                  <td className="px-3"><RecordActions resource="orders" record={order as unknown as AnyRecord} compact /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
      {rows.length > 0 && (
        <div className="mt-4 flex items-center gap-2 text-[11px] text-[#869087]">
          <ArrowLeft size={13} />
          يمكنك تغيير المرحلة من أي بطاقة، أو فتح ملف العميل 360° مباشرة من اسم العميل.
        </div>
      )}
    </div>
  );
}
