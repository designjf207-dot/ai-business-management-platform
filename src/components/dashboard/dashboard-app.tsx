"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { useMemo, useState } from "react";
import { BarChart3, Bell, Bot, CalendarDays, ChevronDown, CircleHelp, FileText, LayoutDashboard, ListChecks, LogOut, Menu, MessageSquareText, Plus, ReceiptText, Search, Settings2, ShoppingBag, Sparkles, UsersRound, X } from "lucide-react";
import type { Section } from "@/lib/types";
import { Avatar, Badge, Button, EmptyState, Modal, StatusBadge } from "@/components/ui";
import { useWorkspace } from "./workspace-context";
import { Overview } from "./overview";
import { Inbox } from "./inbox";
import { Clients, Orders } from "./clients-orders";
import { Billing, Tasks } from "./billing-tasks";
import { Calendar } from "./calendar";
import { Reports } from "./reports";
import { Settings } from "./settings";
import { AssistantPanel } from "./assistant-panel";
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

export function DashboardApp({ section }: { section: Section }) {
  const { data, openForm, setAssistantOpen } = useWorkspace();
  const router = useRouter();
  const [mobileMenu, setMobileMenu] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [logoutLoading, setLogoutLoading] = useState(false);
  const unread = data.conversations.reduce((sum, item) => sum + item.unreadCount, 0);
  const urgent = data.tasks.filter((item) => item.status !== "done" && ["urgent", "high"].includes(item.priority)).length;
  const alertCount = unread + urgent;
  const current = section === "settings" ? { label: "الإعدادات" } : navigation.find((item) => item.key === section);

  async function logout() {
    setLogoutLoading(true);
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/login");
    router.refresh();
  }

  const sidebar = <div className="flex h-full flex-col bg-forest text-white"><div className="flex h-[74px] items-center gap-3 border-b border-white/[.08] px-5"><Link href="/" className="flex items-center gap-2.5 text-xl font-bold"><span className="flex size-9 items-center justify-center rounded-xl bg-lime text-forest"><Sparkles size={18} /></span>مُدير</Link><Badge className="mr-auto bg-white/[.08] text-[9px] text-white/50">BETA</Badge><button onClick={() => setMobileMenu(false)} className="rounded-lg p-2 text-white/60 hover:bg-white/10 lg:hidden"><X size={18} /></button></div><div className="px-5 pb-3 pt-5"><p className="mb-2 text-[9px] font-semibold tracking-wider text-white/35">مساحة العمل</p><div className="flex items-center gap-3 rounded-xl border border-white/[.08] bg-white/[.045] p-3"><Avatar name={data.company.name} className="bg-lime text-forest" /><div className="min-w-0"><p className="truncate text-xs font-bold">{data.company.legalName}</p><p className="mt-1 text-[9px] text-white/40">باقة {data.company.plan === "growth" ? "النمو" : "الانطلاق"}</p></div></div></div><nav className="thin-scrollbar flex-1 space-y-1 overflow-y-auto px-3 py-3">{navigation.map((item) => { const Icon = item.icon; const active = section === item.key; const count = item.key === "inbox" ? unread : item.key === "tasks" ? data.tasks.filter((task) => task.status !== "done").length : 0; return <Link key={item.key} href={item.key === "overview" ? "/dashboard" : `/dashboard/${item.key}`} onClick={() => setMobileMenu(false)} className={`relative flex items-center gap-3 rounded-xl px-3.5 py-3 text-[12px] font-medium transition ${active ? "bg-white/[.11] text-white" : "text-white/55 hover:bg-white/[.06] hover:text-white"}`}>{active && <motion.span layoutId="active-nav" className="absolute right-0 h-5 w-[3px] rounded-l-full bg-lime" />}<Icon size={17} strokeWidth={active ? 2.2 : 1.7} /><span className="flex-1">{item.label}</span>{count > 0 && <span className={`min-w-5 rounded-full px-1.5 py-0.5 text-center text-[9px] ${active ? "bg-lime text-forest" : "bg-white/10 text-white/60"}`}>{count}</span>}</Link>; })}</nav><div className="px-3 pb-3"><Link href="/dashboard/settings" onClick={() => setMobileMenu(false)} className={`flex items-center gap-3 rounded-xl px-3.5 py-3 text-[12px] transition ${section === "settings" ? "bg-white/[.11] text-white" : "text-white/55 hover:bg-white/[.06] hover:text-white"}`}><Settings2 size={17} />الإعدادات</Link><button onClick={() => setAssistantOpen(true)} className="mt-3 w-full rounded-2xl bg-lime p-3.5 text-right text-forest transition hover:bg-[#cfee70]"><div className="flex items-center gap-2 text-xs font-bold"><Bot size={17} />اسأل مُدير<Sparkles size={13} className="mr-auto" /></div><p className="mt-1.5 text-[10px] leading-5 opacity-65">لخّص، تابع، وأنشئ مهمة<br />بالعربية أو English أو بالصوت.</p></button><div className="mt-4 flex items-center gap-2 border-t border-white/[.08] px-2 pt-4"><Avatar name={data.user.name} className="size-8 bg-white/10 text-[10px] text-white" /><div className="min-w-0 flex-1"><p className="truncate text-[11px] font-semibold">{data.user.name}</p><p className="truncate text-[9px] text-white/35">{data.user.title}</p></div><button onClick={logout} disabled={logoutLoading} className="rounded-lg p-2 text-white/40 hover:bg-white/10 hover:text-white" title="تسجيل الخروج"><LogOut size={15} /></button></div></div></div>;

  return <div className="min-h-screen bg-canvas">
    <aside className="fixed inset-y-0 right-0 z-40 hidden w-[252px] lg:block">{sidebar}</aside>
    <AnimatePresence>{mobileMenu && <><motion.div className="fixed inset-0 z-50 bg-[#10251e]/45 backdrop-blur-sm lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setMobileMenu(false)} /><motion.aside className="fixed inset-y-0 right-0 z-[51] w-[280px] lg:hidden" initial={{ x: "100%" }} animate={{ x: 0 }} exit={{ x: "100%" }} transition={{ type: "spring", stiffness: 350, damping: 35 }}>{sidebar}</motion.aside></>}</AnimatePresence>
    <div className="lg:pr-[252px]">
      <header className="sticky top-0 z-30 flex h-[74px] items-center gap-3 border-b border-line bg-white/90 px-4 backdrop-blur-xl sm:px-6 lg:px-8"><button onClick={() => setMobileMenu(true)} className="rounded-xl p-2 text-[#69766d] hover:bg-[#edf1ec] lg:hidden"><Menu size={20} /></button><div className="hidden sm:block"><p className="text-[10px] text-[#909a92]">{data.company.name} /</p><p className="mt-0.5 text-xs font-bold">{current?.label}</p></div><button onClick={() => setSearchOpen(true)} className="mr-auto flex h-10 w-10 items-center justify-center rounded-xl border border-line text-[#8b958e] transition hover:bg-[#f5f7f3] sm:w-[260px] sm:justify-start sm:gap-2 sm:px-3 lg:w-[320px]"><Search size={16} /><span className="hidden text-xs sm:inline">ابحث في مساحة العمل...</span><kbd className="mr-auto hidden rounded-md border border-line bg-[#f5f7f3] px-1.5 py-0.5 text-[9px] text-[#99a29b] lg:inline">⌘ K</kbd></button><button onClick={() => setNotificationsOpen(true)} className="relative rounded-xl p-2.5 text-[#748078] transition hover:bg-[#edf1ec] hover:text-ink" aria-label="التنبيهات"><Bell size={18} />{alertCount > 0 && <span className="absolute right-1 top-1 flex size-4 items-center justify-center rounded-full border-2 border-white bg-[#bc5b45] text-[8px] text-white">{Math.min(alertCount, 9)}</span>}</button><div className="relative"><Button size="sm" onClick={() => setCreateOpen((value) => !value)}><Plus size={15} /><span className="hidden sm:inline">إنشاء</span><ChevronDown size={12} /></Button><AnimatePresence>{createOpen && <><button className="fixed inset-0 z-40 cursor-default" onClick={() => setCreateOpen(false)} aria-label="إغلاق" /><motion.div className="absolute left-0 top-12 z-50 w-52 rounded-2xl border border-line bg-white p-2 shadow-xl" initial={{ opacity: 0, y: -8, scale: .97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -5 }}>{([{ resource: "clients", label: "عميل جديد", icon: UsersRound }, { resource: "orders", label: "طلب جديد", icon: ShoppingBag }, { resource: "invoices", label: "فاتورة أو عرض سعر", icon: FileText }, { resource: "appointments", label: "موعد جديد", icon: CalendarDays }, { resource: "tasks", label: "مهمة جديدة", icon: ListChecks }] as const).map((item) => <button key={item.resource} onClick={() => { openForm(item.resource); setCreateOpen(false); }} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-right text-xs font-medium hover:bg-[#f0f4ed]"><item.icon size={15} className="text-[#718176]" />{item.label}</button>)}</motion.div></>}</AnimatePresence></div></header>
      <main className="mx-auto max-w-[1580px] p-4 sm:p-6 lg:p-8"><AnimatePresence mode="wait"><motion.div key={section} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: .22 }}>{section === "overview" && <Overview />}{section === "inbox" && <Inbox />}{section === "clients" && <Clients />}{section === "orders" && <Orders />}{section === "billing" && <Billing />}{section === "calendar" && <Calendar />}{section === "tasks" && <Tasks />}{section === "reports" && <Reports />}{section === "settings" && <Settings />}</motion.div></AnimatePresence></main>
    </div>
    <AssistantPanel />
    <GlobalSearch open={searchOpen} onClose={() => setSearchOpen(false)} />
    <Notifications open={notificationsOpen} onClose={() => setNotificationsOpen(false)} />
    <button onClick={() => setAssistantOpen(true)} className="fixed bottom-5 left-5 z-40 flex size-12 items-center justify-center rounded-2xl bg-lime text-forest shadow-lg transition hover:-translate-y-1 hover:shadow-xl lg:hidden" aria-label="فتح المساعد"><Bot size={22} /></button>
  </div>;
}

function GlobalSearch({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { data } = useWorkspace();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const results = useMemo(() => {
    if (!query.trim()) return [];
    const q = query.toLowerCase();
    return [
      ...data.clients.filter((item) => `${item.name} ${item.companyName}`.toLowerCase().includes(q)).map((item) => ({ id: item.id, title: item.companyName, subtitle: `عميل · ${item.name}`, href: "/dashboard/clients", icon: UsersRound })),
      ...data.orders.filter((item) => `${item.title} ${item.orderNumber}`.toLowerCase().includes(q)).map((item) => ({ id: item.id, title: item.title, subtitle: `طلب · ${item.orderNumber}`, href: "/dashboard/orders", icon: ShoppingBag })),
      ...data.invoices.filter((item) => item.documentNumber.toLowerCase().includes(q)).map((item) => ({ id: item.id, title: item.documentNumber, subtitle: `${item.kind === "quote" ? "عرض سعر" : "فاتورة"} · ${formatMoney(item.total, data.company.currency)}`, href: "/dashboard/billing", icon: ReceiptText })),
      ...data.conversations.filter((item) => item.subject.toLowerCase().includes(q)).map((item) => ({ id: item.id, title: item.subject, subtitle: "محادثة في صندوق الوارد", href: "/dashboard/inbox", icon: MessageSquareText })),
    ].slice(0, 10);
  }, [query, data]);
  return <Modal open={open} onClose={onClose} title="البحث الشامل" description="ابحث في العملاء والطلبات والمستندات والمحادثات."><div className="p-4"><div className="relative"><Search size={17} className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8f9991]" /><input autoFocus className="input py-3 pr-10" placeholder="اكتب اسماً أو رقم مستند..." value={query} onChange={(event) => setQuery(event.target.value)} /></div><div className="mt-3 max-h-96 overflow-y-auto">{query && !results.length ? <EmptyState title="لا نتائج" description="جرّب جزءاً آخر من الاسم أو رقم الطلب." /> : results.map((result) => <button key={`${result.href}-${result.id}`} onClick={() => { router.push(result.href); onClose(); setQuery(""); }} className="flex w-full items-center gap-3 rounded-xl p-3 text-right hover:bg-[#f1f5ee]"><span className="flex size-9 items-center justify-center rounded-xl bg-[#edf3eb] text-emerald"><result.icon size={16} /></span><span><span className="block text-xs font-bold">{result.title}</span><span className="mt-1 block text-[10px] text-[#879189]">{result.subtitle}</span></span></button>)}{!query && <div className="py-8 text-center text-xs leading-6 text-[#8b958e]">مثال: «ذوق» أو «ORD-1048» أو «INV-2086»</div>}</div></div></Modal>;
}

function Notifications({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { data } = useWorkspace();
  const alerts = [
    ...data.tasks.filter((item) => item.status !== "done" && ["urgent", "high"].includes(item.priority)).map((item) => ({ id: item.id, title: item.title, description: `${item.assignedTo} · ${relativeTime(item.dueAt)}`, href: "/dashboard/tasks", status: item.priority })),
    ...data.invoices.filter((item) => item.kind === "invoice" && item.status === "overdue").map((item) => ({ id: item.id, title: `فاتورة متأخرة ${item.documentNumber}`, description: formatMoney(Number(item.total) - Number(item.paidAmount), data.company.currency), href: "/dashboard/billing", status: "overdue" })),
    ...data.conversations.filter((item) => item.unreadCount > 0).map((item) => ({ id: item.id, title: item.subject, description: `${item.unreadCount} رسائل غير مقروءة`, href: "/dashboard/inbox", status: "new" })),
  ];
  return <Modal open={open} onClose={onClose} title="مركز الانتباه" description="تنبيهات مشتقة من بياناتك الحالية، وليست إشعارات وهمية."><div className="p-4">{alerts.length ? <div className="space-y-2">{alerts.map((alert) => <Link key={`${alert.href}-${alert.id}`} href={alert.href} onClick={onClose} className="flex items-center gap-3 rounded-xl border border-line p-3 transition hover:bg-[#f6f8f4]"><span className="flex size-9 items-center justify-center rounded-xl bg-[#fff3e8] text-[#a56c31]"><Bell size={15} /></span><span className="min-w-0 flex-1"><span className="block truncate text-xs font-bold">{alert.title}</span><span className="mt-1 block text-[10px] text-[#859087]">{alert.description}</span></span><StatusBadge status={alert.status} /></Link>)}</div> : <EmptyState icon={<Bell />} title="لا تنبيهات عاجلة" description="كل المهام والرسائل والفواتير تحت السيطرة." />}<div className="mt-4 flex items-center justify-center gap-2 border-t border-line pt-4 text-[10px] text-[#929b94]"><CircleHelp size={13} />يمكنك تشغيل فحص التذكيرات من صفحة الفوترة.</div></div></Modal>;
}
