import { and, desc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  activities,
  appointments,
  clients,
  companies,
  conversations,
  invoices,
  messages,
  orders,
  tasks,
  type OrderItem,
} from "@/db/schema";
import type { ResourceName } from "@/lib/types";
import { sendWhatsAppText, toAsciiDigits } from "@/lib/whatsapp";
import { resolveWhatsAppCredentialsForCompany, getPlatformWhatsAppRow } from "@/lib/platform";
import { sendMetaDirectMessage } from "@/lib/meta-messaging";
import { isDirectEmailConfigured, sendDirectEmail } from "@/lib/email";
import { nextAtomicDocumentNumber } from "@/lib/counters";
import { normalizeInstagramHandle } from "@/lib/utils";

function normalizeClientPhone(raw: unknown): string {
  const input = typeof raw === "string" ? raw.trim() : "";
  if (!input) return "";
  const ascii = toAsciiDigits(input);
  const digits = ascii.replace(/[^\d]/g, "");
  if (!digits) return "";
  if (digits.length < 7 || digits.length > 15) {
    throw new Error("رقم الهاتف غير صالح — أدخله بالصيغة الدولية (7 إلى 15 رقماً، مثل +201134223567)");
  }
  if (ascii.startsWith("+")) return `+${digits}`;
  if (digits.startsWith("00")) return `+${digits.slice(2)}`;
  if (digits.startsWith("0")) {
    throw new Error("أدخل رمز الدولة مع رقم الهاتف بدون الصفر الأول (مثال: +2011... أو +9665...)");
  }
  return `+${digits}`;
}

export type Body = Record<string, unknown>;

const text = (value: unknown, fallback = "") => (typeof value === "string" ? value.trim() : fallback);
const money = (value: unknown, fallback = "0") => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? String(Math.max(0, parsed)) : fallback;
};
const integer = (value: unknown, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.max(0, Math.round(parsed)) : fallback;
};
const date = (value: unknown, fallback?: Date) => {
  if (!value) return fallback;
  const parsed = new Date(String(value));
  return Number.isNaN(parsed.getTime()) ? fallback : parsed;
};
const items = (value: unknown): OrderItem[] => {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => {
      const row = item as Record<string, unknown>;
      return {
        description: text(row.description),
        quantity: Math.max(1, Number(row.quantity) || 1),
        unitPrice: Math.max(0, Number(row.unitPrice) || 0),
      };
    })
    .filter((item) => item.description);
};

function required(value: string, label: string) {
  if (!value) throw new Error(`حقل ${label} مطلوب`);
  return value;
}

export function isResource(value: string): value is ResourceName {
  return ["clients", "orders", "invoices", "conversations", "appointments", "tasks"].includes(value);
}

export async function logActivity(
  companyId: string,
  type: string,
  title: string,
  description = "",
  isAi = false,
  actor = "المدير الذكي",
) {
  await db.insert(activities).values({ companyId, type, title, description, isAi, actor });
}

const CLIENT_STATUSES = new Set(["lead", "active", "at_risk", "inactive"]);
const CLIENT_SEGMENTS = new Set(["standard", "vip"]);
const ORDER_STATUSES = new Set(["new", "confirmed", "in_progress", "completed", "cancelled"]);
const INVOICE_STATUSES = new Set(["draft", "sent", "paid", "partially_paid", "overdue", "accepted", "rejected", "cancelled"]);
const TASK_STATUSES = new Set(["open", "in_progress", "done"]);
const TASK_PRIORITIES = new Set(["low", "normal", "high", "urgent"]);
const CONVERSATION_STATUSES = new Set(["open", "pending", "resolved"]);
const APPOINTMENT_STATUSES = new Set(["scheduled", "completed", "cancelled"]);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function pickAllowed(value: string, allowed: Set<string>, fallback: string) {
  return allowed.has(value) ? value : fallback;
}

