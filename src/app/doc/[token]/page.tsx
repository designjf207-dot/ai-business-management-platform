import type { Metadata } from "next";
import Link from "next/link";
import QRCode from "qrcode";
import { and, eq } from "drizzle-orm";
import { FileX2, QrCode, Sparkles } from "lucide-react";
import { db } from "@/db";
import { clients, companies, invoices } from "@/db/schema";
import { verifyDocumentShareToken } from "@/lib/share-link";
import { encodeZatcaPhase1Qr, isValidSaudiVat } from "@/lib/zatca-qr";
import { formatDate, formatMoney, statusLabels, whatsappWebUrl } from "@/lib/utils";
import { PublicDocActions } from "@/components/public-doc-actions";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "عرض مستند رسمي | مُدير الذكي",
  robots: { index: false, follow: false },
};

export default async function PublicDocumentPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const verified = verifyDocumentShareToken(token);

  if (!verified) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-canvas px-4 py-16 text-ink">
        <div className="w-full max-w-md rounded-[24px] border border-line bg-surface p-8 text-center shadow-sm">
          <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-[var(--danger-bg)] text-[var(--danger)]">
            <FileX2 size={26} />
          </div>
          <h1 className="mt-4 text-xl font-bold">الرابط غير صالح أو منتهي الصلاحية</h1>
          <p className="mt-2 text-xs leading-6 text-muted">
            تواصل مع مُصدر الفاتورة أو عرض السعر لإرسال رابط جديد محدّث.
          </p>
          <Link
            href="/"
            className="mt-6 inline-flex min-h-10 items-center justify-center rounded-xl bg-emerald px-5 text-xs font-bold text-white"
          >
            الانتقال إلى مُدير الذكي
          </Link>
        </div>
      </main>
    );
  }

  const [row] = await db
    .select({
      invoice: invoices,
      company: {
        name: companies.name,
        legalName: companies.legalName,
        currency: companies.currency,
        taxRate: companies.taxRate,
        preferences: companies.preferences,
      },
    })
    .from(invoices)
    .innerJoin(companies, eq(invoices.companyId, companies.id))
    .where(and(eq(invoices.id, verified.id), eq(invoices.companyId, verified.co)))
    .limit(1);

  if (!row) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-canvas px-4 py-16 text-ink">
        <div className="w-full max-w-md rounded-[24px] border border-line bg-surface p-8 text-center shadow-sm">
          <h1 className="text-xl font-bold">المستند غير موجود</h1>
          <p className="mt-2 text-xs text-muted">ربما تم حذف هذا المستند من مساحة عمل المُصدر.</p>
        </div>
      </main>
    );
  }

  const { invoice, company } = row;
  const [client] = invoice.clientId
    ? await db
        .select({ name: clients.name, companyName: clients.companyName, email: clients.email, phone: clients.phone })
        .from(clients)
        .where(and(eq(clients.id, invoice.clientId), eq(clients.companyId, verified.co)))
        .limit(1)
    : [];

  const prefs =
    company.preferences && typeof company.preferences === "object"
      ? (company.preferences as { taxNumber?: string; showMudeerBranding?: boolean })
      : {};
  const taxNumber = typeof prefs.taxNumber === "string" ? prefs.taxNumber.trim() : "";
  const showBranding = prefs.showMudeerBranding !== false;
  const balance = Math.max(0, Number(invoice.total) - Number(invoice.paidAmount));
  const taxPct =
    Number(invoice.subtotal) > 0
      ? Math.round((Number(invoice.tax) / Number(invoice.subtotal)) * 1000) / 10
      : Number(company.taxRate ?? 15);
  const docLabel = invoice.kind === "quote" ? "عرض سعر" : "فاتورة";

  let qrDataUrl = "";
  if (invoice.kind === "invoice" && taxNumber && isValidSaudiVat(taxNumber)) {
    try {
      const payload = encodeZatcaPhase1Qr({
        sellerName: company.legalName || company.name,
        vatNumber: taxNumber,
        timestamp: invoice.issueDate,
        totalWithVat: Number(invoice.total) || 0,
        vatTotal: Number(invoice.tax) || 0,
      });
      qrDataUrl = await QRCode.toDataURL(payload, {
        errorCorrectionLevel: "M",
        margin: 1,
        width: 148,
        color: { dark: "#103C35", light: "#FFFFFF" },
      });
    } catch {
      qrDataUrl = "";
    }
  }

  const waMessage = `مرحباً، بخصوص ${docLabel} رقم ${invoice.documentNumber} بمبلغ ${formatMoney(invoice.total, company.currency)}.`;
  const waUrl = whatsappWebUrl(client?.phone, waMessage);

  return (
    <main className="min-h-screen bg-canvas px-4 py-8 text-ink sm:py-12">
      <article className="mx-auto max-w-3xl rounded-[26px] border border-line bg-surface p-6 shadow-sm sm:p-10">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-forest pb-6">
          <div>
            <div className="flex size-12 items-center justify-center rounded-2xl bg-forest text-xl font-bold text-lime">
              {(company.name || "م").trim().slice(0, 1)}
            </div>
            <h1 className="mt-3 text-xl font-bold text-ink">{company.legalName}</h1>
            <p className="mt-1 text-xs text-muted">
              {invoice.kind === "quote" ? "عرض سعر رسمي" : "فاتورة"} · {company.currency}
              {taxNumber ? ` · الرقم الضريبي: ${taxNumber}` : ""}
            </p>
          </div>
          <div className="text-left">
            <span className="inline-flex rounded-full bg-[var(--success-bg)] px-3 py-1 text-[11px] font-bold text-emerald">
              {statusLabels[invoice.status] || invoice.status}
            </span>
            <p className="ltr mt-3 text-2xl font-bold text-ink">{invoice.documentNumber}</p>
            <p className="mt-1 text-[11px] text-muted">
              صالحة للعرض حتى {formatDate(new Date(verified.exp))}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-5 py-6 text-xs sm:grid-cols-2">
          <div>
            <p className="font-bold text-muted">مُصدر إلى</p>
            <p className="mt-2 text-sm font-bold text-ink">{client?.companyName || client?.name || "عميل"}</p>
            {client?.name && client.name !== client.companyName && (
              <p className="mt-1 text-muted">{client.name}</p>
            )}
            {client?.email && <p className="ltr mt-1 text-left text-muted">{client.email}</p>}
          </div>
          <div className="space-y-2 text-left">
            <p className="flex justify-between gap-4">
              <span className="text-muted">تاريخ الإصدار</span>
              <b>{formatDate(invoice.issueDate)}</b>
            </p>
            <p className="flex justify-between gap-4">
              <span className="text-muted">
                {invoice.kind === "quote" ? "صالح حتى" : "تاريخ الاستحقاق"}
              </span>
              <b>{formatDate(invoice.dueDate)}</b>
            </p>
            <p className="flex justify-between gap-4">
              <span className="text-muted">طريقة السداد</span>
              <b>{invoice.paymentMethod}</b>
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[440px] text-right text-xs">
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
                  <td className="px-3 py-4">{item.quantity}</td>
                  <td className="px-3 py-4">{formatMoney(item.unitPrice, company.currency)}</td>
                  <td className="px-4 py-4 text-left font-semibold">
                    {formatMoney(item.quantity * item.unitPrice, company.currency)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-6 flex flex-col-reverse items-start justify-between gap-5 sm:flex-row sm:items-end">
          {qrDataUrl && (
            <div className="flex items-center gap-3 rounded-2xl border border-line bg-[var(--surface-subtle)] p-3">
              <div className="overflow-hidden rounded-xl border border-line bg-white p-1.5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={qrDataUrl} alt="رمز QR للفاتورة" width={92} height={92} className="size-[92px]" />
              </div>
              <div className="max-w-[190px]">
                <p className="flex items-center gap-1.5 text-[11px] font-bold">
                  <QrCode size={13} className="text-emerald" />
                  رمز QR — المرحلة الأولى
                </p>
                <p className="mt-1 text-[10px] leading-4 text-muted">
                  صيغة TLV Base64 الأساسية للفاتورة.
                </p>
              </div>
            </div>
          )}

          <div className="w-full max-w-xs space-y-3 border-t border-line pt-4 text-xs sm:mr-auto">
            <p className="flex justify-between">
              <span className="text-muted">المجموع الفرعي</span>
              <b>{formatMoney(invoice.subtotal, company.currency)}</b>
            </p>
            <p className="flex justify-between">
              <span className="text-muted">الضريبة ({taxPct}%)</span>
              <b>{formatMoney(invoice.tax, company.currency)}</b>
            </p>
            <p className="flex justify-between border-t border-line pt-3 text-base">
              <span>الإجمالي</span>
              <b>{formatMoney(invoice.total, company.currency)}</b>
            </p>
            {invoice.kind === "invoice" && (
              <>
                <p className="flex justify-between text-emerald">
                  <span>المدفوع</span>
                  <b>{formatMoney(invoice.paidAmount, company.currency)}</b>
                </p>
                <p className="flex justify-between text-[var(--danger)]">
                  <span>المتبقي</span>
                  <b>{formatMoney(balance, company.currency)}</b>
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

        <PublicDocActions
          whatsappUrl={waUrl}
          acceptToken={token}
          initialStatus={invoice.status}
          isQuote={invoice.kind === "quote"}
        />

        {showBranding && (
          <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-dashed border-line pt-4 text-[10px] text-muted">
            <Link href="/" className="inline-flex items-center gap-1.5 font-bold text-emerald hover:underline">
              <Sparkles size={11} />
              صادرة عبر مُدير الذكي | Mudeer AI
            </Link>
            <span>نظام تشغيل الأعمال الذكي للشركات العربية</span>
          </div>
        )}
      </article>
    </main>
  );
}
