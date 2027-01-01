import type { OrderItem } from "@/db/schema";

export type StoreProvider = "salla" | "zid" | "generic";

export interface NormalizedStoreOrder {
  provider: StoreProvider;
  externalOrderId: string;
  event: string;
  title: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  amount: number;
  currency: string;
  status: "new" | "confirmed" | "in_progress" | "delivered" | "cancelled";
  items: OrderItem[];
  notes: string;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function pickNumber(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const parsed = Number.parseFloat(value.replace(/[^\d.-]/g, ""));
    if (Number.isFinite(parsed)) return parsed;
  }
  const obj = asRecord(value);
  if (obj.amount !== undefined) return pickNumber(obj.amount);
  return 0;
}

function mapStoreStatus(raw: string): NormalizedStoreOrder["status"] {
  const s = raw.toLowerCase();
  if (s.includes("cancel") || s.includes("refund") || s.includes("ملغ")) return "cancelled";
  if (s.includes("deliver") || s.includes("complet") || s.includes("تم التوصيل")) return "delivered";
  if (s.includes("ship") || s.includes("progress") || s.includes("prepar") || s.includes("جاري")) {
    return "in_progress";
  }
  if (s.includes("paid") || s.includes("confirm") || s.includes("under_review")) return "confirmed";
  return "new";
}

function normalizeItems(rawItems: unknown): OrderItem[] {
  if (!Array.isArray(rawItems)) return [];
  const items: OrderItem[] = [];
  for (const raw of rawItems.slice(0, 50)) {
    const row = asRecord(raw);
    const name = String(row.name ?? row.title ?? row.description ?? "").trim();
    if (!name) continue;
    const qty = Math.max(1, Math.round(pickNumber(row.quantity ?? row.qty ?? 1)));
    const amounts = asRecord(row.amounts);
    const unitPrice = Math.max(
      0,
      pickNumber(
        row.unitPrice ??
          row.price ??
          amounts.price_without_tax ??
          amounts.total ??
          row.net_price ??
          0,
      ),
    );
    items.push({ description: name, quantity: qty, unitPrice });
  }
  return items;
}

/**
 * Normalizes Salla, Zid, or generic store order webhooks into a single safe shape.
 */
export function normalizeStoreWebhook(payload: unknown): NormalizedStoreOrder | null {
  const root = asRecord(payload);
  const event = String(root.event ?? root.type ?? "order.created").trim();
  const data = asRecord(root.data ?? root.order ?? root);

  const isSalla =
    root.merchant !== undefined ||
    event.toLowerCase().startsWith("order.") && data.reference_id !== undefined;
  const isZid =
    root.store_id !== undefined ||
    data.order_total !== undefined ||
    (root.event === undefined && data.code !== undefined && data.customer !== undefined);

  const provider: StoreProvider = isSalla ? "salla" : isZid ? "zid" : "generic";

  const externalOrderId = String(
    data.reference_id ?? data.id ?? data.code ?? data.order_id ?? "",
  ).trim();
  if (!externalOrderId) return null;

  const customer = asRecord(data.customer ?? root.customer);
  const firstName = String(customer.first_name ?? "").trim();
  const lastName = String(customer.last_name ?? "").trim();
  const customerName =
    String(customer.name ?? "").trim() ||
    `${firstName} ${lastName}`.trim() ||
    "عميل متجر";
  const customerEmail = String(customer.email ?? "").trim();
  const mobileCode = String(customer.mobile_code ?? "").trim();
  const mobile = String(customer.mobile ?? customer.phone ?? "").trim();
  const customerPhone =
    mobile && mobileCode && !mobile.startsWith("+")
      ? `${mobileCode.startsWith("+") ? "" : "+"}${mobileCode}${mobile}`
      : mobile;

  const amounts = asRecord(data.amounts);
  const amount = Math.max(
    0,
    pickNumber(amounts.total ?? data.order_total ?? data.total ?? data.amount ?? 0),
  );
  const totalObj = asRecord(amounts.total);
  const currency = String(
    totalObj.currency ?? data.currency_code ?? data.currency ?? "SAR",
  )
    .trim()
    .toUpperCase();

  const statusObj = asRecord(data.status);
  const rawStatus = String(statusObj.slug ?? statusObj.name ?? data.order_status ?? data.status ?? "new");

  const items = normalizeItems(data.items ?? data.products ?? []);
  const providerLabel = provider === "salla" ? "سلة" : provider === "zid" ? "زد" : "متجر";
  const title = `طلب ${providerLabel} #${externalOrderId}`;
  const notes = `مستورد تلقائياً من ${providerLabel} (${event}) — المرجع: ${externalOrderId}`;

  return {
    provider,
    externalOrderId,
    event,
    title,
    customerName,
    customerEmail,
    customerPhone,
    amount,
    currency,
    status: mapStoreStatus(rawStatus),
    items,
    notes,
  };
}
