import type { Client, Invoice } from "@/lib/types";

export type DuplicateClientGroup = {
  key: string;
  reason: string;
  clients: Client[];
};

function normPhone(phone: string) {
  return phone.replace(/[^\d]/g, "").slice(-9);
}

function normEmail(email: string) {
  return email.trim().toLowerCase();
}

function normIg(handle: string) {
  return handle.trim().toLowerCase().replace(/^@/, "");
}

function normName(name: string) {
  return name
    .trim()
    .toLowerCase()
    .replace(/[\u064B-\u065F]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/\s+/g, " ");
}

export function findDuplicateClients(rows: Client[]): DuplicateClientGroup[] {
  const buckets = new Map<string, { reason: string; items: Map<string, Client> }>();

  const add = (key: string, reason: string, client: Client) => {
    let entry = buckets.get(key);
    if (!entry) {
      entry = { reason, items: new Map() };
      buckets.set(key, entry);
    }
    entry.items.set(client.id, client);
  };

  for (const c of rows) {
    if (c.phone && normPhone(c.phone).length >= 7) {
      add(`phone:${normPhone(c.phone)}`, "تطابق رقم الهاتف", c);
    }
    if (c.email && normEmail(c.email).includes("@")) {
      add(`email:${normEmail(c.email)}`, "تطابق البريد الإلكتروني", c);
    }
    if (c.instagramHandle && normIg(c.instagramHandle).length >= 3) {
      add(`ig:${normIg(c.instagramHandle)}`, "تطابق حساب إنستغرام", c);
    }
    if (c.companyName && normName(c.companyName).length >= 4) {
      add(`name:${normName(c.companyName)}`, "تشابه اسم الشركة / العميل", c);
    }
  }

  return [...buckets.entries()]
    .filter(([, val]) => val.items.size >= 2)
    .map(([key, val]) => ({
      key,
      reason: val.reason,
      clients: [...val.items.values()],
    }));
}

export function findDuplicateInvoices(rows: Invoice[]) {
  const seen = new Map<string, Invoice[]>();
  for (const inv of rows) {
    if (inv.status === "cancelled" || inv.kind !== "invoice") continue;
    const dayKey = new Date(inv.issueDate).toISOString().slice(0, 10);
    const key = `${inv.clientId || "none"}:${Number(inv.total).toFixed(2)}:${dayKey}`;
    const list = seen.get(key) || [];
    list.push(inv);
    seen.set(key, list);
  }
  return [...seen.entries()]
    .filter(([, list]) => list.length >= 2)
    .map(([key, invoices]) => ({ key, invoices }));
}
