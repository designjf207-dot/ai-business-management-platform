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

export function normalizeInstagramHandle(value?: string | null): string {
  if (!value) return "";
  let s = value.trim();
  if (!s) return "";
  // Strip common Instagram URLs (instagram.com/user, ig.me/m/user)
  s = s
    .replace(/^https?:\/\/(www\.)?ig\.me\/m\//i, "")
    .replace(/^https?:\/\/(www\.)?instagram\.com\//i, "")
    .replace(/[?#].*$/, "")
    .replace(/\/+$/, "")
    .replace(/^@+/, "");
  // Keep first path segment only
  const firstSegment = s.split("/")[0]?.trim() || "";
  return firstSegment.replace(/[^a-zA-Z0-9._]/g, "");
}

export function instagramProfileUrl(value?: string | null): string | null {
  const handle = normalizeInstagramHandle(value);
  return handle ? `https://www.instagram.com/${encodeURIComponent(handle)}/` : null;
}

export function instagramDmUrl(value?: string | null): string | null {
  const handle = normalizeInstagramHandle(value);
  return handle ? `https://ig.me/m/${encodeURIComponent(handle)}` : null;
}

export function whatsappWebUrl(phone?: string | null, text?: string): string | null {
  if (!phone) return null;
  const normalized = phone
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06F0))
    .replace(/[^\d]/g, "");
  const clean = normalized.startsWith("00") ? normalized.slice(2) : normalized;
  if (clean.length < 7) return null;
  const qs = text?.trim() ? `?text=${encodeURIComponent(text.trim())}` : "";
  return `https://wa.me/${clean}${qs}`;
}

export function gmailComposeUrl(
  email?: string | null,
  subject?: string,
  body?: string,
): string | null {
  const to = email?.trim();
  if (!to || !to.includes("@")) return null;
  const params = new URLSearchParams({ view: "cm", fs: "1", to });
  if (subject?.trim()) params.set("su", subject.trim());
  if (body?.trim()) params.set("body", body.trim());
  return `https://mail.google.com/mail/?${params.toString()}`;
}

export function mailtoUrl(
  email?: string | null,
  subject?: string,
  body?: string,
): string | null {
  const to = email?.trim();
  if (!to || !to.includes("@")) return null;
  const params = new URLSearchParams();
  if (subject?.trim()) params.set("subject", subject.trim());
  if (body?.trim()) params.set("body", body.trim());
  const qs = params.toString();
  return `mailto:${encodeURIComponent(to)}${qs ? `?${qs}` : ""}`;
}

export function isValidEmail(value?: string | null): boolean {
  if (!value) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export function computeWhatsAppTokenStatus(
  configured: boolean,
  expiresAt?: Date | string | null,
  tokenType?: string | null,
): "valid" | "expiring" | "expired" | "missing" {
  if (!configured) return "missing";
  if (tokenType === "permanent") return "valid";
  if (!expiresAt) return "valid";
  const msLeft = new Date(expiresAt).getTime() - Date.now();
  if (msLeft <= 0) return "expired";
  if (msLeft <= 48 * 3600000) return "expiring";
  return "valid";
}

export function initials(name: string) {
  return name
    .split(" ")
    .slice(0, 2)
    .map((part) => part[0])
    .join("");
}
