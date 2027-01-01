"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, CalendarDays, ChevronLeft, ChevronRight, Clock3, List, MapPin, Plus, UserRound } from "lucide-react";
import { useWorkspace, type AnyRecord } from "./workspace-context";
import { Avatar, Badge, Button, EmptyState, StatusBadge } from "@/components/ui";
import { SectionHeader } from "./shared";
import { RecordActions } from "./record-actions";
import { formatDate } from "@/lib/utils";
import type { Appointment } from "@/lib/types";

export function Calendar() {
  const { data, openForm, save } = useWorkspace();
  const [weekOffset, setWeekOffset] = useState(0);
  const [view, setView] = useState<"week" | "list">("week");
  const [staff, setStaff] = useState("all");
  const [showUnified, setShowUnified] = useState(true);
  const start = useMemo(() => startOfWeek(new Date(), weekOffset), [weekOffset]);
  const days = Array.from({ length: 7 }, (_, index) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + index));
  const staffNames = Array.from(new Set(data.appointments.map((item) => item.staffName)));
  const rows = data.appointments.filter((item) => staff === "all" || item.staffName === staff);
  const conflicts = findConflicts(rows);
  const extraItemsForDay = (day: Date) => {
    if (!showUnified) return [];
    const ds = day.toDateString();
    return [
      ...data.tasks.filter((t) => t.status !== "done" && new Date(t.dueAt).toDateString() === ds).map((t) => ({ id: `t-${t.id}`, label: `مهمة: ${t.title}`, tone: "amber" as const })),
      ...data.orders.filter((o) => o.dueDate && !["completed", "cancelled"].includes(o.status) && new Date(o.dueDate).toDateString() === ds).map((o) => ({ id: `o-${o.id}`, label: `تسليم: ${o.orderNumber}`, tone: "blue" as const })),
      ...data.invoices.filter((i) => i.kind === "invoice" && !["paid", "draft", "cancelled"].includes(i.status) && new Date(i.dueDate).toDateString() === ds).map((i) => ({ id: `i-${i.id}`, label: `تحصيل: ${i.documentNumber}`, tone: "red" as const })),
    ];
  };

  function createForDay(day: Date) {
    const startsAt = new Date(day); startsAt.setHours(10, 0, 0, 0);
    const endsAt = new Date(day); endsAt.setHours(11, 0, 0, 0);
    openForm("appointments", undefined, { startsAt, endsAt });
  }

  return <div>
    <SectionHeader title="المواعيد وجدول الفريق" description="أسبوع واضح لكل موعد ومسؤول وعميل، مع تنبيه عند حجز الموظف في وقتين متداخلين." action={<><div className="flex rounded-xl border border-line bg-white p-1"><button onClick={() => setView("week")} className={`rounded-lg p-2 ${view === "week" ? "bg-[#eaf0e8] text-emerald" : "text-muted"}`} aria-label="أسبوع"><CalendarDays size={16} /></button><button onClick={() => setView("list")} className={`rounded-lg p-2 ${view === "list" ? "bg-[#eaf0e8] text-emerald" : "text-muted"}`} aria-label="قائمة"><List size={16} /></button></div><Button onClick={() => openForm("appointments")}><Plus size={16} />موعد جديد</Button></>} />
    {conflicts.length > 0 && <div className="mb-4 flex items-start gap-3 rounded-2xl border border-[#eed7c8] bg-[#fff7ef] p-4 text-[#9a623a]"><AlertTriangle size={18} className="mt-0.5 shrink-0" /><div><p className="text-xs font-bold">يوجد {conflicts.length} تداخل في جدول الفريق</p><p className="mt-1 text-[11px] leading-5">راجع «{conflicts[0][0].title}» و«{conflicts[0][1].title}» المسندين إلى {conflicts[0][0].staffName}. يمكنك تعديل الوقت أو إعادة الإسناد.</p></div></div>}
    <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center"><div className="flex items-center gap-2"><Button variant="secondary" size="sm" onClick={() => setWeekOffset((value) => value - 1)} aria-label="الأسبوع السابق"><ChevronRight size={16} /></Button><Button variant="secondary" size="sm" onClick={() => setWeekOffset(0)}>اليوم</Button><Button variant="secondary" size="sm" onClick={() => setWeekOffset((value) => value + 1)} aria-label="الأسبوع التالي"><ChevronLeft size={16} /></Button><p className="mr-2 text-sm font-bold">{new Intl.DateTimeFormat("ar-SA", { month: "long", year: "numeric" }).format(start)}</p></div><div className="flex items-center gap-3"><label className="flex items-center gap-1.5 text-xs font-semibold text-muted"><input type="checkbox" checked={showUnified} onChange={(e) => setShowUnified(e.target.checked)} />عرض المهام والتسليم والتحصيل</label><select className="input sm:w-48" value={staff} onChange={(event) => setStaff(event.target.value)}><option value="all">كل أعضاء الفريق</option>{staffNames.map((name) => <option key={name}>{name}</option>)}</select></div></div>
    {view === "week" ? <div className="no-scrollbar overflow-x-auto pb-2"><div className="grid min-w-[980px] grid-cols-7 overflow-hidden rounded-[20px] border border-line bg-white">{days.map((day, index) => { const items = rows.filter((item) => new Date(item.startsAt).toDateString() === day.toDateString()); const extras = extraItemsForDay(day); const today = day.toDateString() === new Date().toDateString(); return <div key={day.toISOString()} className="min-h-[500px] border-l border-line last:border-l-0"><button onClick={() => createForDay(day)} className={`w-full border-b border-line px-3 py-4 text-center transition hover:bg-[#f3f7f0] ${today ? "bg-[#edf4e8]" : "bg-[var(--surface-subtle)]"}`}><p className="text-[10px] text-muted">{new Intl.DateTimeFormat("ar", { weekday: "short" }).format(day)}</p><span className={`mt-1 inline-flex size-8 items-center justify-center rounded-full text-sm font-bold ${today ? "bg-forest text-white" : ""}`}>{day.getDate()}</span><span className="mt-1 block text-[9px] text-[#a0a9a1]">+ إضافة</span></button><div className="space-y-2 p-2">{items.map((item) => <AppointmentCard key={item.id} item={item} conflict={conflicts.some((pair) => pair.some((appointment) => appointment.id === item.id))} />)}{extras.map((ex) => <div key={ex.id} className="truncate rounded-lg border border-line bg-[var(--surface-subtle)] px-2 py-1 text-[10px] font-semibold text-ink">{ex.label}</div>)}</div>{index === 6 && <span />}</div>; })}</div></div> : <section className="panel overflow-hidden">{rows.length ? <div className="divide-y divide-line">{rows.map((item) => <div key={item.id} className="flex flex-col gap-4 p-4 hover:bg-[var(--surface-subtle)] sm:flex-row sm:items-center sm:px-5"><div className="flex w-28 shrink-0 items-center gap-3"><div className="text-center"><p className="text-lg font-bold">{new Date(item.startsAt).getDate()}</p><p className="text-[10px] text-muted">{new Intl.DateTimeFormat("ar", { month: "short" }).format(new Date(item.startsAt))}</p></div><div className="h-8 w-px bg-line" /><p className="text-xs font-semibold">{new Intl.DateTimeFormat("ar-SA", { hour: "numeric", minute: "2-digit" }).format(new Date(item.startsAt))}</p></div><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><p className="text-sm font-bold">{item.title}</p><StatusBadge status={item.status} />{conflicts.some((pair) => pair.some((appointment) => appointment.id === item.id)) && <Badge tone="red">تداخل</Badge>}</div><p className="mt-1.5 text-[11px] text-[#839087]">{data.clients.find((client) => client.id === item.clientId)?.companyName || "دون عميل"} · {item.location}</p></div><div className="flex items-center gap-2"><Avatar name={item.staffName} className="size-8 text-[10px]" /><span className="text-xs text-[#6f7c72]">{item.staffName}</span></div><select className="input w-auto py-1.5 text-xs" value={item.status} onChange={(event) => save("appointments", { status: event.target.value }, item.id).catch(() => undefined)}><option value="scheduled">مجدول</option><option value="completed">مكتمل</option><option value="cancelled">ملغي</option></select><RecordActions resource="appointments" record={item as unknown as AnyRecord} compact /></div>)}</div> : <EmptyState icon={<CalendarDays />} title="لا مواعيد" description="أضف أول موعد وحدد العميل والموظف والمكان." action={<Button onClick={() => openForm("appointments")}>موعد جديد</Button>} />}</section>}
  </div>;
}

