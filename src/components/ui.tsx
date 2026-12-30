"use client";

import { AnimatePresence, motion } from "motion/react";
import { AlertTriangle, Inbox, LoaderCircle, X } from "lucide-react";
import { useEffect, type ButtonHTMLAttributes, type ReactNode } from "react";
import { cn, initials, statusLabels, statusTone } from "@/lib/utils";

export function Button({
  className,
  variant = "primary",
  size = "md",
  loading,
  children,
  disabled,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger" | "lime";
  size?: "sm" | "md" | "lg";
  loading?: boolean;
}) {
  return (
    <button
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald/40 active:scale-[.98] disabled:opacity-50",
        size === "sm"
          ? "min-h-8 px-3 text-xs"
          : size === "lg"
            ? "min-h-12 px-6 text-[15px]"
            : "min-h-10 px-4 text-sm",
        variant === "primary" &&
          "bg-[var(--emerald)] text-white shadow-[0_1px_2px_rgba(16,60,53,0.16)] hover:bg-[var(--emerald-hover)]",
        variant === "secondary" &&
          "border border-line bg-surface text-ink hover:border-[var(--line-strong)] hover:bg-[var(--surface-hover)]",
        variant === "ghost" &&
          "text-muted hover:bg-[var(--surface-subtle)] hover:text-ink",
        variant === "danger" &&
          "border border-[var(--danger-border)] bg-[var(--danger-bg)] text-[var(--danger)] hover:opacity-90",
        variant === "lime" &&
          "bg-lime text-[#103C35] shadow-[0_4px_18px_rgba(200,241,105,0.22)] hover:bg-[var(--lime-hover)]",
        className,
      )}
      disabled={disabled || loading}
      {...props}
    >
      {loading && <LoaderCircle size={15} className="animate-spin" />}
      {children}
    </button>
  );
}

const tones: Record<string, string> = {
  green: "border border-[var(--success-border)] bg-[var(--success-bg)] text-[var(--success)]",
  red: "border border-[var(--danger-border)] bg-[var(--danger-bg)] text-[var(--danger)]",
  amber: "border border-[var(--warning-border)] bg-[var(--warning-bg)] text-[var(--warning)]",
  blue: "border border-[var(--info-border)] bg-[var(--info-bg)] text-[var(--info)]",
  violet: "border border-line bg-[var(--surface-subtle)] text-ink",
  lime: "bg-lime text-[#103C35] font-bold",
  gray: "border border-line bg-[var(--surface-subtle)] text-muted",
};

export function Badge({
  children,
  tone = "gray",
  dot = false,
  className,
}: {
  children: ReactNode;
  tone?: string;
  dot?: boolean;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
        tones[tone] || tones.gray,
        className,
      )}
    >
      {dot && <span className="size-1.5 rounded-full bg-current opacity-75" />}
      {children}
    </span>
  );
}

export function StatusBadge({ status, className }: { status: string; className?: string }) {
  return (
    <Badge tone={statusTone[status] || "gray"} dot className={className}>
      {statusLabels[status] || status}
    </Badge>
  );
}

export function Avatar({
  name,
  className,
  color,
}: {
  name: string;
  className?: string;
  color?: string;
}) {
  const palette = [
    "bg-[var(--success-bg)] text-[var(--success)] border border-[var(--success-border)]",
    "bg-[var(--warning-bg)] text-[var(--warning)] border border-[var(--warning-border)]",
    "bg-[var(--info-bg)] text-[var(--info)] border border-[var(--info-border)]",
    "bg-[var(--surface-subtle)] text-ink border border-line",
  ];
  const selected = color || palette[name.length % palette.length];
  return (
    <span
      className={cn(
        "inline-flex size-9 shrink-0 items-center justify-center rounded-full text-xs font-bold",
        selected,
        className,
      )}
    >
      {initials(name)}
    </span>
  );
}

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  wide = false,
  className,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  wide?: boolean;
  className?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[80] flex items-end justify-center bg-[#061411]/55 p-0 backdrop-blur-[4px] sm:items-center sm:p-5"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) onClose();
          }}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={title}
            className={cn(
              "flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-[24px] border border-line bg-surface shadow-[var(--shadow-lg)] sm:rounded-[20px]",
              wide ? "max-w-3xl" : "max-w-xl",
              className,
            )}
            initial={{ opacity: 0, y: 28, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.985 }}
            transition={{ type: "spring", stiffness: 380, damping: 34 }}
          >
            <div className="no-print flex items-start justify-between border-b border-line px-5 py-4 sm:px-6">
              <div>
                <h2 className="text-lg font-bold text-ink">{title}</h2>
                {description && (
                  <p className="mt-1 text-xs leading-5 text-muted">{description}</p>
                )}
              </div>
              <button
                onClick={onClose}
                className="rounded-full p-2 text-muted transition hover:bg-[var(--surface-subtle)] hover:text-ink"
                aria-label="إغلاق"
              >
                <X size={18} />
              </button>
            </div>
            <div className="thin-scrollbar overflow-y-auto">{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex min-h-56 flex-col items-center justify-center px-6 py-10 text-center">
      <div className="mb-4 flex size-14 items-center justify-center rounded-2xl border border-line bg-[var(--surface-subtle)] text-emerald">
        {icon || <Inbox size={24} />}
      </div>
      <h3 className="text-base font-bold text-ink">{title}</h3>
      <p className="mt-1.5 max-w-sm text-sm leading-6 text-muted">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  loading,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: string;
  loading?: boolean;
}) {
  return (
    <Modal open={open} onClose={onClose} title={title}>
      <div className="p-6">
        <div className="mb-4 flex size-11 items-center justify-center rounded-xl border border-[var(--danger-border)] bg-[var(--danger-bg)] text-[var(--danger)]">
          <AlertTriangle size={21} />
        </div>
        <p className="text-sm leading-7 text-muted">{description}</p>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            تراجع
          </Button>
          <Button variant="danger" loading={loading} onClick={onConfirm}>
            نعم، احذف
          </Button>
        </div>
      </div>
    </Modal>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "animate-pulse rounded-xl bg-[var(--surface-subtle)]",
        className,
      )}
    />
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  description,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
  description?: string;
}) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-5 py-3">
      <span>
        <span className="block text-sm font-semibold text-ink">{label}</span>
        {description && (
          <span className="mt-0.5 block text-xs leading-5 text-muted">
            {description}
          </span>
        )}
      </span>
      <input
        type="checkbox"
        className="peer sr-only"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span className="relative h-6 w-11 shrink-0 rounded-full border border-line bg-[var(--surface-subtle)] transition peer-checked:border-emerald peer-checked:bg-emerald peer-focus-visible:ring-2 peer-focus-visible:ring-emerald/35 after:absolute after:right-1 after:top-1 after:size-3.5 after:rounded-full after:bg-white after:shadow-sm after:transition peer-checked:after:-translate-x-5" />
    </label>
  );
}
