"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowDownLeft, ArrowUpLeft, Camera, Globe, Mail, MessageCircle, Phone } from "lucide-react";
import { cn, formatMoney } from "@/lib/utils";

export function SectionHeader({
  title,
  description,
  action,
  eyebrow,
}: {
  title: string;
  description: string;
  action?: ReactNode;
  eyebrow?: string;
}) {
  return (
    <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
      <div>
        {eyebrow && (
          <p className="mb-1 text-[11px] font-bold tracking-wide text-emerald">
            {eyebrow}
          </p>
        )}
        <h1 className="text-[24px] font-bold tracking-tight text-ink sm:text-[28px]">
          {title}
        </h1>
        <p className="mt-1.5 max-w-2xl text-sm leading-6 text-muted">
          {description}
        </p>
      </div>
      {action && (
        <div className="flex shrink-0 flex-wrap items-center gap-2">{action}</div>
      )}
    </div>
  );
}

export function MetricCard({
  label,
  value,
  note,
  icon,
  trend,
  tone = "default",
  href,
}: {
  label: string;
  value: string;
  note: string;
  icon: ReactNode;
  trend?: number;
  tone?: "default" | "danger" | "dark" | "ai";
  href?: string;
}) {
  const card = (
    <div
      className={cn(
        "panel group relative overflow-hidden p-4 transition duration-150 sm:p-5",
        href && "hover:-translate-y-0.5 hover:border-[var(--line-strong)] hover:shadow-[var(--shadow-sm)]",
        tone === "dark" && "border-transparent bg-forest text-white",
        tone === "ai" && "ai-accent-card",
        tone === "danger" && "border-[var(--danger-border)]",
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div
          className={cn(
            "flex size-10 items-center justify-center rounded-xl transition",
            tone === "dark" || tone === "ai"
              ? "bg-white/10 text-lime"
              : tone === "danger"
                ? "bg-[var(--danger-bg)] text-[var(--danger)]"
                : "bg-[var(--success-bg)] text-emerald",
          )}
        >
          {icon}
        </div>
        {trend !== undefined && (
          <span
            className={cn(
              "flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold",
              trend >= 0
                ? "bg-[var(--success-bg)] text-[var(--success)]"
                : "bg-[var(--danger-bg)] text-[var(--danger)]",
            )}
          >
            {trend >= 0 ? <ArrowUpLeft size={12} /> : <ArrowDownLeft size={12} />}
            {Math.abs(trend)}%
          </span>
        )}
      </div>
      <p
        className={cn(
          "mt-4 text-xs font-medium",
          tone === "dark" || tone === "ai" ? "text-white/65" : "text-muted",
        )}
      >
        {label}
      </p>
      <p
        className={cn(
          "mt-1 truncate text-[22px] font-bold tracking-tight sm:text-[24px]",
          tone === "dark" || tone === "ai" ? "text-white" : tone === "danger" ? "text-[var(--danger)]" : "text-ink",
        )}
      >
        {value}
      </p>
      <p
        className={cn(
          "mt-1.5 text-[11px]",
          tone === "dark" || tone === "ai" ? "text-white/50" : "text-muted",
        )}
      >
        {note}
      </p>
    </div>
  );
  return href ? <Link href={href} className="block">{card}</Link> : card;
}

export function ChannelIcon({ channel, size = 16 }: { channel: string; size?: number }) {
  if (channel === "whatsapp") return <MessageCircle size={size} className="text-emerald" />;
  if (channel === "messenger") return <MessageCircle size={size} className="text-[#0866ff]" />;
  if (channel === "email") return <Mail size={size} className="text-[var(--info)]" />;
  if (channel === "instagram") return <Camera size={size} className="text-[#c13584]" />;
  if (channel === "phone") return <Phone size={size} />;
  return <Globe size={size} />;
}

export function RevenueBars({
  values,
  labels,
  currency = "SAR",
  dark = false,
}: {
  values: number[];
  labels: string[];
  currency?: string;
  dark?: boolean;
}) {
  const max = Math.max(...values, 1);
  return (
    <div className="flex h-48 items-end gap-2 sm:gap-4" dir="ltr">
      {values.map((value, index) => (
        <div
          key={`${labels[index]}-${index}`}
          className="group flex h-full flex-1 flex-col items-center justify-end gap-2"
        >
          <div
            className={cn(
              "relative flex w-full max-w-12 flex-1 items-end overflow-hidden rounded-t-xl",
              dark ? "bg-white/[.06]" : "bg-[var(--surface-subtle)]",
            )}
          >
            <div
              className={cn(
                "w-full rounded-t-xl transition-all duration-500",
                dark
                  ? "bg-lime/80 group-hover:bg-lime"
                  : index === values.length - 1
                    ? "bg-emerald"
                    : "bg-emerald/65 group-hover:bg-emerald",
              )}
              style={{ height: `${Math.max(value ? 8 : 3, (value / max) * 100)}%` }}
            />
            <div className="pointer-events-none absolute bottom-[calc(100%+6px)] left-1/2 z-10 hidden -translate-x-1/2 whitespace-nowrap rounded-lg bg-[#103C35] px-2.5 py-1 text-[10px] font-semibold text-white shadow-md group-hover:block">
              {formatMoney(value, currency, "en-US")}
            </div>
          </div>
          <span className={cn("text-[10px] font-medium", dark ? "text-white/50" : "text-muted")}>
            {labels[index]}
          </span>
        </div>
      ))}
    </div>
  );
}

export function ProgressBar({ value, color = "bg-emerald" }: { value: number; color?: string }) {
  return (
    <div className="h-1.5 overflow-hidden rounded-full bg-[var(--surface-subtle)]">
      <div
        className={cn("h-full rounded-full transition-all duration-300", color)}
        style={{ width: `${Math.min(100, Math.max(0, value))}%` }}
      />
    </div>
  );
}
