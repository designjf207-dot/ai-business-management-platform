"use client";

import type { ReactNode } from "react";
import { ArrowDownLeft, ArrowUpLeft, Mail, MessageCircle, Camera, Globe, Phone } from "lucide-react";
import { cn, formatMoney } from "@/lib/utils";

export function SectionHeader({ title, description, action, eyebrow }: { title: string; description: string; action?: ReactNode; eyebrow?: string }) {
  return <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end"><div>{eyebrow && <p className="mb-1 text-[11px] font-bold uppercase tracking-wider text-emerald">{eyebrow}</p>}<h1 className="text-[25px] font-bold tracking-tight text-ink sm:text-[28px]">{title}</h1><p className="mt-1.5 max-w-2xl text-sm leading-6 text-[#768179]">{description}</p></div>{action && <div className="flex shrink-0 flex-wrap items-center gap-2">{action}</div>}</div>;
}

export function MetricCard({ label, value, note, icon, trend, tone = "default" }: { label: string; value: string; note: string; icon: ReactNode; trend?: number; tone?: "default" | "danger" | "dark" }) {
  return <div className={cn("panel relative overflow-hidden p-4 sm:p-5", tone === "dark" && "border-forest bg-forest text-white", tone === "danger" && "border-[#eed8d1]")}><div className="flex items-start justify-between"><div className={cn("flex size-10 items-center justify-center rounded-xl bg-[#edf3eb] text-[#4e6f59]", tone === "dark" && "bg-white/10 text-lime", tone === "danger" && "bg-[#fff0eb] text-[#b55340]")}>{icon}</div>{trend !== undefined && <span className={cn("flex items-center gap-1 text-[11px] font-semibold", trend >= 0 ? "text-[#27805a]" : "text-[#ba5340]")}>{trend >= 0 ? <ArrowUpLeft size={13} /> : <ArrowDownLeft size={13} />}{Math.abs(trend)}%</span>}</div><p className={cn("mt-5 text-xs font-medium text-[#7b867f]", tone === "dark" && "text-white/55")}>{label}</p><p className={cn("mt-1 text-[23px] font-bold tracking-tight text-ink", tone === "dark" && "text-white")}>{value}</p><p className={cn("mt-1.5 text-[11px] text-[#8b958e]", tone === "dark" && "text-white/45")}>{note}</p></div>;
}

export function ChannelIcon({ channel, size = 16 }: { channel: string; size?: number }) {
  if (channel === "whatsapp") return <MessageCircle size={size} />;
  if (channel === "messenger") return <MessageCircle size={size} className="text-[#0866ff]" />;
  if (channel === "email") return <Mail size={size} />;
  if (channel === "instagram") return <Camera size={size} />;
  if (channel === "phone") return <Phone size={size} />;
  return <Globe size={size} />;
}

export function RevenueBars({ values, labels, currency = "SAR", dark = false }: { values: number[]; labels: string[]; currency?: string; dark?: boolean }) {
  const max = Math.max(...values, 1);
  return <div className="flex h-48 items-end gap-2 sm:gap-4" dir="ltr">{values.map((value, index) => <div key={`${labels[index]}-${index}`} className="group flex h-full flex-1 flex-col items-center justify-end gap-2"><div className={cn("relative flex w-full max-w-12 flex-1 items-end overflow-hidden rounded-t-lg", dark ? "bg-white/[.05]" : "bg-[#f0f3ee]")}><div className={cn("w-full rounded-t-lg transition-all duration-500", dark ? "bg-lime/80 group-hover:bg-lime" : "bg-[#4c8c6c] group-hover:bg-emerald")} style={{ height: `${Math.max(value ? 8 : 2, (value / max) * 100)}%` }} /><div className="pointer-events-none absolute bottom-[calc(100%+6px)] left-1/2 z-10 hidden -translate-x-1/2 whitespace-nowrap rounded-lg bg-ink px-2 py-1 text-[10px] text-white group-hover:block">{formatMoney(value, currency, "en-US")}</div></div><span className={cn("text-[10px]", dark ? "text-white/45" : "text-[#879189]")}>{labels[index]}</span></div>)}</div>;
}

export function ProgressBar({ value, color = "bg-emerald" }: { value: number; color?: string }) {
  return <div className="h-1.5 overflow-hidden rounded-full bg-[#edf0eb]"><div className={cn("h-full rounded-full transition-all", color)} style={{ width: `${Math.min(100, Math.max(0, value))}%` }} /></div>;
}
