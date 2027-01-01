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
  Brain,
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
  Target,
  UsersRound,
  Wallet,
  Wrench,
  X,
  Zap,
} from "lucide-react";
import type { Section } from "@/lib/types";
import { Avatar, Badge, Button, EmptyState, Modal, StatusBadge } from "@/components/ui";
import { useTheme } from "@/components/theme-provider";
import { useLocale, type DictKey } from "@/components/locale-provider";
import { useWorkspace } from "./workspace-context";
import { Overview } from "./overview";
import { Inbox } from "./inbox";
import { Clients, Orders } from "./clients-orders";
import { Billing, Tasks } from "./billing-tasks";
import { Calendar } from "./calendar";
import { Reports } from "./reports";
import { Settings } from "./settings";
import { MyDay } from "./my-day";
import { Finance } from "./finance";
import { Pipeline } from "./pipeline";
import { IntelligenceHub } from "./intelligence";
import { AutomationHub } from "./automation-hub";
import { ToolsHub } from "./tools-hub";
import { AssistantPanel } from "./assistant-panel";
import { OnboardingModal } from "./onboarding-modal";
import { formatMoney, relativeTime } from "@/lib/utils";

const navGroups: Array<{ labelKey: DictKey; keys: Section[] }> = [
  { labelKey: "groupCommand", keys: ["overview", "my-day", "tasks", "calendar"] },
  { labelKey: "groupSales", keys: ["inbox", "clients", "pipeline", "orders"] },
  { labelKey: "groupFinance", keys: ["billing", "finance", "reports"] },
  { labelKey: "groupAi", keys: ["intelligence", "automation", "tools"] },
];

const navigation: Array<{ key: Section; label: string; icon: typeof LayoutDashboard }> = [
  { key: "overview", label: "نظرة اليوم", icon: LayoutDashboard },
  { key: "my-day", label: "يومي (My Day)", icon: Sun },
  { key: "inbox", label: "صندوق الوارد", icon: MessageSquareText },
  { key: "clients", label: "العملاء", icon: UsersRound },
  { key: "pipeline", label: "مسار الصفقات", icon: Target },
  { key: "orders", label: "الطلبات والمبيعات", icon: ShoppingBag },
  { key: "billing", label: "الفواتير والعروض", icon: ReceiptText },
  { key: "finance", label: "المالية والربحية", icon: Wallet },
  { key: "calendar", label: "المواعيد الموحدة", icon: CalendarDays },
  { key: "tasks", label: "المهام", icon: ListChecks },
  { key: "reports", label: "التقارير", icon: BarChart3 },
  { key: "intelligence", label: "الذكاء والرادار", icon: Brain },
  { key: "automation", label: "الأتمتة والوكلاء", icon: Zap },
  { key: "tools", label: "الأدوات والفريق", icon: Wrench },
];