async function assertOwnedClient(companyId: string, clientId: string | null): Promise<string | null> {
  if (!clientId) return null;
  if (!UUID_RE.test(clientId)) throw new Error("معرّف العميل غير صالح");
  const [row] = await db
    .select({ id: clients.id })
    .from(clients)
    .where(and(eq(clients.id, clientId), eq(clients.companyId, companyId)))
    .limit(1);
  if (!row) throw new Error("العميل المحدد غير موجود داخل شركتك");
  return row.id;
}

async function assertOwnedOrder(companyId: string, orderId: string | null): Promise<string | null> {
  if (!orderId) return null;
  if (!UUID_RE.test(orderId)) throw new Error("معرّف الطلب غير صالح");
  const [row] = await db
    .select({ id: orders.id })
    .from(orders)
    .where(and(eq(orders.id, orderId), eq(orders.companyId, companyId)))
    .limit(1);
  if (!row) throw new Error("الطلب المحدد غير موجود داخل شركتك");
  return row.id;
}

async function maxTrailingNumber(
  table: typeof orders | typeof invoices,
  companyId: string,
  prefix: "ORD-" | "INV-" | "QUO-",
) {
  const column = table === orders ? orders.orderNumber : invoices.documentNumber;
  const rows = await db
    .select({ number: column })
    .from(table)
    .where(and(eq(table.companyId, companyId), sql`${column} LIKE ${`${prefix}%`}`));
  return rows.reduce(
    (max, row) => Math.max(max, Number(row.number.replace(prefix, "")) || 0),
    0,
  );
}

async function nextDocumentNumber(companyId: string, kind: string) {
  const prefix = kind === "quote" ? "QUO-" : "INV-";
  const scope = kind === "quote" ? "QUO" : "INV";
  const fallbackMax = await maxTrailingNumber(invoices, companyId, prefix);
  try {
    return await nextAtomicDocumentNumber(companyId, scope, fallbackMax);
  } catch {
    return `${prefix}${fallbackMax + 1}`;
  }
}

async function nextOrderNumber(companyId: string) {
  const fallbackMax = await maxTrailingNumber(orders, companyId, "ORD-");
  try {
    return await nextAtomicDocumentNumber(companyId, "ORD", fallbackMax);
  } catch {
    return `ORD-${fallbackMax + 1}`;
  }
}

export async function listResource(resource: ResourceName, companyId: string) {
  switch (resource) {
    case "clients":
      return db.select().from(clients).where(eq(clients.companyId, companyId)).orderBy(desc(clients.updatedAt));
    case "orders":
      return db.select().from(orders).where(eq(orders.companyId, companyId)).orderBy(desc(orders.createdAt));
    case "invoices":
      return db.select().from(invoices).where(eq(invoices.companyId, companyId)).orderBy(desc(invoices.createdAt));
    case "conversations":
      return db.select().from(conversations).where(eq(conversations.companyId, companyId)).orderBy(desc(conversations.lastMessageAt));
    case "appointments":
      return db.select().from(appointments).where(eq(appointments.companyId, companyId)).orderBy(appointments.startsAt);
    case "tasks":
      return db.select().from(tasks).where(eq(tasks.companyId, companyId)).orderBy(tasks.dueAt);
  }
}

