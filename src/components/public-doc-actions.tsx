"use client";

import { MessageCircle, Printer } from "lucide-react";

export function PublicDocActions({ whatsappUrl }: { whatsappUrl?: string | null }) {
  return (
    <div className="no-print mt-7 flex flex-wrap items-center justify-end gap-2.5 border-t border-line pt-5">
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
  );
}