export function DashboardApp({ section, children }: { section: Section; children?: ReactNode }) {
  const { data, setData, openForm, setAssistantOpen } = useWorkspace();
  const { resolved, toggle } = useTheme();
  const { locale, dir, toggleLocale, t } = useLocale();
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
  const currentLabel =
    section === "settings" ? t("nav_settings") : t(`nav_${section}` as DictKey);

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
          {t("brand")}
        </Link>
        <Badge className={`${dir === "rtl" ? "mr-auto" : "ml-auto"} bg-white/[.08] px-2 py-0.5 text-[9px] text-white/55`}>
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

      <nav className="thin-scrollbar flex-1 space-y-3 overflow-y-auto px-3 py-2">
        {navGroups.map((group) => (
          <div key={group.labelKey} className="space-y-0.5">
            <p className="px-3 pb-1 pt-1 text-[9px] font-bold tracking-wide text-white/35">
              {t(group.labelKey)}
            </p>
            {group.keys
              .map((key) => navigation.find((item) => item.key === key))
              .filter((item): item is (typeof navigation)[number] => Boolean(item))
              .map((item) => {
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
                    {active && (
                      <motion.span
                        layoutId="active-nav"
                        className={`absolute h-4 w-[3px] bg-lime ${dir === "rtl" ? "right-0 rounded-l-full" : "left-0 rounded-r-full"}`}
                      />
                    )}
                    <Icon size={16} strokeWidth={active ? 2.2 : 1.75} />
                    <span className="flex-1">{t(`nav_${item.key}` as DictKey)}</span>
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
          </div>
        ))}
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
          <span className="flex-1">{t("settings")}</span>
          <span
            className={`size-2 rounded-full ${
              data.integrations.whatsapp ? "bg-lime" : "bg-white/25"
            }`}
            title={data.integrations.whatsapp ? "واتساب متصل" : "واتساب غير مربوط"}
          />
        </Link>

        <button
          onClick={() => setAssistantOpen(true)}
          className={`group w-full rounded-xl bg-lime px-3 py-2.5 text-[#103C35] shadow-[0_6px_20px_rgba(200,241,105,0.16)] transition hover:bg-[var(--lime-hover)] ${dir === "rtl" ? "text-right" : "text-left"}`}
        >
          <div className="flex items-center gap-2 text-xs font-bold">
            <Bot size={16} />
            {t("askMudeer")}
            <Sparkles size={12} className={`${dir === "rtl" ? "mr-auto" : "ml-auto"} transition group-hover:rotate-12`} />
          </div>
          <p className="mt-0.5 text-[10px] opacity-75">
            {t("askMudeerSub")}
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
      <aside className={`fixed inset-y-0 z-40 hidden w-[244px] lg:block ${dir === "rtl" ? "right-0" : "left-0"}`}>
        {sidebar}
      </aside>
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
              className={`fixed inset-y-0 z-[51] w-[272px] lg:hidden ${dir === "rtl" ? "right-0" : "left-0"}`}
              initial={{ x: dir === "rtl" ? "100%" : "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: dir === "rtl" ? "100%" : "-100%" }}
              transition={{ type: "spring", stiffness: 350, damping: 35 }}
            >
              {sidebar}
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      <div className={dir === "rtl" ? "lg:pr-[244px]" : "lg:pl-[244px]"}>
        <header className="sticky top-0 z-30 flex h-[64px] items-center gap-2.5 border-b border-line bg-surface/92 px-4 backdrop-blur-xl sm:gap-3 sm:px-6 lg:px-8">
          <button
            onClick={() => setMobileMenu(true)}
            className="rounded-xl p-2 text-muted hover:bg-[var(--surface-subtle)] hover:text-ink lg:hidden"
            aria-label="فتح القائمة"
          >
            <Menu size={20} />
          </button>
          <div className="hidden sm:block">
            <p className="text-[10px] text-muted">{data.company.name} /</p>
            <p className="mt-0.5 text-xs font-bold text-ink">{currentLabel}</p>
          </div>
          <button
            onClick={() => setSearchOpen(true)}
            className={`${dir === "rtl" ? "mr-auto" : "ml-auto"} flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-surface text-muted transition hover:border-[var(--line-strong)] hover:bg-[var(--surface-subtle)] sm:w-[240px] sm:justify-start sm:gap-2 sm:px-3 lg:w-[290px]`}
          >
            <Search size={15} />
            <span className="hidden text-xs sm:inline">{t("searchPlaceholder")}</span>
            <kbd className={`${dir === "rtl" ? "mr-auto" : "ml-auto"} hidden rounded-md border border-line bg-[var(--surface-subtle)] px-1.5 py-0.5 text-[9px] text-muted lg:inline`}>
              ⌘ K
            </kbd>
          </button>
          <button
            onClick={toggleLocale}
            className="inline-flex h-9 items-center justify-center rounded-xl border border-line bg-surface px-2.5 text-[11px] font-bold text-ink transition hover:bg-[var(--surface-subtle)]"
            title={t("langTitle")}
            aria-label={t("langTitle")}
            data-locale={locale}
          >
            {t("langToggle")}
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
            aria-label={t("notifications")}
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
              <span className="hidden sm:inline">{t("create")}</span>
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
                  {section === "my-day" && <MyDay />}
                  {section === "inbox" && <Suspense fallback={null}><Inbox /></Suspense>}
                  {section === "clients" && <Clients />}
                  {section === "pipeline" && <Pipeline />}
                  {section === "orders" && <Orders />}
                  {section === "billing" && <Billing />}
                  {section === "finance" && <Finance />}
                  {section === "calendar" && <Calendar />}
                  {section === "tasks" && <Tasks />}
                  {section === "reports" && <Reports />}
                  {section === "intelligence" && <IntelligenceHub />}
                  {section === "automation" && <AutomationHub />}
                  {section === "tools" && <ToolsHub />}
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
  const { openForm, setAssistantOpen } = useWorkspace();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<Array<{ id: string; group: string; title: string; subtitle: string; href: string }>>([]);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    if (!open || query.trim().length < 2) {
      Promise.resolve().then(() => setHits([]));
      return;
    }
    const timer = window.setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(query.trim())}`, { cache: "no-store" });
        if (res.ok) {
          const json = await res.json();
          setHits(json.hits || []);
        }
      } finally {
        setSearching(false);
      }
    }, 180);
    return () => window.clearTimeout(timer);
  }, [open, query]);

  const quickActions = [
    { label: "إضافة عميل جديد", action: () => openForm("clients"), icon: UsersRound },
    { label: "إنشاء فاتورة أو عرض سعر", action: () => openForm("invoices"), icon: ReceiptText },
    { label: "إنشاء مهمة جديدة", action: () => openForm("tasks"), icon: ListChecks },
    { label: "فتح المساعد التنفيذي", action: () => setAssistantOpen(true), icon: Bot },
    { label: "فتح يومي (My Day)", action: () => router.push("/dashboard/my-day"), icon: Sun },
    { label: "فتح الذكاء والرادار", action: () => router.push("/dashboard/intelligence"), icon: Brain },
    { label: "فتح المالية والربحية", action: () => router.push("/dashboard/finance"), icon: Wallet },
    { label: "فتح مسار الصفقات", action: () => router.push("/dashboard/pipeline"), icon: Target },
  ];

  return (
    <Modal open={open} onClose={onClose} title="مركز الأوامر والبحث الشامل" description="ابحث في 10 أقسام أو نفّذ أي إجراء فوراً (⌘K).">
      <div className="p-4">
        <div className="relative">
          <Search size={17} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted" />
          <input
            autoFocus
            className="input py-3 pr-10"
            placeholder="ابحث بالاسم أو الهاتف أو الرسالة أو رقم المستند..."
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
        <div className="mt-3 max-h-96 overflow-y-auto">
          {query.trim().length >= 2 ? (
            searching ? (
              <p className="py-6 text-center text-xs text-muted">جارٍ البحث في كل مساحة العمل...</p>
            ) : !hits.length ? (
              <EmptyState title="لا نتائج مطابقة" description="جرّب كلمة أو جزءاً من رقم الهاتف أو المستند." />
            ) : (
              hits.map((result) => (
                <button
                  key={`${result.group}-${result.id}`}
                  onClick={() => {
                    router.push(result.href);
                    onClose();
                    setQuery("");
                  }}
                  className="flex w-full items-center justify-between gap-3 rounded-xl p-3 text-right transition hover:bg-[var(--surface-subtle)]"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-xs font-bold text-ink">{result.title}</span>
                    <span className="mt-0.5 block truncate text-[10px] text-muted">{result.subtitle}</span>
                  </span>
                  <Badge tone="gray">{result.group}</Badge>
                </button>
              ))
            )
          ) : (
            <div>
              <p className="mb-2 px-1 text-[11px] font-bold text-muted">إجراءات سريعة</p>
              <div className="grid gap-1.5 sm:grid-cols-2">
                {quickActions.map((qa) => (
                  <button
                    key={qa.label}
                    onClick={() => {
                      qa.action();
                      onClose();
                    }}
                    className="flex items-center gap-2.5 rounded-xl border border-line p-2.5 text-right text-xs font-semibold text-ink transition hover:border-emerald/40 hover:bg-[var(--success-bg)]"
                  >
                    <qa.icon size={15} className="text-emerald" />
                    {qa.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}

function Notifications({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [items, setItems] = useState<Array<{ id: string; kind: string; title: string; body: string; href: string; readAt: string | null; createdAt: string }>>([]);

  useEffect(() => {
    if (!open) return;
    void fetch("/api/notifications", { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => setItems(j.notifications || []))
      .catch(() => undefined);
  }, [open]);

  async function act(id: string | undefined, action: "read" | "handle" | "snooze" | "read_all") {
    await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, action }),
    });
    const res = await fetch("/api/notifications", { cache: "no-store" });
    if (res.ok) setItems((await res.json()).notifications || []);
  }

  const kindLabel = (k: string) =>
    k === "urgent" ? "عاجل" : k === "important" ? "مهم" : k === "recommendation" ? "توصية ذكية" : k === "reminder" ? "تذكير" : "معلوماتي";
  const kindTone = (k: string) =>
    k === "urgent" ? "red" : k === "important" ? "amber" : k === "recommendation" ? "lime" : "green";

  return (
    <Modal open={open} onClose={onClose} title="مركز الإشعارات الذكي" description="تنبيهات مجمّعة بدون تكرار، مرتبة حسب الأهمية وقابلة للتحويل المباشر لإجراء.">
      <div className="p-4">
        {items.length > 0 && (
          <div className="mb-3 flex justify-end">
            <Button size="sm" variant="ghost" onClick={() => act(undefined, "read_all")}>
              تعليم الكل كمقروء
            </Button>
          </div>
        )}
        {items.length ? (
          <div className="space-y-2">
            {items.map((alert) => (
              <div
                key={alert.id}
                className={`rounded-xl border border-line p-3 transition ${alert.readAt ? "bg-surface/60 opacity-80" : "bg-surface"}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <Link href={alert.href} onClick={onClose} className="min-w-0 flex-1">
                    <span className="block text-xs font-bold text-ink hover:text-emerald">{alert.title}</span>
                    <span className="mt-1 block text-[11px] leading-5 text-muted">{alert.body}</span>
                  </Link>
                  <Badge tone={kindTone(alert.kind)}>{kindLabel(alert.kind)}</Badge>
                </div>
                <div className="mt-2 flex items-center justify-between text-[10px] text-muted">
                  <span>{relativeTime(alert.createdAt)}</span>
                  <div className="flex gap-2">
                    <button onClick={() => act(alert.id, "snooze")} className="hover:text-ink">
                      تأجيل 4 س
                    </button>
                    <button onClick={() => act(alert.id, "handle")} className="font-semibold text-emerald hover:underline">
                      تم التعامل
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState icon={<Bell />} title="لا تنبيهات عاجلة" description="كل المهام والرسائل والفواتير تحت السيطرة." />
        )}
        <div className="mt-4 flex items-center justify-center gap-2 border-t border-line pt-4 text-[10px] text-muted">
          <CircleHelp size={13} />
          يتم تجميع التنبيهات المتشابهة ومنع تكرارها تلقائياً يومياً.
        </div>
      </div>
    </Modal>
  );
}
