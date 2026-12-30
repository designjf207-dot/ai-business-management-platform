"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { AlertCircle, History, Plus, RotateCcw, Trash2 } from "lucide-react";
import { Button, Modal } from "@/components/ui";
import { toLocalInput } from "@/lib/utils";
import type { OrderItem } from "@/db/schema";
import type { ResourceName } from "@/lib/types";
import { useWorkspace, type AnyRecord } from "./workspace-context";
import { PhoneInput, countryCodeFromTimezone } from "./phone-input";

export type FormState = { resource: ResourceName; record?: AnyRecord; preset?: Record<string, unknown> };

const titles: Record<ResourceName, [string, string]> = {
  clients: ["إضافة عميل", "تعديل ملف العميل"],
  orders: ["إنشاء طلب", "تعديل الطلب"],
  invoices: ["إنشاء مستند مالي", "تعديل المستند"],
  conversations: ["محادثة جديدة", "تعديل المحادثة"],
  appointments: ["موعد جديد", "تعديل الموعد"],
  tasks: ["مهمة جديدة", "تعديل المهمة"],
};

const DRAFT_PREFIX = "mudir-draft:v1:";

type SavedDraft = {
  fields: Record<string, string>;
  items?: OrderItem[];
  savedAt: number;
};

export function ResourceForm() {
  const { formState, closeForm } = useWorkspace();
  const dirtyRef = useRef(false);

  const handleClose = useCallback(() => {
    if (dirtyRef.current) {
      const ok = window.confirm("لديك تعديلات غير محفوظة. هل تريد الإغلاق؟ (ستبقى المسودة محفوظة تلقائياً لاستعادتها لاحقاً)");
      if (!ok) return;
    }
    dirtyRef.current = false;
    closeForm();
  }, [closeForm]);

  if (!formState) return null;
  const title = titles[formState.resource][formState.record ? 1 : 0];
  return (
    <Modal
      open
      onClose={handleClose}
      title={title}
      description="تُحفظ التغييرات مباشرة في مساحة شركتك — مع حفظ تلقائي للمسودة."
      wide={["orders", "invoices"].includes(formState.resource)}
    >
      <InnerForm
        key={`${formState.resource}-${formState.record?.id || "new"}-${JSON.stringify(formState.preset || {})}`}
        state={formState}
        dirtyRef={dirtyRef}
        onRequestClose={handleClose}
      />
    </Modal>
  );
}