function AppointmentCard({ item, conflict }: { item: Appointment; conflict: boolean }) {
  const { data } = useWorkspace();
  const cancelled = item.status === "cancelled";
  return <article className={`group rounded-xl border p-3 transition hover:shadow-sm ${conflict ? "border-[#e8bca9] bg-[#fff6f0]" : "border-line bg-white"} ${cancelled ? "opacity-50" : ""}`}><div className="flex items-center justify-between gap-1"><span className="text-[10px] font-bold text-emerald">{new Intl.DateTimeFormat("ar-SA", { hour: "numeric", minute: "2-digit" }).format(new Date(item.startsAt))}</span><div className="opacity-0 transition group-hover:opacity-100"><RecordActions resource="appointments" record={item as unknown as AnyRecord} compact /></div></div><p className={`mt-1.5 text-[11px] font-bold leading-5 ${cancelled ? "line-through" : ""}`}>{item.title}</p><p className="mt-1 truncate text-[9px] text-muted">{data.clients.find((client) => client.id === item.clientId)?.companyName || "دون عميل"}</p><div className="mt-2 flex items-center gap-1 text-[9px] text-muted"><UserRound size={10} />{item.staffName}</div><div className="mt-1 flex items-center gap-1 truncate text-[9px] text-[#929b94]"><MapPin size={10} />{item.location}</div>{conflict && <Badge tone="red" className="mt-2 px-1.5 py-0.5 text-[8px]"><AlertTriangle size={8} />تداخل</Badge>}</article>;
}

function startOfWeek(date: Date, offset: number) {
  const result = new Date(date.getFullYear(), date.getMonth(), date.getDate() + offset * 7);
  result.setDate(result.getDate() - ((result.getDay() + 1) % 7));
  result.setHours(0, 0, 0, 0);
  return result;
}

function findConflicts(rows: Appointment[]) {
  const pairs: Array<[Appointment, Appointment]> = [];
  const active = rows.filter((item) => item.status === "scheduled");
  for (let index = 0; index < active.length; index += 1) for (let other = index + 1; other < active.length; other += 1) {
    const a = active[index], b = active[other];
    if (a.staffName === b.staffName && new Date(a.startsAt) < new Date(b.endsAt) && new Date(b.startsAt) < new Date(a.endsAt)) pairs.push([a, b]);
  }
  return pairs;
}
