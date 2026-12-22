export function cn(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(" ");
}

export function formatMoney(value: string | number, currency = "SAR", locale = "ar-SA") {
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(Number(value || 0));
}

export function formatDate(value: Date | string | null, locale = "ar-SA", withTime = false) {
  if (!value) return "—";
  return new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    year: withTime ? undefined : "numeric",
    hour: withTime ? "numeric" : undefined,
    minute: withTime ? "2-digit" : undefined,
  }).format(new Date(value));
}

export function relativeTime(value: Date | string, locale = "ar") {
  const diff = new Date(value).getTime() - Date.now();
  const abs = Math.abs(diff);
  const formatter = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  if (abs < 60 * 60 * 1000) return formatter.format(Math.round(diff / 60000), "minute");
  if (abs < 24 * 60 * 60 * 1000) return formatter.format(Math.round(diff / 3600000), "hour");
  return formatter.format(Math.round(diff / 86400000), "day");
}

export const statusLabels: Record<string, string> = {
  new: "جديد",
  confirmed: "مؤكد",
  in_progress: "قيد التنفيذ",
  completed: "مكتمل",
  cancelled: "ملغي",
  lead: "عميل محتمل",
  active: "نشط",
  at_risk: "يحتاج متابعة",
  draft: "مسودة",
  sent: "مُرسل",
  paid: "مدفوع",
  partially_paid: "مدفوع جزئياً",
  overdue: "متأخر",
  accepted: "مقبول",
  rejected: "مرفوض",
  open: "مفتوحة",
  pending: "بانتظار العميل",
  resolved: "تم الحل",
  scheduled: "مجدول",
  done: "منجزة",
  vip: "مميز",
  standard: "عادي",
  high: "عالية",
  urgent: "عاجلة",
  normal: "عادية",
  low: "منخفضة",
};

export const statusTone: Record<string, string> = {
  new: "blue",
  confirmed: "violet",
  in_progress: "amber",
  completed: "green",
  cancelled: "gray",
  lead: "blue",
  active: "green",
  at_risk: "red",
  draft: "gray",
  sent: "blue",
  paid: "green",
  partially_paid: "amber",
  overdue: "red",
  accepted: "green",
  rejected: "red",
  open: "blue",
  pending: "amber",
  resolved: "green",
  scheduled: "violet",
  done: "green",
  urgent: "red",
  high: "red",
  normal: "gray",
  low: "gray",
};

export function toLocalInput(value?: Date | string | null) {
  if (!value) return "";
  const date = new Date(value);
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

export function isInternationalPhone(value?: string | null) {
  if (!value) return false;
  const trimmed = value.trim();
  const digits = trimmed.replace(/[^\d]/g, "");
  if (digits.length < 7) return false;
  if (digits.startsWith("0") && !digits.startsWith("00")) return false;
  return true;
}

export function normalizePhoneE164(value: string) {
  const digits = value.replace(/[^\d]/g, "");
  if (digits.startsWith("00")) return `+${digits.slice(2)}`;
  if (!digits) return "";
  return `+${digits}`;
}

export function initials(name: string) {
  return name
    .split(" ")
    .slice(0, 2)
    .map((part) => part[0])
    .join("");
}
