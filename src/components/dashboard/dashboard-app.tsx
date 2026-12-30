"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { Suspense, useEffect, useMemo, useState, type ReactNode } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  Bell,
  Bot,
  CalendarDays,
  ChevronDown,
  CircleHelp,
  FileText,
  FlaskConical,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Menu,
  MessageSquareText,
  Moon,
  Plus,
  ReceiptText,
  Search,
  Settings2,
  ShoppingBag,
  Sparkles,
  Sun,
  UsersRound,
  X,
} from "lucide-react";
import type { Section } from "@/lib/types";
import { Avatar, Badge, Button, EmptyState, Modal, StatusBadge } from "@/components/ui";
import { useTheme } from "@/components/theme-provider";
import { useWorkspace } from "./workspace-context";
import { Overview } from "./overview";
import { Inbox } from "./inbox";
import { Clients, Orders } from "./clients-orders";
import { Billing, Tasks } from "./billing-tasks";
import { Calendar } from "./calendar";
import { Reports } from "./reports";
import { Settings } from "./settings";
import { AssistantPanel } from "./assistant-panel";
import { OnboardingModal } from "./onboarding-modal";
import { formatMoney, relativeTime } from "@/lib/utils";

const navigation: Array<{ key: Section; label: string; icon: typeof LayoutDashboard }> = [
  { key: "overview", label: "نظرة اليوم", icon: LayoutDashboard },
  { key: "inbox", label: "صندوق الوارد", icon: MessageSquareText },
  { key: "clients", label: "العملاء", icon: UsersRound },
  { key: "orders", label: "الطلبات والمبيعات", icon: ShoppingBag },
  { key: "billing", label: "الفواتير والعروض", icon: ReceiptText },
  { key: "calendar", label: "المواعيد", icon: CalendarDays },
  { key: "tasks", label: "المهام", icon: ListChecks },
  { key: "reports", label: "التقارير", icon: BarChart3 },
];