export async function createResource(resource: ResourceName, companyId: string, body: Body) {
  switch (resource) {
    case "clients": {
      const [record] = await db.insert(clients).values({
        companyId,
        name: required(text(body.name), "اسم جهة الاتصال"),
        companyName: required(text(body.companyName), "اسم الشركة"),
        email: text(body.email),
        phone: normalizeClientPhone(body.phone),
        instagramHandle: normalizeInstagramHandle(text(body.instagramHandle)),
        source: text(body.source, "manual"),
        tags: Array.isArray(body.tags)
          ? body.tags.map((t) => String(t).trim()).filter(Boolean).slice(0, 12)
          : typeof body.tags === "string"
            ? body.tags.split(",").map((t) => t.trim()).filter(Boolean).slice(0, 12)
            : [],
        segment: pickAllowed(text(body.segment, "standard"), CLIENT_SEGMENTS, "standard"),
        status: pickAllowed(text(body.status, "lead"), CLIENT_STATUSES, "lead"),
        lifetimeValue: money(body.lifetimeValue),
        notes: text(body.notes),
        lastContactAt: date(body.lastContactAt, new Date()),
      }).returning();
      await logActivity(companyId, "client", `إضافة العميل ${record.companyName}`, "أُنشئ ملف العميل من لوحة إدارة العملاء.", false, "فريق العمل");
      return record;
    }
    case "orders": {
      const orderItems = items(body.items);
      const calculated = orderItems.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
      const clientId = await assertOwnedClient(companyId, text(body.clientId) || null);
      const [record] = await db.insert(orders).values({
        companyId,
        clientId,
        orderNumber: text(body.orderNumber) || (await nextOrderNumber(companyId)),
        title: required(text(body.title), "عنوان الطلب"),
        status: pickAllowed(text(body.status, "new"), ORDER_STATUSES, "new"),
        amount: money(body.amount, String(calculated)),
        channel: text(body.channel, "web"),
        dueDate: date(body.dueDate) ?? null,
        assignedTo: text(body.assignedTo, "غير معيّن"),
        items: orderItems,
        notes: text(body.notes),
      }).returning();
      await logActivity(companyId, "order", `طلب جديد ${record.orderNumber}`, record.title, false, "فريق العمل");
      return record;
    }
    case "invoices": {
      const [companyRow] = await db
        .select({ taxRate: companies.taxRate, currency: companies.currency })
        .from(companies)
        .where(eq(companies.id, companyId))
        .limit(1);
      const companyTaxPct = Number(companyRow?.taxRate ?? 15);
      const companyCurrency = companyRow?.currency || "SAR";
      const documentItems = items(body.items);
      const calculated = documentItems.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
      const subtotal = money(body.subtotal, String(calculated));
      const tax = money(body.tax, String(Number(subtotal) * (companyTaxPct / 100)));
      const total = money(body.total, String(Number(subtotal) + Number(tax)));
      const kind = text(body.kind, "invoice") === "quote" ? "quote" : "invoice";
      const paidAmount = money(body.paidAmount);
      const dueDate = date(body.dueDate, new Date(Date.now() + 14 * 86400000))!;
      const clientId = await assertOwnedClient(companyId, text(body.clientId) || null);
      const orderId = await assertOwnedOrder(companyId, text(body.orderId) || null);
      let status = pickAllowed(text(body.status, "draft"), INVOICE_STATUSES, "draft");
      if (kind === "invoice" && Number(paidAmount) >= Number(total) && Number(total) > 0) status = "paid";
      else if (kind === "invoice" && Number(paidAmount) > 0) status = "partially_paid";
      else if (kind === "invoice" && status !== "draft" && status !== "cancelled" && dueDate < new Date()) status = "overdue";
      const [record] = await db.insert(invoices).values({
        companyId,
        clientId,
        orderId,
        documentNumber: text(body.documentNumber) || (await nextDocumentNumber(companyId, kind)),
        kind,
        status,
        subtotal,
        tax,
        total,
        paidAmount,
        issueDate: date(body.issueDate, new Date()),
        dueDate,
        paymentMethod: text(body.paymentMethod, "تحويل بنكي"),
        notes: text(body.notes),
        items: documentItems,
      }).returning();
      await logActivity(companyId, kind, `${kind === "quote" ? "إنشاء عرض السعر" : "إنشاء المستند"} ${record.documentNumber}`, `الإجمالي ${record.total} ${text(body.currency, companyCurrency)}`, false, "فريق العمل");
      return record;
    }
    case "conversations": {
      const clientId = await assertOwnedClient(companyId, required(text(body.clientId), "العميل"));
      const channel = text(body.channel, "whatsapp");
      const [record] = await db.insert(conversations).values({
        companyId,
        clientId,
        channel,
        subject: required(text(body.subject), "موضوع المحادثة"),
        status: pickAllowed(text(body.status, "open"), CONVERSATION_STATUSES, "open"),
        priority: pickAllowed(text(body.priority, "normal"), TASK_PRIORITIES, "normal"),
        assignee: text(body.assignee, "المساعد الذكي"),
        unreadCount: 0,
      }).returning();
      const initialMessage = text(body.initialMessage);
      if (initialMessage) {
        let deliveryStatus = "recorded";
        let externalId: string | null = null;
        let errorMessage: string | null = null;
        const [company] = await db.select().from(companies).where(eq(companies.id, companyId)).limit(1);
        const { creds: waCreds } = await resolveWhatsAppCredentialsForCompany(company);
        if (record.channel === "whatsapp" && waCreds.phoneNumberId && waCreds.accessToken && record.clientId) {
          const [client] = await db
            .select({ phone: clients.phone, companyName: clients.companyName })
            .from(clients)
            .where(and(eq(clients.id, record.clientId), eq(clients.companyId, companyId)))
            .limit(1);
          if (client?.phone) {
            const waResult = await sendWhatsAppText(client.phone, initialMessage, waCreds);
            if (waResult.ok) {
              deliveryStatus = "delivered";
              externalId = waResult.messageId;
            } else {
              deliveryStatus = "failed";
              errorMessage = waResult.error;
              await logActivity(companyId, "message", `فشل إرسال واتساب إلى ${client.companyName}`, waResult.error, false);
            }
          } else {
            deliveryStatus = "failed";
            errorMessage = "رقم هاتف العميل غير مسجّل.";
            await logActivity(companyId, "message", "فشل إرسال واتساب", errorMessage, false);
          }
        } else if (
          (record.channel === "messenger" || record.channel === "instagram") &&
          waCreds.accessToken &&
          record.clientId
        ) {
          const [client] = await db
            .select({
              instagramId: clients.instagramId,
              messengerPsid: clients.messengerPsid,
            })
            .from(clients)
            .where(and(eq(clients.id, record.clientId), eq(clients.companyId, companyId)))
            .limit(1);
          const recipientId =
            record.channel === "instagram"
              ? client?.instagramId?.trim() || ""
              : client?.messengerPsid?.trim() || "";
          if (recipientId) {
            const plat = await getPlatformWhatsAppRow();
            const metaRes = await sendMetaDirectMessage({
              systemToken: waCreds.accessToken,
              pageId: plat?.metaPageId || undefined,
              channel: record.channel,
              recipientId,
              text: initialMessage,
            });
            if (metaRes.ok) {
              deliveryStatus = "delivered";
              externalId = metaRes.messageId;
            } else {
              deliveryStatus = "failed";
              errorMessage = metaRes.error;
            }
          }
        } else if (record.channel === "email" && isDirectEmailConfigured() && record.clientId) {
          const [client] = await db
            .select({ email: clients.email, companyName: clients.companyName })
            .from(clients)
            .where(and(eq(clients.id, record.clientId), eq(clients.companyId, companyId)))
            .limit(1);
          if (client?.email) {
            const emailRes = await sendDirectEmail({
              to: client.email,
              subject: record.subject,
              text: initialMessage,
              fromName: company?.name,
            });
            if (emailRes.ok) {
              deliveryStatus = "delivered";
              externalId = emailRes.messageId;
            } else {
              deliveryStatus = "failed";
              errorMessage = emailRes.error;
            }
          }
        }
        await db.insert(messages).values({
          conversationId: record.id,
          direction: "outbound",
          senderName: "فريق العمل",
          body: initialMessage,
          language: /[\u0600-\u06FF]/.test(initialMessage) ? "ar" : "en",
          deliveryStatus,
          externalId,
          errorMessage,
        });
      }
      return record;
    }
    case "appointments": {
      const startsAt = date(body.startsAt);
      const endsAt = date(body.endsAt);
      if (!startsAt || !endsAt) throw new Error("وقت البداية والنهاية مطلوبان");
      if (endsAt <= startsAt) throw new Error("وقت النهاية يجب أن يكون بعد البداية");
      const clientId = await assertOwnedClient(companyId, text(body.clientId) || null);
      const [record] = await db.insert(appointments).values({
        companyId,
        clientId,
        title: required(text(body.title), "عنوان الموعد"),
        type: text(body.type, "meeting"),
        startsAt,
        endsAt,
        staffName: required(text(body.staffName), "الموظف المسؤول"),
        status: pickAllowed(text(body.status, "scheduled"), APPOINTMENT_STATUSES, "scheduled"),
        location: text(body.location, "عن بُعد"),
        notes: text(body.notes),
      }).returning();
      return record;
    }
    case "tasks": {
      const [record] = await db.insert(tasks).values({
        companyId,
        title: required(text(body.title), "عنوان المهمة"),
        description: text(body.description),
        category: text(body.category, "general"),
        priority: pickAllowed(text(body.priority, "normal"), TASK_PRIORITIES, "normal"),
        status: pickAllowed(text(body.status, "open"), TASK_STATUSES, "open"),
        dueAt: date(body.dueAt, new Date(Date.now() + 86400000))!,
        relatedType: text(body.relatedType),
        relatedId: text(body.relatedId) || null,
        assignedTo: text(body.assignedTo, "المدير"),
        source: text(body.source, "manual"),
      }).returning();
      return record;
    }
  }
}

