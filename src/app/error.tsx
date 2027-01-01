"use client";

import Link from "next/link";
import { useEffect } from "react";
import { AlertTriangle, Home, RotateCcw } from "lucide-react";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Mudeer AI runtime boundary:", error);
  }, [error]);

  return (
    <main className="flex min-h-screen items-center justify-center bg-canvas px-4 py-16 text-ink">
      <div className="w-full max-w-lg rounded-[24px] border border-line bg-surface p-8 text-center shadow-sm">
        <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-[var(--danger-soft,rgba(220,38,38,0.1))] text-[var(--danger)]">
          <AlertTriangle size={26} />
        </div>
        <h1 className="mt-5 text-2xl font-bold tracking-tight">حدث خطأ غير متوقع</h1>
        <p className="mt-2.5 text-sm leading-7 text-muted">
          تم حفظ بياناتك بأمان ولم يتأثر عملك. يمكنك إعادة المحاولة فوراً أو العودة إلى مركز القيادة.
        </p>
        {error.digest && (
          <p className="mt-3 font-mono text-[11px] text-muted" dir="ltr">
            Ref: {error.digest}
          </p>
        )}
        <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
          <button
            type="button"
            onClick={reset}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-emerald px-5 text-sm font-semibold text-white transition hover:opacity-95"
          >
            <RotateCcw size={16} />
            إعادة المحاولة
          </button>
          <Link
            href="/dashboard"
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-line bg-surface px-5 text-sm font-semibold text-ink transition hover:bg-[var(--surface-subtle)]"
          >
            <Home size={16} />
            العودة للوحة التحكم
          </Link>
        </div>
      </div>
    </main>
  );
}