export function DashboardApp({ section, children }: { section: Section; children?: ReactNode }) {
  const { data, setData, openForm, setAssistantOpen } = useWorkspace();
  const { resolved, toggle } = useTheme();
  const router = useRouter();
  const [mobileMenu, setMobileMenu] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [logoutLoading, setLogoutLoading] = useState(false);
  const [demoBannerDismissed, setDemoBannerDismissed] = useState(false);
  const [tokenBannerDismissed, setTokenBannerDismissed] = useState(false);
  const tokenStatus = data.integrations.whatsappTokenStatus;

  const unread = data.conversations.reduce((sum, item) => sum + item.unreadCount, 0);
  const urgent = data.tasks.filter((item) => item.status !== "done" && ["urgent", "high"].includes(item.priority)).length;
  const alertCount = unread + urgent;
  const current = section === "settings" ? { label: "الإعدادات" } : navigation.find((item) => item.key === section);

  // Global Cmd+K / Ctrl+K shortcut for search
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Periodic background unread & conversation sync (every 15s when not on inbox)
  useEffect(() => {
    if (section === "inbox") return;
    let active = true;
    const sync = async () => {
      if (document.hidden) return;
      try {
        const res = await fetch("/api/conversations/sync", { cache: "no-store" });
        if (!res.ok) return;
        const json = await res.json();
        if (active && Array.isArray(json.conversations)) {
          setData((curr) => ({
            ...curr,
            conversations: json.conversations,
            clients: Array.isArray(json.clients) ? json.clients : curr.clients,
          }));
        }
      } catch {
        // silent background poll failure
      }
    };
    const timer = window.setInterval(sync, 15000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [section, setData]);

  async function logout() {
    setLogoutLoading(true);
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/login");
    router.refresh();
  }

  const sidebar = (
    <div className="flex h-full flex-col bg-forest text-white">
      <div className="flex h-[60px] shrink-0 items-center gap-2.5 border-b border-white/[.08] px-4">
        <Link href="/" className="flex items-center gap-2 text-lg font-bold">
          <span className="flex size-8 items-center justify-center rounded-xl bg-lime text-forest">
            <Sparkles size={16} />
          </span>
          مُدير
        </Link>
        <Badge className="mr-auto bg-white/[.08] px-2 py-0.5 text-[9px] text-white/55">
          {data.integrations.aiProvider === "gemini" ? "GEMINI" : "PRO"}
        </Badge>
        <button
          onClick={() => setMobileMenu(false)}
          className="rounded-lg p-1.5 text-white/60 hover:bg-white/10 lg:hidden"
          aria-label="إغلاق القائمة"
        >
          <X size={18} />
        </button>
      </div>

      <div className="shrink-0 px-3.5 pb-1.5 pt-3">
        <div className="flex items-center gap-2.5 rounded-xl border border-white/[.08] bg-white/[.045] px-2.5 py-2">
          <Avatar name={data.company.name} className="size-8 bg-lime text-[10px] text-forest" />
          <div className="min-w-0">
            <p className="truncate text-[11px] font-bold">{data.company.legalName}</p>
            <p className="text-[9px] text-white/45">
              {data.integrations.isDemo ? "حساب تجريبي" : `باقة ${data.company.plan === "growth" ? "النمو" : "الانطلاق"}`}
              {" · "}
              {data.company.currency}
            </p>
          </div>
        </div>
      </div>

      <nav className="thin-scrollbar flex-1 space-y-0.5 overflow-y-auto px-3 py-2">
        {navigation.map((item) => {
          const Icon = item.icon;
          const active = section === item.key;
          const count =
            item.key === "inbox"
              ? unread
              : item.key === "tasks"
                ? data.tasks.filter((task) => task.status !== "done").length
                : 0;
          return (
            <Link
              key={item.key}
              href={item.key === "overview" ? "/dashboard" : `/dashboard/${item.key}`}
              onClick={() => setMobileMenu(false)}
              className={`relative flex items-center gap-2.5 rounded-xl px-3 py-2 text-[12px] font-medium transition ${
                active ? "bg-white/[.12] text-white" : "text-white/60 hover:bg-white/[.06] hover:text-white"
              }`}
            >
              {active && <motion.span layoutId="active-nav" className="absolute right-0 h-4 w-[3px] rounded-l-full bg-lime" />}
              <Icon size={16} strokeWidth={active ? 2.2 : 1.75} />
              <span className="flex-1">{item.label}</span>
              {count > 0 && (
                <span
                  className={`min-w-5 rounded-full px-1.5 py-0.5 text-center text-[9px] font-bold ${
                    active ? "bg-lime text-forest" : item.key === "inbox" ? "bg-[#bc5b45] text-white" : "bg-white/12 text-white/75"
                  }`}
                >
                  {count}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      <div className="shrink-0 space-y-2 border-t border-white/[.06] px-3 pb-3 pt-2">
        <Link
          href="/dashboard/settings"
          onClick={() => setMobileMenu(false)}
          className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-[12px] transition ${
            section === "settings" ? "bg-white/[.12] text-white" : "text-white/60 hover:bg-white/[.06] hover:text-white"
          }`}
        >
          <Settings2 size={16} />
          <span className="flex-1">الإعدادات والربط</span>
          <span
            className={`size-2 rounded-full ${
              data.integrations.whatsapp ? "bg-lime" : "bg-white/25"
            }`}
            title={data.integrations.whatsapp ? "واتساب متصل" : "واتساب غير مربوط"}
          />
        </Link>

        <button
          onClick={() => setAssistantOpen(true)}
          className="group w-full rounded-xl bg-lime px-3 py-2.5 text-right text-[#103C35] shadow-[0_6px_20px_rgba(200,241,105,0.16)] transition hover:bg-[var(--lime-hover)]"
        >
          <div className="flex items-center gap-2 text-xs font-bold">
            <Bot size={16} />
            اسأل مُدير
            <Sparkles size={12} className="mr-auto transition group-hover:rotate-12" />
          </div>
          <p className="mt-0.5 text-[10px] opacity-75">
            لخّص، تابع، وأنشئ مهام بالصوت أو النص
          </p>
        </button>

        <div className="flex items-center gap-2 border-t border-white/[.08] px-1.5 pt-2.5">
          <Avatar name={data.user.name} className="size-7 bg-white/12 text-[10px] text-white" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[11px] font-semibold">{data.user.name}</p>
            <p className="truncate text-[9px] text-white/40">{data.user.title}</p>
          </div>
          <button
            onClick={logout}
            disabled={logoutLoading}
            className="rounded-lg p-1.5 text-white/45 hover:bg-white/10 hover:text-white"
            title="تسجيل الخروج"
            aria-label="تسجيل الخروج"
          >
            <LogOut size={14} />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-canvas">
      <aside className="fixed inset-y-0 right-0 z-40 hidden w-[244px] lg:block">{sidebar}</aside>
      <AnimatePresence>
        {mobileMenu && (
          <>
            <motion.div
              className="fixed inset-0 z-50 bg-[#10251e]/45 backdrop-blur-sm lg:hidden"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileMenu(false)}
            />
            <motion.aside
              className="fixed inset-y-0 right-0 z-[51] w-[272px] lg:hidden"
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", stiffness: 350, damping: 35 }}
            >
              {sidebar}
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      <div className="lg:pr-[244px]">
        <header className="sticky top-0 z-30 flex h-[64px] items-center gap-3 border-b border-line bg-surface/92 px-4 backdrop-blur-xl sm:px-6 lg:px-8">
          <button
            onClick={() => setMobileMenu(true)}
            className="rounded-xl p-2 text-muted hover:bg-[var(--surface-subtle)] hover:text-ink lg:hidden"
            aria-label="فتح القائمة"
          >
            <Menu size={20} />
          </button>
          <div className="hidden sm:block">
            <p className="text-[10px] text-muted">{data.company.name} /</p>
            <p className="mt-0.5 text-xs font-bold text-ink">{current?.label}</p>
          </div>
          <button
            onClick={() => setSearchOpen(true)}
            className="mr-auto flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-surface text-muted transition hover:border-[var(--line-strong)] hover:bg-[var(--surface-subtle)] sm:w-[250px] sm:justify-start sm:gap-2 sm:px-3 lg:w-[310px]"
          >
            <Search size={15} />
            <span className="hidden text-xs sm:inline">ابحث في مساحة العمل...</span>
            <kbd className="mr-auto hidden rounded-md border border-line bg-[var(--surface-subtle)] px-1.5 py-0.5 text-[9px] text-muted lg:inline">
              ⌘ K
            </kbd>
          </button>
          <button
            onClick={toggle}
            className="rounded-xl p-2 text-muted transition hover:bg-[var(--surface-subtle)] hover:text-ink"
            aria-label={resolved === "dark" ? "التبديل إلى الوضع الفاتح" : "التبديل إلى الوضع الداكن"}
            title={resolved === "dark" ? "الوضع الفاتح" : "الوضع الداكن"}
          >
            {resolved === "dark" ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          <button
            onClick={() => setNotificationsOpen(true)}
            className="relative rounded-xl p-2 text-muted transition hover:bg-[var(--surface-subtle)] hover:text-ink"
            aria-label="التنبيهات"
          >
            <Bell size={18} />
            {alertCount > 0 && (
              <span className="absolute right-0.5 top-0.5 flex size-4 items-center justify-center rounded-full border-2 border-surface bg-[#b33b2e] text-[8px] font-bold text-white">
                {Math.min(alertCount, 9)}
              </span>
            )}
          </button>
          <div className="relative">
            <Button size="sm" onClick={() => setCreateOpen((value) => !value)}>
              <Plus size={15} />
              <span className="hidden sm:inline">إنشاء</span>
              <ChevronDown size={12} />
            </Button>
            <AnimatePresence>
              {createOpen && (
                <>
                  <button
                    className="fixed inset-0 z-40 cursor-default"
                    onClick={() => setCreateOpen(false)}
                    aria-label="إغلاق"
                  />
                  <motion.div
                    className="absolute left-0 top-11 z-50 w-52 rounded-2xl border border-line bg-surface p-2 shadow-[var(--shadow-lg)]"
                    initial={{ opacity: 0, y: -8, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -5 }}
                  >
                    {(
                      [
                        { resource: "clients", label: "عميل جديد", icon: UsersRound },
                        { resource: "orders", label: "طلب جديد", icon: ShoppingBag },
                        { resource: "invoices", label: "فاتورة أو عرض سعر", icon: FileText },
                        { resource: "appointments", label: "موعد جديد", icon: CalendarDays },
                        { resource: "tasks", label: "مهمة جديدة", icon: ListChecks },
                      ] as const
                    ).map((item) => (
                      <button
                        key={item.resource}
                        onClick={() => {
                          openForm(item.resource);
                          setCreateOpen(false);
                        }}
                        className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-right text-xs font-medium text-ink transition hover:bg-[var(--surface-subtle)]"
                      >
                        <item.icon size={15} className="text-emerald" />
                        {item.label}
                      </button>
                    ))}
                  </motion.div>
                </>
              )}
            </AnimatePresence>
          </div>
        </header>

        {data.integrations.isDemo && !demoBannerDismissed && (
          <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-[#e4deb8] bg-[#fdfae9] px-4 py-2 text-xs text-[#6f5d16] sm:px-6 lg:px-8">
            <span className="flex items-center gap-2">
              <FlaskConical size={14} className="shrink-0" />
              <span>
                أنت تتصفح <b>الوضع التجريبي (شركة أثير)</b> — البيانات هنا للمعاينة والاختبار.
              </span>
            </span>
            <div className="flex items-center gap-2">
              <button
                onClick={logout}
                className="inline-flex items-center gap-1 rounded-lg bg-[#234d3f] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#193b30]"
              >
                أنشئ مساحة نظيفة لشركتك
                <ArrowLeft size={12} />
              </button>
              <button
                onClick={() => setDemoBannerDismissed(true)}
                className="rounded p-1 opacity-60 hover:opacity-100"
                aria-label="إخفاء الشريط"
              >
                <X size={13} />
              </button>
            </div>
          </div>
        )}

        {(tokenStatus === "expired" || tokenStatus === "expiring") && !tokenBannerDismissed && (
          <div
            className={`no-print flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2 text-xs sm:px-6 lg:px-8 ${
              tokenStatus === "expired"
                ? "border-[#f1cec5] bg-[#fff4f1] text-[#9b3d2d]"
                : "border-[#eedcb4] bg-[#fffaf0] text-[#8a6115]"
            }`}
          >
            <span className="flex items-center gap-2">
              <AlertTriangle size={14} className="shrink-0" />
              <span>
                {tokenStatus === "expired"
                  ? "انتهت صلاحية رمز وصول واتساب — الرسائل الصادرة متوقفة مؤقتاً. فعّل رمزاً دائماً أو الترقية التلقائية إلى 60 يوماً."
                  : "رمز وصول واتساب سينتهي خلال أقل من 48 ساعة — جدّده الآن أو فعّل رمز System User دائم حتى لا تتوقف الرسائل."}
              </span>
            </span>
            <div className="flex items-center gap-2">
              <Link
                href="/dashboard/settings"
                className="inline-flex items-center gap-1 rounded-lg bg-[#9b3d2d] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#7d2f22]"
              >
                إصلاح الرمز الآن
                <ArrowLeft size={12} />
              </Link>
              <button
                onClick={() => setTokenBannerDismissed(true)}
                className="rounded p-1 opacity-60 hover:opacity-100"
                aria-label="إخفاء التنبيه"
              >
                <X size={13} />
              </button>
            </div>
          </div>
        )}

        <main className="mx-auto max-w-[1580px] p-4 sm:p-6 lg:p-7">
          <AnimatePresence mode="wait">
            <motion.div
              key={children ? "custom" : section}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.2 }}
            >
              {children || (
                <>
                  {section === "overview" && <Overview />}
                  {section === "inbox" && <Suspense fallback={null}><Inbox /></Suspense>}
                  {section === "clients" && <Clients />}
                  {section === "orders" && <Orders />}
                  {section === "billing" && <Billing />}
                  {section === "calendar" && <Calendar />}
                  {section === "tasks" && <Tasks />}
                  {section === "reports" && <Reports />}
                  {section === "settings" && <Settings />}
                </>
              )}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      <AssistantPanel />
      <OnboardingModal />
      <GlobalSearch open={searchOpen} onClose={() => setSearchOpen(false)} />
      <Notifications open={notificationsOpen} onClose={() => setNotificationsOpen(false)} />
      <button
        onClick={() => setAssistantOpen(true)}
        className="fixed bottom-5 left-5 z-40 flex size-12 items-center justify-center rounded-2xl bg-lime text-[#103C35] shadow-[0_8px_24px_rgba(200,241,105,0.28)] transition hover:-translate-y-1 hover:bg-[var(--lime-hover)] lg:hidden"
        aria-label="فتح المساعد"
      >
        <Bot size={22} />
      </button>
    </div>
  );
}

function GlobalSearch({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { data } = useWorkspace();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const results = useMemo(() => {
    if (!query.trim()) return [];
    const q = query.toLowerCase();
    return [
      ...data.clients
        .filter((item) =>
          `${item.name} ${item.companyName} ${item.phone} ${item.email} ${item.instagramHandle || ""}`
            .toLowerCase()
            .includes(q),
        )
        .map((item) => ({
          id: item.id,
          title: item.companyName,
          subtitle: `عميل · ${item.name}`,
          href: `/dashboard/clients/${item.id}`,
          icon: UsersRound,
        })),
      ...data.orders
        .filter((item) => `${item.title} ${item.orderNumber}`.toLowerCase().includes(q))
        .map((item) => ({
          id: item.id,
          title: item.title,
          subtitle: `طلب · ${item.orderNumber}`,
          href: "/dashboard/orders",
          icon: ShoppingBag,
        })),
      ...data.invoices
        .filter((item) => item.documentNumber.toLowerCase().includes(q))
        .map((item) => ({
          id: item.id,
          title: item.documentNumber,
          subtitle: `${item.kind === "quote" ? "عرض سعر" : "فاتورة"} · ${formatMoney(item.total, data.company.currency)}`,
          href: "/dashboard/billing",
          icon: ReceiptText,
        })),
      ...data.conversations
        .filter((item) => item.subject.toLowerCase().includes(q))
        .map((item) => ({
          id: item.id,
          title: item.subject,
          subtitle: "محادثة في صندوق الوارد",
          href: item.clientId ? `/dashboard/inbox?client=${item.clientId}` : "/dashboard/inbox",
          icon: MessageSquareText,
        })),
    ].slice(0, 10);
  }, [query, data]);
  return (
    <Modal open={open} onClose={onClose} title="البحث الشامل" description="ابحث في العملاء والطلبات والمستندات والمحادثات.">
      <div className="p-4">
        <div className="relative">
          <Search size={17} className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8f9991]" />
          <input
            autoFocus
            className="input py-3 pr-10"
            placeholder="اكتب اسماً أو رقم هاتف أو مستند..."
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
        <div className="mt-3 max-h-96 overflow-y-auto">
          {query && !results.length ? (
            <EmptyState title="لا نتائج" description="جرّب جزءاً آخر من الاسم أو رقم الطلب." />
          ) : (
            results.map((result) => (
              <button
                key={`${result.href}-${result.id}`}
                onClick={() => {
                  router.push(result.href);
                  onClose();
                  setQuery("");
                }}
                className="flex w-full items-center gap-3 rounded-xl p-3 text-right transition hover:bg-[var(--surface-subtle)]"
              >
                <span className="flex size-9 items-center justify-center rounded-xl bg-[var(--success-bg)] text-emerald">
                  <result.icon size={16} />
                </span>
                <span>
                  <span className="block text-xs font-bold text-ink">{result.title}</span>
                  <span className="mt-1 block text-[10px] text-muted">{result.subtitle}</span>
                </span>
              </button>
            ))
          )}
          {!query && (
            <div className="py-8 text-center text-xs leading-6 text-[#8b958e]">
              مثال: «نون» أو «ذوق» أو «ORD-1048» أو «INV-2086»
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}

function Notifications({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { data } = useWorkspace();
  const alerts = [
    ...data.tasks
      .filter((item) => item.status !== "done" && ["urgent", "high"].includes(item.priority))
      .map((item) => ({
        id: item.id,
        title: item.title,
        description: `${item.assignedTo} · ${relativeTime(item.dueAt)}`,
        href: "/dashboard/tasks",
        status: item.priority,
      })),
    ...data.invoices
      .filter((item) => item.kind === "invoice" && item.status === "overdue")
      .map((item) => ({
        id: item.id,
        title: `فاتورة متأخرة ${item.documentNumber}`,
        description: formatMoney(Number(item.total) - Number(item.paidAmount), data.company.currency),
        href: "/dashboard/billing",
        status: "overdue",
      })),
    ...data.conversations
      .filter((item) => item.unreadCount > 0)
      .map((item) => ({
        id: item.id,
        title: item.subject,
        description: `${item.unreadCount} رسائل غير مقروءة`,
        href: item.clientId ? `/dashboard/inbox?client=${item.clientId}` : "/dashboard/inbox",
        status: "new",
      })),
  ];
  return (
    <Modal open={open} onClose={onClose} title="مركز الانتباه" description="تنبيهات مشتقة من بياناتك الحالية، وليست إشعارات وهمية.">
      <div className="p-4">
        {alerts.length ? (
          <div className="space-y-2">
            {alerts.map((alert) => (
              <Link
                key={`${alert.href}-${alert.id}`}
                href={alert.href}
                onClick={onClose}
                className="flex items-center gap-3 rounded-xl border border-line bg-surface p-3 transition hover:bg-[var(--surface-hover)]"
              >
                <span className="flex size-9 items-center justify-center rounded-xl bg-[var(--warning-bg)] text-[var(--warning)]">
                  <Bell size={15} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-bold text-ink">{alert.title}</span>
                  <span className="mt-1 block text-[10px] text-muted">{alert.description}</span>
                </span>
                <StatusBadge status={alert.status} />
              </Link>
            ))}
          </div>
        ) : (
          <EmptyState icon={<Bell />} title="لا تنبيهات عاجلة" description="كل المهام والرسائل والفواتير تحت السيطرة." />
        )}
        <div className="mt-4 flex items-center justify-center gap-2 border-t border-line pt-4 text-[10px] text-[#929b94]">
          <CircleHelp size={13} />
          يمكنك تشغيل فحص التذكيرات من صفحة الفوترة.
        </div>
      </div>
    </Modal>
  );
}