export async function updateResource(resource: ResourceName, companyId: string, id: string, body: Body) {
  const updatedAt = new Date();
  switch (resource) {
    case "clients": {
      const [record] = await db.update(clients).set({
        ...(body.name !== undefined ? { name: required(text(body.name), "اسم جهة الاتصال") } : {}),
        ...(body.companyName !== undefined ? { companyName: required(text(body.companyName), "اسم الشركة") } : {}),
        ...(body.email !== undefined ? { email: text(body.email) } : {}),
        ...(body.phone !== undefined ? { phone: normalizeClientPhone(body.phone) } : {}),
        ...(body.instagramHandle !== undefined
          ? { instagramHandle: normalizeInstagramHandle(text(body.instagramHandle)) }
          : {}),
        ...(body.source !== undefined ? { source: text(body.source) } : {}),
        ...(body.tags !== undefined
          ? {
              tags: Array.isArray(body.tags)
                ? body.tags.map((t) => String(t).trim()).filter(Boolean).slice(0, 12)
                : typeof body.tags === "string"
                  ? body.tags.split(",").map((t) => t.trim()).filter(Boolean).slice(0, 12)
                  : [],
            }
          : {}),
        ...(body.segment !== undefined ? { segment: pickAllowed(text(body.segment), CLIENT_SEGMENTS, "standard") } : {}),
        ...(body.status !== undefined ? { status: pickAllowed(text(body.status), CLIENT_STATUSES, "lead") } : {}),
        ...(body.lifetimeValue !== undefined ? { lifetimeValue: money(body.lifetimeValue) } : {}),
        ...(body.notes !== undefined ? { notes: text(body.notes) } : {}),
        ...(body.lastContactAt !== undefined ? { lastContactAt: date(body.lastContactAt, updatedAt) } : {}),
        updatedAt,
      }).where(and(eq(clients.id, id), eq(clients.companyId, companyId))).returning();
      return record;
    }
    case "orders": {
      const orderItems = body.items !== undefined ? items(body.items) : undefined;
      const calculated = orderItems?.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
      const nextClientId = body.clientId !== undefined ? await assertOwnedClient(companyId, text(body.clientId) || null) : undefined;
      const [record] = await db.update(orders).set({
        ...(nextClientId !== undefined ? { clientId: nextClientId } : {}),
        ...(body.title !== undefined ? { title: required(text(body.title), "عنوان الطلب") } : {}),
        ...(body.status !== undefined ? { status: pickAllowed(text(body.status), ORDER_STATUSES, "new") } : {}),
        ...(body.amount !== undefined || calculated !== undefined ? { amount: money(body.amount, String(calculated ?? 0)) } : {}),
        ...(body.channel !== undefined ? { channel: text(body.channel) } : {}),
        ...(body.dueDate !== undefined ? { dueDate: date(body.dueDate) ?? null } : {}),
        ...(body.assignedTo !== undefined ? { assignedTo: text(body.assignedTo) } : {}),
        ...(orderItems !== undefined ? { items: orderItems } : {}),
        ...(body.notes !== undefined ? { notes: text(body.notes) } : {}),
        updatedAt,
      }).where(and(eq(orders.id, id), eq(orders.companyId, companyId))).returning();
      return record;
    }
    case "invoices": {
      const current = await db.select().from(invoices).where(and(eq(invoices.id, id), eq(invoices.companyId, companyId))).limit(1);
      if (!current[0]) return undefined;
      const documentItems = body.items !== undefined ? items(body.items) : current[0].items;
      const calculated = documentItems.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
      const [companyRow] = await db
        .select({ taxRate: companies.taxRate })
        .from(companies)
        .where(eq(companies.id, companyId))
        .limit(1);
      const taxFactor = Number(companyRow?.taxRate ?? 15) / 100;
      const subtotal = body.subtotal !== undefined ? money(body.subtotal) : body.items !== undefined ? String(calculated) : current[0].subtotal;
      const tax = body.tax !== undefined ? money(body.tax) : body.subtotal !== undefined ? String(Number(subtotal) * taxFactor) : current[0].tax;
      const total = body.total !== undefined ? money(body.total) : body.subtotal !== undefined || body.tax !== undefined || body.items !== undefined ? String(Number(subtotal) + Number(tax) || calculated * (1 + taxFactor)) : current[0].total;
      const paidAmount = body.paidAmount !== undefined ? money(body.paidAmount) : current[0].paidAmount;
      const dueDate = body.dueDate !== undefined ? date(body.dueDate, new Date(current[0].dueDate))! : current[0].dueDate;
      const kind = body.kind !== undefined ? (text(body.kind) === "quote" ? "quote" : "invoice") : current[0].kind;
      let status = body.status !== undefined ? pickAllowed(text(body.status), INVOICE_STATUSES, current[0].status) : current[0].status;
      if (kind === "invoice" && Number(paidAmount) >= Number(total) && Number(total) > 0) status = "paid";
      else if (kind === "invoice" && Number(paidAmount) > 0) status = "partially_paid";
      else if (kind === "invoice" && status !== "draft" && status !== "cancelled" && dueDate < new Date()) status = "overdue";
      const nextClientId = body.clientId !== undefined ? await assertOwnedClient(companyId, text(body.clientId) || null) : undefined;
      const nextOrderId = body.orderId !== undefined ? await assertOwnedOrder(companyId, text(body.orderId) || null) : undefined;
      const [record] = await db.update(invoices).set({
        ...(nextClientId !== undefined ? { clientId: nextClientId } : {}),
        ...(nextOrderId !== undefined ? { orderId: nextOrderId } : {}),
        kind,
        ...(current[0].kind === "quote" && kind === "invoice" ? { documentNumber: await nextDocumentNumber(companyId, "invoice") } : {}),
        status,
        subtotal,
        tax,
        total,
        paidAmount,
        ...(body.issueDate !== undefined ? { issueDate: date(body.issueDate, new Date(current[0].issueDate)) } : {}),
        dueDate,
        ...(body.paymentMethod !== undefined ? { paymentMethod: text(body.paymentMethod) } : {}),
        ...(body.notes !== undefined ? { notes: text(body.notes) } : {}),
        items: documentItems,
        ...(body.documentNumber !== undefined ? { documentNumber: text(body.documentNumber) } : {}),
        updatedAt,
      }).where(and(eq(invoices.id, id), eq(invoices.companyId, companyId))).returning();
      return record;
    }
    case "conversations": {
      const nextClientId = body.clientId !== undefined ? await assertOwnedClient(companyId, text(body.clientId) || null) : undefined;
      const [record] = await db.update(conversations).set({
        ...(nextClientId !== undefined ? { clientId: nextClientId } : {}),
        ...(body.channel !== undefined ? { channel: text(body.channel) } : {}),
        ...(body.subject !== undefined ? { subject: required(text(body.subject), "موضوع المحادثة") } : {}),
        ...(body.status !== undefined ? { status: pickAllowed(text(body.status), CONVERSATION_STATUSES, "open") } : {}),
        ...(body.priority !== undefined ? { priority: pickAllowed(text(body.priority), TASK_PRIORITIES, "normal") } : {}),
        ...(body.assignee !== undefined ? { assignee: text(body.assignee) } : {}),
        ...(body.unreadCount !== undefined ? { unreadCount: integer(body.unreadCount) } : {}),
      }).where(and(eq(conversations.id, id), eq(conversations.companyId, companyId))).returning();
      return record;
    }
    case "appointments": {
      const current = await db.select().from(appointments).where(and(eq(appointments.id, id), eq(appointments.companyId, companyId))).limit(1);
      if (!current[0]) return undefined;
      const startsAt = body.startsAt !== undefined ? date(body.startsAt, new Date(current[0].startsAt))! : new Date(current[0].startsAt);
      const endsAt = body.endsAt !== undefined ? date(body.endsAt, new Date(current[0].endsAt))! : new Date(current[0].endsAt);
      if (endsAt <= startsAt) throw new Error("وقت النهاية يجب أن يكون بعد البداية");
      const nextClientId = body.clientId !== undefined ? await assertOwnedClient(companyId, text(body.clientId) || null) : undefined;
      const [record] = await db.update(appointments).set({
        ...(nextClientId !== undefined ? { clientId: nextClientId } : {}),
        ...(body.title !== undefined ? { title: required(text(body.title), "عنوان الموعد") } : {}),
        ...(body.type !== undefined ? { type: text(body.type) } : {}),
        ...(startsAt ? { startsAt } : {}),
        ...(endsAt ? { endsAt } : {}),
        ...(body.staffName !== undefined ? { staffName: required(text(body.staffName), "الموظف المسؤول") } : {}),
        ...(body.status !== undefined ? { status: pickAllowed(text(body.status), APPOINTMENT_STATUSES, "scheduled") } : {}),
        ...(body.location !== undefined ? { location: text(body.location) } : {}),
        ...(body.notes !== undefined ? { notes: text(body.notes) } : {}),
        updatedAt,
      }).where(and(eq(appointments.id, id), eq(appointments.companyId, companyId))).returning();
      return record;
    }
    case "tasks": {
      const [record] = await db.update(tasks).set({
        ...(body.title !== undefined ? { title: required(text(body.title), "عنوان المهمة") } : {}),
        ...(body.description !== undefined ? { description: text(body.description) } : {}),
        ...(body.category !== undefined ? { category: text(body.category) } : {}),
        ...(body.priority !== undefined ? { priority: pickAllowed(text(body.priority), TASK_PRIORITIES, "normal") } : {}),
        ...(body.status !== undefined ? { status: pickAllowed(text(body.status), TASK_STATUSES, "open") } : {}),
        ...(body.dueAt !== undefined ? { dueAt: date(body.dueAt, updatedAt) } : {}),
        ...(body.assignedTo !== undefined ? { assignedTo: text(body.assignedTo) } : {}),
        updatedAt,
      }).where(and(eq(tasks.id, id), eq(tasks.companyId, companyId))).returning();
      return record;
    }
  }
}

export async function deleteResource(resource: ResourceName, companyId: string, id: string) {
  const table = { clients, orders, invoices, conversations, appointments, tasks }[resource];
  const rows = await db.delete(table).where(and(eq(table.id, id), eq(table.companyId, companyId))).returning({ id: table.id });
  return rows[0];
}
