"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import QRCode from "qrcode";
import {
  BellRing,
  Check,
  CheckCircle2,
  CircleDollarSign,
  Clock3,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Link2,
  ListChecks,
  Mail,
  MessageCircle,
  Plus,
  Printer,
  QrCode,
  ReceiptText,
  RefreshCw,
  Search,
  Sparkles,
  Wand2,
} from "lucide-react";
import { useWorkspace, type AnyRecord } from "./workspace-context";
import { Badge, Button, EmptyState, Modal, StatusBadge } from "@/components/ui";
import { SectionHeader } from "./shared";
import { RecordActions } from "./record-actions";
import { formatDate, formatMoney, gmailComposeUrl, statusLabels, whatsappWebUrl } from "@/lib/utils";
import { downloadCsv } from "@/lib/export";
import { encodeZatcaPhase1Qr, isValidSaudiVat } from "@/lib/zatca-qr";
import type { Invoice, Task } from "@/lib/types";

export function Billing() {
  const { data, openForm, save, refresh, notify } = useWorkspace();
  const [kind, setKind] = useState<"invoice" | "quote">("invoice");
  const [status, setStatus] = useState("all");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Invoice | null>(null);
  const [automationLoading, setAutomationLoading] = useState(false);

  const rows = data.invoices.filter(
    (item) =>
      item.kind === kind &&
      (status === "all" || item.status === status) &&
      `${item.documentNumber} ${data.clients.find((client) => client.id === item.clientId)?.companyName || ""}`
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  const invoices = data.invoices.filter((item) => item.kind === "invoice");
  const collected = invoices.reduce((sum, item) => sum + Number(item.paidAmount), 0);
  const outstanding = invoices
    .filter((item) => !["paid", "draft", "cancelled"].includes(item.status))
    .reduce((sum, item) => sum + Math.max(0, Number(item.total) - Number(item.paidAmount)), 0);
  const overdue = invoices.filter((item) => item.status === "overdue");
  const openQuotes = data.invoices
    .filter((item) => item.kind === "quote" && item.status === "sent")
    .reduce((sum, item) => sum + Number(item.total), 0);

  async function runAutomation() {
    setAutomationLoading(true);
    try {
      const response = await fetch("/api/automation/run", { method: "POST" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      await Promise.all([refresh("invoices"), refresh("tasks"), refresh("clients"), refresh("conversations")]);
      notify(
        result.failed
          ? `حُفظت المتابعات داخلياً، لكن فشل تسليم ${result.failed} عبر webhook`
          : result.delivered
            ? `سلّم webhook ${result.delivered} تذكيرات، وحُفظت المتابعات`
            : result.created
              ? `جهّز المحرك ${result.created} إجراءات تلقائية (فواتير، عملاء، SLA، طلبات، مواعيد)`
              : "كل السجلات محدثة؛ لا توجد متابعات جديدة",
        result.failed ? "error" : "success",
      );
    } catch (error) {
      notify(error instanceof Error ? error.message : "تعذر تشغيل الأتمتة", "error");
    } finally {
      setAutomationLoading(false);
    }
  }

  function exportRows() {
    downloadCsv(`mudir-${kind}.csv`, [
      ["الرقم", "العميل", "الحالة", "الإصدار", "الاستحقاق", "المجموع", "الضريبة", "الإجمالي", "المدفوع"],
      ...rows.map((item) => [
        item.documentNumber,
        data.clients.find((client) => client.id === item.clientId)?.companyName,
        item.status,
        formatDate(item.issueDate),
        formatDate(item.dueDate),
        item.subtotal,
        item.tax,
        item.total,
        item.paidAmount,
      ]),
    ]);
    notify("تم تصدير المستندات");
  }

  return (
    <div>
      <SectionHeader
        eyebrow="الفواتير وعروض الأسعار"
        title="الفوترة والتحصيل"
        description="أنشئ العرض والفاتورة برمز QR، شاركها بضغطة واحدة عبر واتساب، وسجّل الدفعات بسهولة."
        action={
          <>
            <Button variant="secondary" onClick={exportRows}>
              <Download size={16} />
              تصدير
            </Button>
            <Button onClick={() => openForm("invoices", undefined, { kind })}>
              <Plus size={16} />
              {kind === "invoice" ? "فاتورة جديدة" : "عرض سعر"}
            </Button>
          </>
        }
      />

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: "التحصيل المسجل", value: formatMoney(collected, data.company.currency), icon: <CircleDollarSign size={18} />, tone: "text-emerald" },
          { label: "الرصيد المستحق", value: formatMoney(outstanding, data.company.currency), icon: <Clock3 size={18} />, tone: "text-[var(--warning)]" },
          { label: "فواتير متأخرة", value: String(overdue.length), icon: <BellRing size={18} />, tone: "text-[var(--danger)]" },
          { label: "عروض مفتوحة", value: formatMoney(openQuotes, data.company.currency), icon: <FileText size={18} />, tone: "text-ink" },
        ].map((item) => (
          <div key={item.label} className="panel p-4">
            <span className={`mb-3 inline-block ${item.tone}`}>{item.icon}</span>
            <p className="truncate text-lg font-bold text-ink sm:text-xl">{item.value}</p>
            <p className="mt-1 text-[11px] text-muted">{item.label}</p>
          </div>
        ))}
      </div>

      <section className="mb-5 flex flex-col items-start justify-between gap-4 rounded-[20px] border border-emerald/25 bg-[var(--success-bg)] p-4 sm:flex-row sm:items-center sm:px-5">
        <div className="flex gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-forest text-lime">
            <Wand2 size={19} />
          </span>
          <div>
            <p className="text-sm font-bold text-ink">محرك الأتمتة والمتابعة الذكية</p>
            <p className="mt-1 text-xs leading-5 text-muted">
              يفحص الفواتير المتأخرة، العملاء الخاملين، محادثات SLA، الطلبات القريبة، والمواعيد القادمة — وينشئ متابعات غير مكررة تلقائياً.
            </p>
          </div>
        </div>
        <Button variant="secondary" loading={automationLoading} onClick={runAutomation} className="shrink-0">
          <RefreshCw size={15} />
          تشغيل الفحص الآن
        </Button>
      </section>

      <section className="panel overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-line p-4 lg:flex-row lg:items-center">
          <div className="flex rounded-xl bg-[var(--surface-subtle)] p-1">
            <button
              onClick={() => {
                setKind("invoice");
                setStatus("all");
              }}
              className={`rounded-lg px-4 py-2 text-xs font-semibold transition ${
                kind === "invoice" ? "bg-surface text-ink shadow-sm" : "text-muted hover:text-ink"
              }`}
            >
              الفواتير <span className="mr-1 opacity-60">{invoices.length}</span>
            </button>
            <button
              onClick={() => {
                setKind("quote");
                setStatus("all");
              }}
              className={`rounded-lg px-4 py-2 text-xs font-semibold transition ${
                kind === "quote" ? "bg-surface text-ink shadow-sm" : "text-muted hover:text-ink"
              }`}
            >
              عروض الأسعار{" "}
              <span className="mr-1 opacity-60">{data.invoices.filter((item) => item.kind === "quote").length}</span>
            </button>
          </div>
          <div className="relative flex-1">
            <Search size={15} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted" />
            <input
              className="input pr-9"
              placeholder="رقم المستند أو اسم العميل..."
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
          <select className="input lg:w-40" value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="all">كل الحالات</option>
            {(kind === "invoice"
              ? ["draft", "sent", "partially_paid", "paid", "overdue"]
              : ["draft", "sent", "accepted", "rejected"]
            ).map((item) => (
              <option key={item} value={item}>
                {statusLabels[item]}
              </option>
            ))}
          </select>
        </div>

        {rows.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[850px] text-right">
              <thead className="bg-[var(--surface-subtle)] text-[11px] text-muted">
                <tr>
                  <th className="px-5 py-3 font-medium">المستند</th>
                  <th className="px-3 py-3 font-medium">العميل</th>
                  <th className="px-3 py-3 font-medium">الحالة</th>
                  <th className="px-3 py-3 font-medium">الاستحقاق</th>
                  <th className="px-3 py-3 font-medium">الإجمالي</th>
                  <th className="px-3 py-3 font-medium">المتبقي</th>
                  <th className="px-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((item) => (
                  <tr
                    key={item.id}
                    onClick={() => setSelected(item)}
                    className="cursor-pointer transition hover:bg-[var(--surface-subtle)]"
                  >
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-3">
                        <span className="flex size-9 items-center justify-center rounded-xl bg-[var(--success-bg)] text-emerald">
                          <ReceiptText size={16} />
                        </span>
                        <div>
                          <p className="ltr text-xs font-bold text-ink">{item.documentNumber}</p>
                          <p className="mt-1 text-[10px] text-muted">أُصدر {formatDate(item.issueDate)}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-4 text-xs font-medium text-ink">
                      {data.clients.find((client) => client.id === item.clientId)?.companyName || "غير مرتبط"}
                    </td>
                    <td className="px-3 py-4">
                      <StatusBadge status={item.status} />
                      {item.reminderStage > 0 && item.status !== "paid" && (
                        <p className="mt-1.5 text-[9px] text-muted">{item.reminderStage} تذكيرات مجهزة</p>
                      )}
                    </td>
                    <td className="px-3 py-4 text-xs text-muted">{formatDate(item.dueDate)}</td>
                    <td className="px-3 py-4 text-xs font-bold text-ink">
                      {formatMoney(item.total, data.company.currency)}
                    </td>
                    <td className="px-3 py-4 text-xs font-semibold text-ink">
                      {item.kind === "quote"
                        ? "—"
                        : formatMoney(Math.max(0, Number(item.total) - Number(item.paidAmount)), data.company.currency)}
                    </td>
                    <td className="px-3">
                      <RecordActions resource="invoices" record={item as unknown as AnyRecord} compact />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            icon={<ReceiptText />}
            title={data.invoices.length ? "لا توجد مستندات مطابقة" : kind === "invoice" ? "أنشئ أول فاتورة" : "لا توجد عروض أسعار"}
            description={
              data.invoices.length
                ? "غيّر نوع المستند أو الحالة أو عبارة البحث."
                : "أضف بنود الخدمة والضريبة وموعد الاستحقاق، ثم اطبع المستند أو صدّره."
            }
            action={
              <Button onClick={() => openForm("invoices", undefined, { kind })}>
                <Plus size={15} />
                مستند جديد
              </Button>
            }
          />
        )}
      </section>

      <InvoiceDetail
        invoice={selected}
        onClose={() => setSelected(null)}
        onUpdated={async (values, id) => {
          await save("invoices", values, id);
          setSelected(null);
        }}
      />
    </div>
  );
}