function InnerForm({
  state,
  dirtyRef,
  onRequestClose,
}: {
  state: FormState;
  dirtyRef: React.MutableRefObject<boolean>;
  onRequestClose: () => void;
}) {
  const { data, save, refresh, closeForm, notify } = useWorkspace();
  const record: AnyRecord = state.record || { id: "" };
  const preset: Record<string, unknown> = state.preset || {};
  const value = (key: string, fallback: unknown = "") => record[key] ?? preset[key] ?? fallback;

  const resource = state.resource;
  const draftKey = `${DRAFT_PREFIX}${data.company.id}:${resource}:${state.record?.id || "new"}`;

  const [formNow] = useState(() => Date.now());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [selectedClientId, setSelectedClientId] = useState(() => String(value("clientId", "")));
  const [selectedChannel, setSelectedChannel] = useState(() => String(value("channel", "whatsapp")));
  const [lineItems, setLineItems] = useState<OrderItem[]>(() => {
    const existing = value("items", []) as OrderItem[];
    return existing.length ? existing : [{ description: "", quantity: 1, unitPrice: 0 }];
  });
  const [draftStatus, setDraftStatus] = useState<"idle" | "saved" | "available">("idle");
  const [pendingDraft, setPendingDraft] = useState<SavedDraft | null>(null);
  const formRef = useRef<HTMLFormElement | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const submitKeyRef = useRef<string>("");

  const subtotal = useMemo(
    () => lineItems.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0),
    [lineItems],
  );
  const currency = data.company.currency || "SAR";
  const defaultTaxRate = Number(data.company.taxRate ?? 15);
  const defaultCountryCode = countryCodeFromTimezone(data.company.timezone);

  const existingOpenConv = useMemo(
    () =>
      resource === "conversations" && !state.record && selectedClientId
        ? data.conversations.find(
            (c) =>
              c.clientId === selectedClientId &&
              c.channel === selectedChannel &&
              c.status !== "resolved",
          )
        : undefined,
    [resource, state.record, selectedClientId, selectedChannel, data.conversations],
  );

  // Detect existing saved draft for new records
  useEffect(() => {
    if (state.record) return;
    try {
      const raw = window.localStorage.getItem(draftKey);
      if (!raw) return;
      const parsed = JSON.parse(raw) as SavedDraft;
      if (parsed && typeof parsed === "object" && parsed.fields && Date.now() - parsed.savedAt < 7 * 86400000) {
        const hasContent = Object.values(parsed.fields).some((v) => v && v.trim().length > 0);
        if (hasContent) {
          Promise.resolve().then(() => {
            setPendingDraft(parsed);
            setDraftStatus("available");
          });
        }
      }
    } catch {
      // ignore corrupted draft
    }
  }, [draftKey, state.record]);

  // Warn before unloading tab with unsaved changes
  useEffect(() => {
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!dirtyRef.current) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    };
  }, [dirtyRef]);

  const persistDraft = useCallback(
    (nextItems?: OrderItem[]) => {
      if (state.record || !formRef.current) return;
      const fd = new FormData(formRef.current);
      const fields: Record<string, string> = {};
      fd.forEach((v, k) => {
        if (typeof v === "string") fields[k] = v;
      });
      const payload: SavedDraft = {
        fields,
        items: ["orders", "invoices"].includes(resource) ? (nextItems ?? lineItems) : undefined,
        savedAt: Date.now(),
      };
      try {
        window.localStorage.setItem(draftKey, JSON.stringify(payload));
        setDraftStatus("saved");
      } catch {
        // ignore storage quota failure
      }
    },
    [draftKey, lineItems, resource, state.record],
  );

  const scheduleDraftSave = useCallback(
    (nextItems?: OrderItem[]) => {
      dirtyRef.current = true;
      if (state.record) return;
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = window.setTimeout(() => persistDraft(nextItems), 450);
    },
    [dirtyRef, persistDraft, state.record],
  );

  function restoreDraft() {
    if (!pendingDraft || !formRef.current) return;
    const form = formRef.current;
    for (const [key, val] of Object.entries(pendingDraft.fields)) {
      if (key === "clientId") setSelectedClientId(val);
      if (key === "channel") setSelectedChannel(val);
      const el = form.elements.namedItem(key);
      if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) {
        el.value = val;
      }
    }
    if (pendingDraft.items?.length) setLineItems(pendingDraft.items);
    setPendingDraft(null);
    setDraftStatus("saved");
    dirtyRef.current = true;
    notify("تمت استعادة المسودة غير المحفوظة");
  }

  function discardDraft() {
    try {
      window.localStorage.removeItem(draftKey);
    } catch {
      // ignore
    }
    setPendingDraft(null);
    setDraftStatus("idle");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError("");
    const form = new FormData(event.currentTarget);
    const values = Object.fromEntries(form) as Record<string, unknown>;
    if (resource === "clients") {
      const phone = String(values.phone || "").trim();
      if (phone) {
        const digits = phone.replace(/[^\d]/g, "");
        if (digits.length < 8 || digits.length > 15) {
          setError("رقم الهاتف غير صالح — تأكد من إدخال 8 إلى 15 رقماً مع رمز الدولة.");
          setSaving(false);
          return;
        }
      }
    }
    if (resource === "orders" || resource === "invoices") {
      values.items = lineItems.filter((item) => item.description.trim());
      if (resource === "orders") values.amount = subtotal || Number(values.amount || 0);
      else {
        values.subtotal = subtotal;
        values.tax = subtotal * (Number(values.taxRate ?? defaultTaxRate) / 100);
        values.total = subtotal + Number(values.tax);
        delete values.taxRate;
      }
    }
    // Stable idempotency key per form submission session to prevent double-submit duplicates
    if (!state.record && !submitKeyRef.current) {
      submitKeyRef.current =
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? `${resource}-${crypto.randomUUID()}`
          : `${resource}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    }
    try {
      await save(resource, values, state.record?.id, {
        idempotencyKey: submitKeyRef.current || undefined,
      });
      dirtyRef.current = false;
      try {
        window.localStorage.removeItem(draftKey);
      } catch {
        // ignore
      }
      if (resource === "conversations" && !state.record && String(values.initialMessage || "").trim()) {
        try {
          const syncRes = await fetch(
            `/api/conversations/sync?clientId=${encodeURIComponent(String(values.clientId || ""))}`,
            { cache: "no-store" },
          );
          if (syncRes.ok) {
            const syncJson = await syncRes.json();
            if (Array.isArray(syncJson.messages)) {
              const latest = syncJson.messages.at(-1);
              if (latest?.deliveryStatus === "failed") {
                notify(`فشل إرسال الرسالة: ${latest.errorMessage || "تحقق من إعدادات واتساب"}`, "error");
              }
            }
          }
        } catch {
          // ignore secondary sync failure
        }
        await refresh("conversations");
      }
      closeForm();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "تعذر الحفظ");
    } finally {
      setSaving(false);
    }
  }

  function updateItem(index: number, key: keyof OrderItem, input: string) {
    setLineItems((current) => {
      const next = current.map((item, itemIndex) =>
        itemIndex === index
          ? { ...item, [key]: key === "description" ? input : Math.max(key === "quantity" ? 1 : 0, Number(input) || 0) }
          : item,
      );
      scheduleDraftSave(next);
      return next;
    });
  }

  const clientOptions = (
    <select
      name="clientId"
      className="input"
      value={selectedClientId}
      onChange={(e) => {
        setSelectedClientId(e.target.value);
        scheduleDraftSave();
      }}
      required={resource === "conversations"}
    >
      <option value="">اختر العميل</option>
      {data.clients.map((client) => (
        <option key={client.id} value={client.id}>
          {client.companyName} — {client.name}
        </option>
      ))}
    </select>
  );

  return (
    <form
      ref={formRef}
      onSubmit={submit}
      onChange={() => scheduleDraftSave()}
      className="space-y-5 p-5 sm:p-6"
    >
      {pendingDraft && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--warning-border)] bg-[var(--warning-bg)] px-3.5 py-2.5 text-xs text-[var(--warning)]">
          <span className="flex items-center gap-2">
            <History size={15} />
            توجد مسودة غير محفوظة من محاولة سابقة.
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={restoreDraft}
              className="inline-flex items-center gap-1 rounded-lg bg-forest px-2.5 py-1 text-[11px] font-bold text-lime hover:opacity-90"
            >
              <RotateCcw size={12} />
              استعادة
            </button>
            <button
              type="button"
              onClick={discardDraft}
              className="rounded-lg px-2 py-1 text-[11px] font-semibold underline hover:opacity-80"
            >
              تجاهل
            </button>
          </div>
        </div>
      )}

      {resource === "clients" && (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="اسم جهة الاتصال" name="name" defaultValue={value("name")} required />
            <Field label="اسم الشركة / النشاط" name="companyName" defaultValue={value("companyName")} required />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="البريد الإلكتروني" name="email" type="email" defaultValue={value("email")} placeholder="client@company.com" />
            <Field label="حساب إنستغرام (اسم المستخدم أو الرابط)" name="instagramHandle" defaultValue={value("instagramHandle")} placeholder="@username أو instagram.com/username" />
          </div>
          <div>
            <label className="label" htmlFor="field-phone">رقم التواصل (دولي لواتساب)</label>
            <PhoneInput id="field-phone" name="phone" defaultValue={String(value("phone", ""))} defaultCountryCode={defaultCountryCode} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Select label="مصدر العميل" name="source" defaultValue={value("source", "manual")} options={{ manual: "إضافة يدوية", whatsapp: "واتساب", instagram: "إنستغرام", messenger: "ماسنجر", email: "البريد", web: "الموقع", referral: "توصية" }} />
            <Field label="وسوم ذكية (مفصولة بفاصلة)" name="tags" defaultValue={Array.isArray(value("tags", [])) ? (value("tags", []) as string[]).join(", ") : String(value("tags", ""))} placeholder="مثال: هوية بصرية, عميل متكرر, أولوية" />
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Select label="حالة العميل" name="status" defaultValue={value("status", "lead")} options={{ lead: "عميل محتمل", active: "نشط", at_risk: "يحتاج متابعة" }} />
            <Select label="التصنيف" name="segment" defaultValue={value("segment", "standard")} options={{ standard: "عادي", vip: "مميز" }} />
            <Field label={`قيمة التعاملات (${currency})`} name="lifetimeValue" type="number" defaultValue={value("lifetimeValue", 0)} />
          </div>
          <Area label="ملاحظات الحساب" name="notes" defaultValue={value("notes")} placeholder="تفضيلات العميل، الاتفاقات، وما يجب أن يعرفه الفريق..." />
        </>
      )}

      {resource === "orders" && (
        <>
          <Field label="عنوان الطلب" name="title" defaultValue={value("title")} placeholder="مثال: حملة إطلاق المتجر" required />
          <div className="grid gap-4 sm:grid-cols-2">
            <div><label className="label">العميل</label>{clientOptions}</div>
            <Select label="حالة التنفيذ" name="status" defaultValue={value("status", "new")} options={{ new: "جديد", confirmed: "مؤكد", in_progress: "قيد التنفيذ", completed: "مكتمل", cancelled: "ملغي" }} />
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Select label="قناة الطلب" name="channel" defaultValue={value("channel", "web")} options={{ web: "الموقع", whatsapp: "واتساب", email: "البريد", instagram: "إنستغرام", phone: "هاتف" }} />
            <Field label="موعد التسليم" name="dueDate" type="datetime-local" defaultValue={toLocalInput(value("dueDate") as string)} />
            <Field label="المسؤول" name="assignedTo" defaultValue={value("assignedTo", "غير معيّن")} />
          </div>
          <LineItems items={lineItems} updateItem={updateItem} setItems={setLineItems} subtotal={subtotal} currency={currency} />
          <Area label="ملاحظات التنفيذ" name="notes" defaultValue={value("notes")} />
        </>
      )}

      {resource === "invoices" && (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <Select label="نوع المستند" name="kind" defaultValue={value("kind", "invoice")} options={{ invoice: "فاتورة ضريبية", quote: "عرض سعر" }} />
            <div><label className="label">العميل</label>{clientOptions}</div>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Select label="الحالة" name="status" defaultValue={value("status", "draft")} options={{ draft: "مسودة", sent: "مُرسل", paid: "مدفوع", partially_paid: "مدفوع جزئياً", overdue: "متأخر", accepted: "مقبول", rejected: "مرفوض" }} />
            <Field label="تاريخ الإصدار" name="issueDate" type="datetime-local" defaultValue={toLocalInput(value("issueDate", new Date(formNow)) as string)} required />
            <Field label="الاستحقاق / صلاحية العرض" name="dueDate" type="datetime-local" defaultValue={toLocalInput(value("dueDate", new Date(formNow + 14 * 86400000)) as string)} required />
          </div>
          <LineItems items={lineItems} updateItem={updateItem} setItems={setLineItems} subtotal={subtotal} currency={currency} tax />
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="نسبة الضريبة %" name="taxRate" type="number" defaultValue={defaultTaxRate} />
            <Field label="المبلغ المدفوع" name="paidAmount" type="number" defaultValue={value("paidAmount", 0)} />
            <Select label="طريقة السداد" name="paymentMethod" defaultValue={value("paymentMethod", "تحويل بنكي")} options={{ "تحويل بنكي": "تحويل بنكي", "مدى": "مدى", "بطاقة ائتمانية": "بطاقة ائتمانية", "نقدي": "نقدي" }} />
          </div>
          <Area label="الشروط والملاحظات" name="notes" defaultValue={value("notes")} placeholder="شروط السداد، صلاحية العرض، أو نطاق التسليم..." />
        </>
      )}

      {resource === "appointments" && (
        <>
          <Field label="عنوان الموعد" name="title" defaultValue={value("title")} placeholder="مثال: مراجعة الحملة مع العميل" required />
          <div className="grid gap-4 sm:grid-cols-2">
            <div><label className="label">العميل</label>{clientOptions}</div>
            <Select label="نوع الموعد" name="type" defaultValue={value("type", "meeting")} options={{ meeting: "اجتماع", discovery: "مكالمة اكتشاف", review: "مراجعة", approval: "اعتماد", workshop: "ورشة عمل", shoot: "تصوير", follow_up: "متابعة", delivery: "تسليم" }} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="البداية" name="startsAt" type="datetime-local" defaultValue={toLocalInput(value("startsAt", new Date(formNow + 86400000)) as string)} required />
            <Field label="النهاية" name="endsAt" type="datetime-local" defaultValue={toLocalInput(value("endsAt", new Date(formNow + 90000000)) as string)} required />
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="الموظف المسؤول" name="staffName" defaultValue={value("staffName")} required />
            <Field label="المكان / الرابط" name="location" defaultValue={value("location", "عن بُعد")} />
            <Select label="الحالة" name="status" defaultValue={value("status", "scheduled")} options={{ scheduled: "مجدول", completed: "مكتمل", cancelled: "ملغي" }} />
          </div>
          <Area label="أجندة وملاحظات" name="notes" defaultValue={value("notes")} />
        </>
      )}

      {resource === "tasks" && (
        <>
          <input type="hidden" name="relatedType" value={String(value("relatedType", ""))} />
          <input type="hidden" name="relatedId" value={String(value("relatedId", ""))} />
          <Field label="عنوان المهمة" name="title" defaultValue={value("title")} required />
          <Area label="التفاصيل" name="description" defaultValue={value("description")} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Select label="الأولوية" name="priority" defaultValue={value("priority", "normal")} options={{ low: "منخفضة", normal: "عادية", high: "عالية", urgent: "عاجلة" }} />
            <Select label="الحالة" name="status" defaultValue={value("status", "open")} options={{ open: "مفتوحة", in_progress: "قيد التنفيذ", done: "منجزة" }} />
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Select label="التصنيف" name="category" defaultValue={value("category", "general")} options={{ general: "عام", collections: "تحصيل", sales: "مبيعات", delivery: "تسليم", operations: "عمليات", reporting: "تقارير" }} />
            <Field label="الموعد" name="dueAt" type="datetime-local" defaultValue={toLocalInput(value("dueAt", new Date(formNow + 86400000)) as string)} required />
            <Field label="المسؤول" name="assignedTo" defaultValue={value("assignedTo", "المدير")} />
          </div>
        </>
      )}

      {resource === "conversations" && (
        <>
          <div><label className="label">العميل</label>{clientOptions}</div>
          {existingOpenConv && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--warning-border)] bg-[var(--warning-bg)] px-3.5 py-2.5 text-xs text-[var(--warning)]">
              <span className="flex items-center gap-2">
                <AlertCircle size={15} />
                توجد محادثة مفتوحة بالفعل لهذا العميل: <b>{existingOpenConv.subject}</b>
              </span>
              <Link
                href={`/dashboard/inbox?client=${selectedClientId}`}
                onClick={closeForm}
                className="font-bold underline hover:opacity-80"
              >
                متابعة المحادثة الموحّدة
              </Link>
            </div>
          )}
          <Field label="موضوع المحادثة" name="subject" defaultValue={value("subject")} required />
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="label" htmlFor="field-channel">القناة</label>
              <select
                id="field-channel"
                name="channel"
                className="input"
                value={selectedChannel}
                onChange={(e) => {
                  setSelectedChannel(e.target.value);
                  scheduleDraftSave();
                }}
              >
                <option value="whatsapp">واتساب</option>
                <option value="messenger">ماسنجر</option>
                <option value="email">البريد</option>
                <option value="instagram">إنستغرام</option>
                <option value="web">الموقع</option>
              </select>
            </div>
            <Select label="الأولوية" name="priority" defaultValue={value("priority", "normal")} options={{ low: "منخفضة", normal: "عادية", high: "عالية", urgent: "عاجلة" }} />
            <Field label="المسؤول" name="assignee" defaultValue={value("assignee", "المساعد الذكي")} />
          </div>
          {!state.record && <Area label="الرسالة الأولى (اختياري)" name="initialMessage" defaultValue="" placeholder="اكتب رسالة افتتاحية للعميل..." />}
          {state.record && <Select label="الحالة" name="status" defaultValue={value("status", "open")} options={{ open: "مفتوحة", pending: "بانتظار العميل", resolved: "تم الحل" }} />}
        </>
      )}

      {error && (
        <p className="rounded-xl border border-[var(--danger-border)] bg-[var(--danger-bg)] px-4 py-3 text-sm text-[var(--danger)]">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4">
        <span className="text-[11px] text-muted">
          {!state.record && draftStatus === "saved" ? "✓ حُفظت المسودة تلقائياً" : ""}
        </span>
        <div className="flex items-center gap-2">
          <Button type="button" variant="ghost" onClick={onRequestClose}>
            إلغاء
          </Button>
          <Button type="submit" loading={saving}>
            {state.record ? "حفظ التعديلات" : "إنشاء وحفظ"}
          </Button>
        </div>
      </div>
    </form>
  );
}

function Field({ label, name, type = "text", defaultValue, required, placeholder }: { label: string; name: string; type?: string; defaultValue?: unknown; required?: boolean; placeholder?: string }) {
  return <div><label className="label" htmlFor={`field-${name}`}>{label}</label><input className={`input ${type === "number" || type === "email" ? "ltr" : ""}`} id={`field-${name}`} name={name} type={type} defaultValue={String(defaultValue ?? "")} required={required} placeholder={placeholder} min={type === "number" ? 0 : undefined} step={type === "number" ? "0.01" : undefined} /></div>;
}

function Select({ label, name, defaultValue, options }: { label: string; name: string; defaultValue?: unknown; options: Record<string, string> }) {
  return <div><label className="label" htmlFor={`field-${name}`}>{label}</label><select className="input" id={`field-${name}`} name={name} defaultValue={String(defaultValue ?? "")}>{Object.entries(options).map(([key, text]) => <option value={key} key={key}>{text}</option>)}</select></div>;
}

function Area({ label, name, defaultValue, placeholder }: { label: string; name: string; defaultValue?: unknown; placeholder?: string }) {
  return <div><label className="label" htmlFor={`field-${name}`}>{label}</label><textarea className="input min-h-24 resize-y" id={`field-${name}`} name={name} defaultValue={String(defaultValue ?? "")} placeholder={placeholder} /></div>;
}

function LineItems({ items, updateItem, setItems, subtotal, currency = "SAR", tax = false }: { items: OrderItem[]; updateItem: (index: number, key: keyof OrderItem, value: string) => void; setItems: React.Dispatch<React.SetStateAction<OrderItem[]>>; subtotal: number; currency?: string; tax?: boolean }) {
  return (
    <div className="rounded-2xl border border-line bg-[var(--surface-subtle)] p-4">
      <div className="mb-3 flex items-center justify-between">
        <span className="text-sm font-bold text-ink">بنود المستند</span>
        <Button type="button" size="sm" variant="ghost" onClick={() => setItems((current) => [...current, { description: "", quantity: 1, unitPrice: 0 }])}>
          <Plus size={14} />إضافة بند
        </Button>
      </div>
      <div className="space-y-2">
        {items.map((item, index) => (
          <div key={index} className="grid grid-cols-[1fr_64px_100px_32px] items-center gap-2">
            <input className="input bg-surface" value={item.description} onChange={(event) => updateItem(index, "description", event.target.value)} placeholder="وصف الخدمة أو المنتج" aria-label={`وصف البند ${index + 1}`} required />
            <input className="input ltr bg-surface px-2" type="number" min={1} value={item.quantity} onChange={(event) => updateItem(index, "quantity", event.target.value)} aria-label="الكمية" />
            <input className="input ltr bg-surface px-2" type="number" min={0} value={item.unitPrice} onChange={(event) => updateItem(index, "unitPrice", event.target.value)} aria-label="سعر الوحدة" />
            <button type="button" className="p-2 text-muted hover:text-[var(--danger)]" onClick={() => setItems((current) => (current.length === 1 ? current : current.filter((_, itemIndex) => itemIndex !== index)))} aria-label="حذف البند">
              <Trash2 size={15} />
            </button>
          </div>
        ))}
      </div>
      <div className="mt-4 flex justify-end border-t border-line pt-3">
        <div className="min-w-56 space-y-1 text-xs">
          <div className="flex justify-between text-muted">
            <span>المجموع الفرعي</span>
            <span className="ltr font-semibold text-ink">{subtotal.toLocaleString("en-US")} {currency}</span>
          </div>
          {tax && (
            <>
              <div className="flex justify-between text-muted">
                <span>الضريبة</span>
                <span>تُحسب حسب النسبة أدناه</span>
              </div>
              <div className="flex justify-between pt-1 text-sm font-bold text-ink">
                <span>الإجمالي قبل الضريبة</span>
                <span className="ltr">{subtotal.toLocaleString("en-US")} {currency}</span>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
