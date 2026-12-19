"use client";

import { useMemo, useState } from "react";
import { BarChart3, CircleDollarSign, Download, FileCheck2, Percent, ShoppingBag, TrendingUp } from "lucide-react";
import { useWorkspace } from "./workspace-context";
import { MetricCard, ProgressBar, RevenueBars, SectionHeader } from "./shared";
import { Avatar, Badge, Button, EmptyState, StatusBadge } from "@/components/ui";
import { formatDate, formatMoney } from "@/lib/utils";
import { downloadCsv } from "@/lib/export";

export function Reports() {
  const { data, notify } = useWorkspace();
  const [range, setRange] = useState("365");
  const [now] = useState(() => Date.now());
  const { invoices, orders, clients, company } = data;
  const cutoff = range === "all" ? null : now - Number(range) * 86400000;
  const invoiceRows = useMemo(() => invoices.filter((item) => item.kind === "invoice" && (!cutoff || new Date(item.issueDate).getTime() >= cutoff)), [invoices, cutoff]);
  const orderRows = useMemo(() => orders.filter((item) => !cutoff || new Date(item.createdAt).getTime() >= cutoff), [orders, cutoff]);
  const collected = invoiceRows.reduce((sum, item) => sum + Number(item.paidAmount), 0);
  const issued = invoiceRows.filter((item) => item.status !== "draft").reduce((sum, item) => sum + Number(item.total), 0);
  const outstanding = invoiceRows.filter((item) => !["paid", "draft", "cancelled"].includes(item.status)).reduce((sum, item) => sum + Math.max(0, Number(item.total) - Number(item.paidAmount)), 0);
  const activeOrders = orderRows.filter((item) => !["completed", "cancelled"].includes(item.status));
  const monthly = buildMonthly(invoiceRows);
  const channels = Object.entries(orderRows.reduce<Record<string, { count: number; total: number }>>((result, order) => { result[order.channel] ||= { count: 0, total: 0 }; result[order.channel].count += 1; result[order.channel].total += Number(order.amount); return result; }, {})).sort((a, b) => b[1].total - a[1].total);
  const topClients = clients.map((client) => ({ client, value: invoiceRows.filter((item) => item.clientId === client.id).reduce((sum, item) => sum + Number(item.paidAmount), 0), orders: orderRows.filter((item) => item.clientId === client.id).length })).sort((a, b) => b.value - a.value).slice(0, 5);
  const aging = [
    { label: "ضمن الموعد", test: (days: number) => days <= 0 },
    { label: "1–30 يوم", test: (days: number) => days > 0 && days <= 30 },
    { label: "31–60 يوم", test: (days: number) => days > 30 && days <= 60 },
    { label: "أكثر من 60", test: (days: number) => days > 60 },
  ].map((bucket) => ({ ...bucket, rows: invoiceRows.filter((item) => !["paid", "draft", "cancelled"].includes(item.status) && bucket.test(Math.floor((Date.now() - new Date(item.dueDate).getTime()) / 86400000))) }));

  function exportReport() {
    downloadCsv(`mudir-report-${new Date().toISOString().slice(0, 10)}.csv`, [["المستند", "العميل", "الإصدار", "الاستحقاق", "الحالة", "الإجمالي", "المحصل", "المتبقي"], ...invoiceRows.map((item) => [item.documentNumber, clients.find((client) => client.id === item.clientId)?.companyName, formatDate(item.issueDate), formatDate(item.dueDate), item.status, item.total, item.paidAmount, Number(item.total) - Number(item.paidAmount)])]);
    notify("تم تصدير التقرير بصيغة CSV");
  }

  return <div>
    <SectionHeader eyebrow="قرارات مبنية على بياناتك" title="تقارير أداء الشركة" description="كل رقم هنا محسوب من الطلبات والفواتير المحفوظة. غيّر الفترة أو صدّر التفاصيل للمحاسبة." action={<><select className="input w-auto" value={range} onChange={(event) => setRange(event.target.value)} aria-label="فترة التقرير"><option value="30">آخر 30 يوماً</option><option value="90">آخر 90 يوماً</option><option value="365">آخر 12 شهراً</option><option value="all">كل الفترات</option></select><Button variant="secondary" onClick={exportReport}><Download size={16} />تصدير CSV</Button></>} />
    <div className="mb-5 grid grid-cols-2 gap-3 xl:grid-cols-4"><MetricCard label="المدفوعات المحصلة" value={formatMoney(collected, company.currency)} note="المبالغ المسجلة على الفواتير" icon={<CircleDollarSign size={20} />} /><MetricCard label="قيمة الفواتير المصدرة" value={formatMoney(issued, company.currency)} note={`${invoiceRows.filter((item) => item.status !== "draft").length} فواتير خارج المسودات`} icon={<FileCheck2 size={20} />} /><MetricCard label="معدل التحصيل" value={`${issued ? Math.round((collected / issued) * 100) : 0}%`} note={`${formatMoney(outstanding, company.currency)} ما زال مستحقاً`} icon={<Percent size={20} />} /><MetricCard label="متوسط قيمة الطلب" value={formatMoney(orderRows.length ? orderRows.reduce((sum, item) => sum + Number(item.amount), 0) / orderRows.length : 0, company.currency)} note={`${activeOrders.length} طلبات نشطة في الفترة`} icon={<ShoppingBag size={20} />} /></div>
    {invoiceRows.length || orderRows.length ? <>
      <div className="mb-5 grid gap-5 xl:grid-cols-[1.45fr_1fr]"><section className="panel p-5 sm:p-6"><div className="mb-6 flex items-start justify-between"><div><h3 className="text-sm font-bold">اتجاه التحصيل</h3><p className="mt-1 text-xs text-[#859087]">آخر ستة أشهر، من المدفوعات المسجلة</p></div><Badge tone="green"><TrendingUp size={12} />مباشر من الفواتير</Badge></div><RevenueBars values={monthly.values} labels={monthly.labels} currency={company.currency} /></section><section className="panel p-5 sm:p-6"><h3 className="text-sm font-bold">توزيع الطلبات</h3><p className="mt-1 text-xs text-[#859087]">{orderRows.length} طلبات في الفترة المحددة</p><div className="mt-5 space-y-4">{[{ status: "new", label: "جديدة", color: "bg-[#6d9bb2]" }, { status: "confirmed", label: "مؤكدة", color: "bg-[#887aa5]" }, { status: "in_progress", label: "قيد التنفيذ", color: "bg-[#c99b45]" }, { status: "completed", label: "مكتملة", color: "bg-[#4d9570]" }, { status: "cancelled", label: "ملغاة", color: "bg-[#a8afa9]" }].map((row) => { const count = orderRows.filter((item) => item.status === row.status).length; return <div key={row.status}><div className="mb-2 flex items-center justify-between text-xs"><span className="font-medium">{row.label}</span><span className="text-[#7e8981]">{count} · {orderRows.length ? Math.round(count / orderRows.length * 100) : 0}%</span></div><ProgressBar value={orderRows.length ? count / orderRows.length * 100 : 0} color={row.color} /></div>; })}</div></section></div>
      <div className="mb-5 grid gap-5 xl:grid-cols-2"><section className="panel p-5 sm:p-6"><div className="mb-5 flex items-center justify-between"><div><h3 className="text-sm font-bold">أفضل العملاء بالتحصيل</h3><p className="mt-1 text-xs text-[#859087]">القيمة المدفوعة وعدد الطلبات</p></div><BarChart3 size={18} className="text-[#8c978e]" /></div>{topClients.length ? <div className="space-y-4">{topClients.map(({ client, value, orders: count }, index) => <div key={client.id} className="flex items-center gap-3"><span className="w-4 text-xs font-bold text-[#a0a8a1]">{index + 1}</span><Avatar name={client.companyName} /><div className="min-w-0 flex-1"><div className="flex justify-between gap-3"><p className="truncate text-[13px] font-semibold">{client.companyName}</p><p className="shrink-0 text-xs font-bold">{formatMoney(value, company.currency)}</p></div><div className="mt-2 flex items-center gap-2"><ProgressBar value={topClients[0]?.value ? value / topClients[0].value * 100 : 0} /><span className="shrink-0 text-[10px] text-[#8d968f]">{count} طلبات</span></div></div></div>)}</div> : <EmptyState title="لا توجد بيانات عملاء" description="ستظهر المقارنة بعد تسجيل الفواتير والمدفوعات." />}</section><section className="panel p-5 sm:p-6"><h3 className="text-sm font-bold">أداء قنوات البيع</h3><p className="mt-1 text-xs text-[#859087]">قيمة الطلبات حسب مصدر وصولها</p><div className="mt-5 space-y-4">{channels.length ? channels.map(([channel, stats]) => <div key={channel}><div className="mb-2 flex items-center justify-between"><span className="text-xs font-semibold">{channelName(channel)} <span className="mr-1 font-normal text-[#939c95]">({stats.count})</span></span><span className="text-xs font-bold">{formatMoney(stats.total, company.currency)}</span></div><ProgressBar value={channels[0] ? stats.total / channels[0][1].total * 100 : 0} color="bg-[#668c75]" /></div>) : <EmptyState title="لا توجد قنوات بعد" description="اربط كل طلب بقناة وصوله لقياس أدائها." />}</div></section></div>
      <section className="panel overflow-hidden"><div className="border-b border-line px-5 py-4 sm:px-6"><h3 className="text-sm font-bold">أعمار المبالغ المستحقة</h3><p className="mt-1 text-xs text-[#859087]">يساعدك على تحديد أولوية التحصيل حسب مدة التأخر</p></div><div className="grid sm:grid-cols-4">{aging.map((bucket) => { const total = bucket.rows.reduce((sum, item) => sum + Number(item.total) - Number(item.paidAmount), 0); return <div key={bucket.label} className="border-b border-line p-5 last:border-b-0 sm:border-b-0 sm:border-l sm:last:border-l-0"><div className="flex items-center justify-between"><p className="text-xs font-semibold text-[#748078]">{bucket.label}</p><Badge tone={bucket.label === "ضمن الموعد" ? "green" : bucket.label === "1–30 يوم" ? "amber" : "red"}>{bucket.rows.length}</Badge></div><p className="mt-3 text-xl font-bold">{formatMoney(total, company.currency)}</p>{bucket.rows.slice(0, 2).map((item) => <div key={item.id} className="mt-3 flex items-center justify-between gap-2 text-[11px]"><span className="truncate text-[#7d8880]">{clients.find((client) => client.id === item.clientId)?.companyName}</span><StatusBadge status={item.status} /></div>)}</div>; })}</div></section>
    </> : <div className="panel"><EmptyState icon={<BarChart3 />} title="التقرير ينتظر أول بياناته" description="لا توجد فواتير أو طلبات في الفترة المحددة. وسّع الفترة أو أنشئ مستندات لتظهر التحليلات." /></div>}
  </div>;
}

function buildMonthly(rows: ReturnType<typeof useWorkspace>["data"]["invoices"]) {
  const values: number[] = []; const labels: string[] = []; const now = new Date();
  for (let offset = 5; offset >= 0; offset -= 1) { const date = new Date(now.getFullYear(), now.getMonth() - offset, 1); values.push(rows.filter((item) => { const issued = new Date(item.issueDate); return issued.getMonth() === date.getMonth() && issued.getFullYear() === date.getFullYear(); }).reduce((sum, item) => sum + Number(item.paidAmount), 0)); labels.push(new Intl.DateTimeFormat("ar", { month: "short" }).format(date)); }
  return { values, labels };
}
function channelName(value: string) { return ({ whatsapp: "واتساب", email: "البريد الإلكتروني", instagram: "إنستغرام", web: "الموقع", phone: "الهاتف" } as Record<string, string>)[value] || value; }
