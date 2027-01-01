import Link from "next/link";
import { ArrowRight, Compass, Home } from "lucide-react";

export default function NotFoundPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-canvas px-4 py-16 text-ink">
      <div className="w-full max-w-lg rounded-[24px] border border-line bg-surface p-8 text-center shadow-sm">
        <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-forest text-lime">
          <Compass size={26} />
        </div>
        <p className="mt-4 font-mono text-xs font-bold tracking-widest text-emerald" dir="ltr">
          404
        </p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight">الصفحة غير موجودة</h1>
        <p className="mt-2.5 text-sm leading-7 text-muted">
          ربما تغيّر رابط الصفحة أو لم تعد متاحة. يمكنك العودة مباشرة إلى لوحة القيادة أو الصفحة الرئيسية.
        </p>
        <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
          <Link
            href="/dashboard"
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-emerald px-5 text-sm font-semibold text-white transition hover:opacity-95"
          >
            <Home size={16} />
            لوحة التحكم
          </Link>
          <Link
            href="/"
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-line bg-surface px-5 text-sm font-semibold text-ink transition hover:bg-[var(--surface-subtle)]"
          >
            <ArrowRight size={16} />
            الرئيسية
          </Link>
        </div>
      </div>
    </main>
  );
}
