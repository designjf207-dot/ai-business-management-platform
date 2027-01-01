"use client";

import { useState } from "react";
import { CheckCircle2, MessageCircle, Printer } from "lucide-react";

export function PublicDocActions({
  whatsappUrl,
  acceptToken,
  initialStatus,
  isQuote,
}: {
  whatsappUrl?: string | null;
  acceptToken?: string;
  initialStatus?: string;
  isQuote?: boolean;
}) {
  const [accepted, setAccepted] = useState(initialStatus === "accepted");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  async function acceptQuote() {
    if (!acceptToken || accepted) return;
    setLoading(true);
    setErrorMsg("");
    try {
      const res = await fetch(`/api/doc/${acceptToken}/accept`, { method: "POST" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "تعذر تسجيل الموافقة");
      setAccepted(true);
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : "تعذر تسجيل الموافقة");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="no-print mt-7 space-y-3 border-t border-line pt-5">
      {isQuote && accepted && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald/25 bg-[var(--success-bg)] px-4 py-3 text-xs font-bold text-emerald">
          <CheckCircle2 size={16} />
          تم تسجيل موافقتك على عرض السعر بنجاح — تم إشعار المُصدر لإصدار الفاتورة.
        </div>
      )}
      {errorMsg && (
        <p className="rounded-xl border border-[var(--danger)]/25 bg-[var(--danger-bg)] px-4 py-2.5 text-xs font-semibold text-[var(--danger)]">
          {errorMsg}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-end gap-2.5">
        {isQuote && !accepted && acceptToken && (
          <button
            type="button"
            disabled={loading}
            onClick={acceptQuote}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-lime px-5 text-xs font-bold text-[#103C35] transition hover:opacity-95 disabled:opacity-60"
          >
            <CheckCircle2 size={15} />
            {loading ? "جارٍ تسجيل الموافقة..." : "أوافق على عرض السعر"}
          </button>
        )}
        {whatsappUrl && (
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#176B57] px-5 text-xs font-bold text-white transition hover:opacity-95"
          >
            <MessageCircle size={15} />
            تأكيد / استفسار عبر واتساب
          </a>
        )}
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-line bg-surface px-5 text-xs font-bold text-ink transition hover:bg-[var(--surface-subtle)]"
        >
          <Printer size={15} />
          طباعة / حفظ PDF
        </button>
      </div>
    </div>
  );
}