function InvoiceDetail({
  invoice,
  onClose,
  onUpdated,
}: {
  invoice: Invoice | null;
  onClose: () => void;
  onUpdated: (values: Record<string, unknown>, id: string) => Promise<void>;
}) {
  const { data, notify } = useWorkspace();
  const [loading, setLoading] = useState(false);
  const [partialAmount, setPartialAmount] = useState("");
  const [qrState, setQrState] = useState<{ payload: string; url: string }>({ payload: "", url: "" });
  const [copiedKey, setCopiedKey] = useState<"" | "summary" | "qr" | "share">("");
  const [shareUrl, setShareUrl] = useState("");
  const [sharingLink, setSharingLink] = useState(false);

  const prefs =
    data.company.preferences && typeof data.company.preferences === "object"
      ? (data.company.preferences as { taxNumber?: string; showMudeerBranding?: boolean })
      : {};
  const taxNumber = typeof prefs.taxNumber === "string" ? prefs.taxNumber.trim() : "";
  const showBranding = prefs.showMudeerBranding !== false;
  const hasValidVat = Boolean(taxNumber && isValidSaudiVat(taxNumber));

  let zatcaPayload = "";
  if (invoice && invoice.kind === "invoice" && hasValidVat) {
    try {
      zatcaPayload = encodeZatcaPhase1Qr({
        sellerName: data.company.legalName || data.company.name,
        vatNumber: taxNumber,
        timestamp: invoice.issueDate,
        totalWithVat: Number(invoice.total) || 0,
        vatTotal: Number(invoice.tax) || 0,
      });
    } catch {
      zatcaPayload = "";
    }
  }

  useEffect(() => {
    let active = true;
    if (!zatcaPayload) return;
    QRCode.toDataURL(zatcaPayload, {
      errorCorrectionLevel: "M",
      margin: 1,
      width: 148,
      color: { dark: "#103C35", light: "#FFFFFF" },
    })
      .then((url) => {
        if (active) setQrState({ payload: zatcaPayload, url });
      })
      .catch(() => {
        if (active) setQrState({ payload: zatcaPayload, url: "" });
      });
    return () => {
      active = false;
    };
  }, [zatcaPayload]);

  const qrDataUrl = zatcaPayload && qrState.payload === zatcaPayload ? qrState.url : "";

  if (!invoice) return null;

  const client = data.clients.find((item) => item.id === invoice.clientId);
  const balance = Math.max(0, Number(invoice.total) - Number(invoice.paidAmount));
  async function action(values: Record<string, unknown>) {
    setLoading(true);
    try {
      await onUpdated(values, invoice!.id);
      setPartialAmount("");
    } finally {
      setLoading(false);
    }
  }

  const taxPct =
    Number(invoice.subtotal) > 0
      ? Math.round((Number(invoice.tax) / Number(invoice.subtotal)) * 1000) / 10
      : Number(data.company.taxRate ?? 15);
  const logoChar = (data.company.name || "م").trim().slice(0, 1);
  const docLabel = invoice.kind === "quote" ? "عرض سعر" : "فاتورة";
  const shareText = `مرحباً ${client?.name || ""}،\nنرسل لكم تفاصيل ${docLabel} رقم ${invoice.documentNumber} من ${data.company.legalName}:\n• الإجمالي: ${formatMoney(invoice.total, data.company.currency)}\n${
    invoice.kind === "invoice"
      ? `• المدفوع: ${formatMoney(invoice.paidAmount, data.company.currency)}\n• المتبقي: ${formatMoney(balance, data.company.currency)}\n• تاريخ الاستحقاق: ${formatDate(invoice.dueDate)}`
      : `• صالح حتى: ${formatDate(invoice.dueDate)}`
  }${shareUrl ? `\n• عرض المستند مباشرة: ${shareUrl}` : ""}${showBranding ? "\n\n— صادرة عبر مُدير الذكي" : "\nشكراً لتعاملكم معنا."}`;
  const waShareUrl = whatsappWebUrl(client?.phone, shareText);
  const emailShareUrl = gmailComposeUrl(
    client?.email,
    `${docLabel} رقم ${invoice.documentNumber} — ${data.company.name}`,
    shareText,
  );

  function submitPartial() {
    const add = Number(partialAmount);
    if (!Number.isFinite(add) || add <= 0) {
      notify("أدخل مبلغاً صحيحاً أكبر من صفر", "error");
      return;
    }
    const nextPaid = Math.min(Number(invoice!.total), Number(invoice!.paidAmount) + add);
    action({ paidAmount: nextPaid, status: nextPaid >= Number(invoice!.total) ? "paid" : "partially_paid" });
  }

  async function copyText(text: string, key: "summary" | "qr" | "share") {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      notify(
        key === "qr"
          ? "تم نسخ رمز ZATCA TLV/Base64"
          : key === "share"
            ? "تم نسخ رابط الفاتورة العام (صالح 30 يوماً)"
            : "تم نسخ ملخص المستند",
      );
      window.setTimeout(() => setCopiedKey(""), 1800);
    } catch {
      notify("تعذر النسخ تلقائياً", "error");
    }
  }

  async function generateShareLink() {
    setSharingLink(true);
    try {
      const res = await fetch(`/api/invoices/${invoice!.id}/share`, { method: "POST" });
      const json = await res.json();
      if (!res.ok || !json.url) throw new Error(json.error || "تعذر إنشاء الرابط");
      setShareUrl(json.url);
      await copyText(json.url, "share");
    } catch (error) {
      notify(error instanceof Error ? error.message : "تعذر إنشاء رابط المشاركة", "error");
    } finally {
      setSharingLink(false);
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`${docLabel} ${invoice.documentNumber}`}
      description="معاينة المستند كما سيظهر عند الطباعة أو الحفظ PDF أو المشاركة مع العميل."
      wide
      className="print-document"
    >
      <div className="p-5 sm:p-8">
        <div className="flex items-start justify-between border-b-2 border-forest pb-6">
          <div>
            <div className="flex size-11 items-center justify-center rounded-xl bg-forest text-lg font-bold text-lime">
              {logoChar}
            </div>
            <h3 className="mt-3 text-lg font-bold text-ink">{data.company.legalName}</h3>
            <p className="mt-1 text-xs text-muted">
              {invoice.kind === "quote" ? "عرض سعر" : "فاتورة ضريبية"} · {data.company.currency}
              {taxNumber ? ` · الرقم الضريبي: ${taxNumber}` : ""}
            </p>
          </div>
          <div className="text-left">
            <Badge tone={invoice.kind === "quote" ? "violet" : "green"}>
              {invoice.kind === "quote" ? "عرض سعر" : "فاتورة ضريبية"}
            </Badge>
            <p className="ltr mt-3 text-xl font-bold text-ink">{invoice.documentNumber}</p>
            <div className="mt-2">
              <StatusBadge status={invoice.status} />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-5 py-6 text-xs sm:grid-cols-2">
          <div>
            <p className="font-bold text-muted">مُصدر إلى</p>
            <p className="mt-2 text-sm font-bold text-ink">{client?.companyName || "عميل"}</p>
            <p className="mt-1 text-muted">{client?.name}</p>
            <p className="ltr mt-1 text-left text-muted">{client?.email}</p>
          </div>
          <div className="space-y-2 text-left">
            <p className="flex justify-between gap-4">
              <span className="text-muted">تاريخ الإصدار</span>
              <b className="text-ink">{formatDate(invoice.issueDate)}</b>
            </p>
            <p className="flex justify-between gap-4">
              <span className="text-muted">{invoice.kind === "quote" ? "صالح حتى" : "تاريخ الاستحقاق"}</span>
              <b className="text-ink">{formatDate(invoice.dueDate)}</b>
            </p>
            <p className="flex justify-between gap-4">
              <span className="text-muted">طريقة السداد</span>
              <b className="text-ink">{invoice.paymentMethod}</b>
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[420px] text-right text-xs">
            <thead className="bg-[var(--surface-subtle)] text-muted">
              <tr>
                <th className="rounded-r-lg px-4 py-3 font-semibold">البيان</th>
                <th className="px-3 py-3 font-semibold">الكمية</th>
                <th className="px-3 py-3 font-semibold">سعر الوحدة</th>
                <th className="rounded-l-lg px-4 py-3 text-left font-semibold">الإجمالي</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {invoice.items.map((item, index) => (
                <tr key={index}>
                  <td className="px-4 py-4 font-medium text-ink">{item.description}</td>
                  <td className="px-3 py-4 text-ink">{item.quantity}</td>
                  <td className="px-3 py-4 text-ink">{formatMoney(item.unitPrice, data.company.currency)}</td>
                  <td className="px-4 py-4 text-left font-semibold text-ink">
                    {formatMoney(item.quantity * item.unitPrice, data.company.currency)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-5 flex flex-col-reverse items-start justify-between gap-5 sm:flex-row sm:items-end">
          {/* ZATCA Phase-1 QR panel */}
          {invoice.kind === "invoice" && (
            <div className="w-full sm:w-auto">
              {qrDataUrl ? (
                <div className="flex items-center gap-3.5 rounded-2xl border border-line bg-[var(--surface-subtle)] p-3">
                  <div className="shrink-0 overflow-hidden rounded-xl border border-line bg-white p-1.5">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={qrDataUrl} alt="رمز QR للفاتورة" width={88} height={88} className="block size-[88px]" />
                  </div>
                  <div className="min-w-0 max-w-[200px]">
                    <p className="flex items-center gap-1.5 text-[11px] font-bold text-ink">
                      <QrCode size={13} className="text-emerald" />
                      رمز QR — المرحلة الأولى
                    </p>
                    <p className="mt-1 text-[10px] leading-4 text-muted">
                      صيغة TLV Base64 الأساسية (ليس اعتماداً تشفيرياً للمرحلة الثانية ZATCA).
                    </p>
                    <button
                      type="button"
                      onClick={() => copyText(zatcaPayload, "qr")}
                      className="no-print mt-2 inline-flex items-center gap-1 text-[10px] font-bold text-emerald hover:underline"
                    >
                      {copiedKey === "qr" ? <Check size={11} /> : <Copy size={11} />}
                      {copiedKey === "qr" ? "تم النسخ" : "نسخ Base64"}
                    </button>
                  </div>
                </div>
              ) : (
                <Link
                  href="/dashboard/settings"
                  onClick={onClose}
                  className="no-print inline-flex items-center gap-2 rounded-xl border border-dashed border-line bg-[var(--surface-subtle)] px-3.5 py-2.5 text-[11px] text-muted transition hover:border-emerald hover:text-ink"
                >
                  <QrCode size={15} className="text-emerald" />
                  <span>أضف الرقم الضريبي (15 رقماً) في الإعدادات لتوليد QR الفاتورة تلقائياً</span>
                </Link>
              )}
            </div>
          )}

          <div className="w-full max-w-xs space-y-3 border-t border-line pt-4 text-xs sm:mr-auto">
            <p className="flex justify-between">
              <span className="text-muted">المجموع الفرعي</span>
              <b className="text-ink">{formatMoney(invoice.subtotal, data.company.currency)}</b>
            </p>
            <p className="flex justify-between">
              <span className="text-muted">الضريبة ({taxPct}%)</span>
              <b className="text-ink">{formatMoney(invoice.tax, data.company.currency)}</b>
            </p>
            <p className="flex justify-between border-t border-line pt-3 text-base text-ink">
              <span>الإجمالي</span>
              <b>{formatMoney(invoice.total, data.company.currency)}</b>
            </p>
            {invoice.kind === "invoice" && (
              <>
                <p className="flex justify-between text-emerald">
                  <span>المدفوع</span>
                  <b>{formatMoney(invoice.paidAmount, data.company.currency)}</b>
                </p>
                <p className="flex justify-between text-[var(--danger)]">
                  <span>المتبقي</span>
                  <b>{formatMoney(balance, data.company.currency)}</b>
                </p>
              </>
            )}
          </div>
        </div>

        {invoice.notes && (
          <div className="mt-6 rounded-xl bg-[var(--surface-subtle)] p-4 text-xs leading-6 text-muted">
            <b className="mb-1 block text-ink">الشروط والملاحظات</b>
            {invoice.notes}
          </div>
        )}

        {showBranding && (
          <div className="mt-6 flex items-center justify-between border-t border-dashed border-line pt-3 text-[10px] text-muted">
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <Sparkles size={11} className="text-emerald" />
              صادرة عبر مُدير الذكي | Mudeer AI
            </span>
            <span className="ltr">ai-business-management-platform-navy.vercel.app</span>
          </div>
        )}

        {invoice.kind === "invoice" && balance > 0 && (
          <div className="no-print mt-5 flex flex-wrap items-center gap-2 rounded-xl border border-line bg-[var(--surface-subtle)] p-3 text-xs">
            <span className="font-semibold text-ink">تسجيل دفعة جزئية:</span>
            <input
              type="number"
              min={1}
              max={balance}
              step="0.01"
              className="input ltr w-32 py-1.5 text-xs"
              value={partialAmount}
              onChange={(e) => setPartialAmount(e.target.value)}
              placeholder={String(Math.round(balance))}
            />
            <Button size="sm" variant="secondary" loading={loading} disabled={!partialAmount} onClick={submitPartial}>
              حفظ الدفعة
            </Button>
          </div>
        )}

        <div className="no-print mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-5">
          <div className="flex flex-wrap gap-2">
            {waShareUrl && (
              <a
                href={waShareUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--success-bg)] px-3 py-2 text-xs font-bold text-emerald transition hover:opacity-90"
              >
                <MessageCircle size={14} />
                إرسال عبر واتساب
              </a>
            )}
            {emailShareUrl && (
              <a
                href={emailShareUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-[var(--surface-subtle)] px-3 py-2 text-xs font-bold text-ink transition hover:opacity-90"
              >
                <Mail size={14} />
                إرسال عبر البريد
              </a>
            )}
            <Button variant="ghost" size="sm" onClick={() => copyText(shareText, "summary")}>
              {copiedKey === "summary" ? <Check size={14} /> : <Copy size={14} />}
              {copiedKey === "summary" ? "نُسخ" : "نسخ الملخص"}
            </Button>
            <Button variant="secondary" size="sm" loading={sharingLink} onClick={generateShareLink}>
              {copiedKey === "share" ? <Check size={14} /> : <Link2 size={14} />}
              {copiedKey === "share" ? "نُسخ الرابط" : "رابط للعميل"}
            </Button>
            {shareUrl && (
              <a
                href={shareUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded-xl px-2.5 py-2 text-xs font-semibold text-emerald hover:underline"
              >
                <ExternalLink size={13} />
                معاينة
              </a>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => window.print()}>
              <Printer size={15} />
              طباعة / PDF
            </Button>
            {invoice.kind === "invoice" && balance > 0 && (
              <Button loading={loading} onClick={() => action({ paidAmount: invoice.total, status: "paid" })}>
                <CheckCircle2 size={15} />
                تسجيل سداد كامل
              </Button>
            )}
            {invoice.kind === "quote" && invoice.status !== "accepted" && (
              <Button loading={loading} onClick={() => action({ status: "accepted" })}>
                <Check size={15} />
                تسجيل قبول العرض
              </Button>
            )}
            {invoice.kind === "quote" && (
              <Button variant="lime" loading={loading} onClick={() => action({ kind: "invoice", status: "sent" })}>
                <ReceiptText size={15} />
                تحويل إلى فاتورة
              </Button>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
}

export function Tasks() {
  const { data, openForm, save } = useWorkspace();
  const [filter, setFilter] = useState("open");
  const [query, setQuery] = useState("");
  const [busyId, setBusyId] = useState("");

  const rows = data.tasks.filter((task) => {
    const overdue = new Date(task.dueAt) < new Date() && task.status !== "done";
    const today = new Date(task.dueAt).toDateString() === new Date().toDateString();
    return (
      (filter === "all" ||
        (filter === "open" && task.status !== "done") ||
        (filter === "done" && task.status === "done") ||
        (filter === "overdue" && overdue) ||
        (filter === "today" && today && task.status !== "done")) &&
      `${task.title} ${task.description} ${task.assignedTo}`.toLowerCase().includes(query.toLowerCase())
    );
  });

  async function toggle(task: Task) {
    setBusyId(task.id);
    try {
      await save("tasks", { status: task.status === "done" ? "open" : "done" }, task.id);
    } catch {
      /* state rolled back */
    } finally {
      setBusyId("");
    }
  }

  return (
    <div>
      <SectionHeader
        eyebrow="التنفيذ والمتابعة"
        title="المهام والمتابعات"
        description="قائمة تشغيل تجمع عمل الفريق مع ما يكتشفه المساعد من الرسائل والفواتير والاستحقاقات."
        action={
          <Button onClick={() => openForm("tasks")}>
            <Plus size={16} />
            مهمة جديدة
          </Button>
        }
      />

      <div className="mb-5 grid grid-cols-3 gap-3">
        {[
          { label: "مفتوحة", value: data.tasks.filter((item) => item.status !== "done").length, tone: "text-ink" },
          { label: "متأخرة", value: data.tasks.filter((item) => item.status !== "done" && new Date(item.dueAt) < new Date()).length, tone: "text-[var(--danger)]" },
          { label: "أُنجزت", value: data.tasks.filter((item) => item.status === "done").length, tone: "text-emerald" },
        ].map((item) => (
          <div className="panel p-4" key={item.label}>
            <p className={`text-2xl font-bold ${item.tone}`}>{item.value}</p>
            <p className="mt-1 text-[11px] text-muted">{item.label}</p>
          </div>
        ))}
      </div>

      <section className="panel overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-line p-4 sm:flex-row">
          <div className="no-scrollbar flex gap-1 overflow-x-auto rounded-xl bg-[var(--surface-subtle)] p-1">
            {[
              ["open", "المفتوحة"],
              ["today", "اليوم"],
              ["overdue", "المتأخرة"],
              ["done", "المنجزة"],
              ["all", "الكل"],
            ].map(([key, label]) => (
              <button
                key={key}
                onClick={() => setFilter(key)}
                className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  filter === key ? "bg-surface text-ink shadow-sm" : "text-muted hover:text-ink"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="relative flex-1">
            <Search size={15} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted" />
            <input
              className="input pr-9"
              placeholder="ابحث في المهام أو المسؤول..."
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
        </div>

        {rows.length ? (
          <div className="divide-y divide-line">
            {rows.map((task) => {
              const overdue = new Date(task.dueAt) < new Date() && task.status !== "done";
              return (
                <div
                  key={task.id}
                  className={`group flex items-start gap-3 px-4 py-4 transition hover:bg-[var(--surface-subtle)] sm:px-5 ${
                    task.status === "done" ? "opacity-60" : ""
                  }`}
                >
                  <button
                    disabled={busyId === task.id}
                    onClick={() => toggle(task)}
                    className={`mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-md border transition ${
                      task.status === "done"
                        ? "border-emerald bg-emerald text-white"
                        : "border-line hover:border-emerald hover:bg-[var(--success-bg)]"
                    }`}
                    aria-label={task.status === "done" ? "إعادة فتح المهمة" : "إنجاز المهمة"}
                  >
                    {task.status === "done" && <Check size={13} />}
                  </button>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className={`text-[13px] font-bold text-ink ${task.status === "done" ? "line-through" : ""}`}>
                        {task.title}
                      </p>
                      {task.source !== "manual" && (
                        <Badge tone="green">
                          <Sparkles size={10} />
                          {task.source === "automation" ? "أتمتة" : task.source === "inbox" ? "من الرسائل" : "المساعد"}
                        </Badge>
                      )}
                    </div>
                    {task.description && (
                      <p className="mt-1.5 line-clamp-2 text-xs leading-5 text-muted">{task.description}</p>
                    )}
                    <div className="mt-2.5 flex flex-wrap items-center gap-3 text-[10px]">
                      <StatusBadge status={task.priority} />
                      <span className={overdue ? "font-semibold text-[var(--danger)]" : "text-muted"}>
                        {overdue ? "متأخرة · " : ""}
                        {formatDate(task.dueAt, "ar-SA", true)}
                      </span>
                      <span className="text-muted">{task.assignedTo}</span>
                    </div>
                  </div>
                  <div className="opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100">
                    <RecordActions resource="tasks" record={task as unknown as AnyRecord} compact />
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <EmptyState
            icon={<ListChecks />}
            title={data.tasks.length ? "لا مهام في هذه القائمة" : "قائمة مهامك جاهزة"}
            description={
              data.tasks.length
                ? "غيّر المرشح أو امسح البحث."
                : "أضف مهمة، أو اسأل المساعد أن ينشئها من عبارة مثل «ذكّرني بمتابعة العميل غداً»."
            }
            action={
              <Button onClick={() => openForm("tasks")}>
                <Plus size={15} />
                مهمة جديدة
              </Button>
            }
          />
        )}
      </section>
    </div>
  );
}
