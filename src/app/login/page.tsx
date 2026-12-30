import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, BarChart3, CheckCircle2, MessageSquareText, Sparkles } from "lucide-react";
import { AuthForm } from "@/components/auth-form";
import { getAuthContext } from "@/lib/auth";
import { ensureDemoData } from "@/db/seed";

export const dynamic = "force-dynamic";
export const metadata = { title: "تسجيل الدخول" };

export default async function LoginPage() {
  const auth = await getAuthContext();
  if (auth) redirect("/dashboard");
  await ensureDemoData();
  return (
    <main className="grid min-h-screen bg-surface lg:grid-cols-[1.02fr_.98fr]">
      <section className="relative hidden overflow-hidden bg-forest p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="subtle-grid absolute inset-0 opacity-45" />
        <div className="animate-breathe absolute -left-24 top-1/3 size-96 rounded-full bg-[#176B57]/45 blur-3xl" />
        <Link href="/" className="relative z-10 flex items-center gap-2 text-xl font-bold"><span className="flex size-9 items-center justify-center rounded-xl bg-lime text-[#103C35]"><Sparkles size={19} /></span>مُدير</Link>
        <div className="relative z-10 max-w-xl">
          <p className="mb-5 text-sm font-medium text-lime">مساحة عمل واحدة، بدل ستة برامج</p>
          <h2 className="text-balance text-[42px] font-semibold leading-[1.35] tracking-tight">صباحك لا يبدأ بمطاردة الأرقام.<br />يبدأ بقرار واضح.</h2>
          <div className="mt-10 grid max-w-lg grid-cols-2 gap-3">
            <div className="rounded-2xl border border-white/10 bg-white/[.06] p-4"><MessageSquareText className="mb-3 text-lime" size={20} /><p className="text-sm font-semibold">4 رسائل تحتاج رداً</p><p className="mt-1 text-xs text-white/55">صيغت مسودتان بالفعل</p></div>
            <div className="rounded-2xl border border-white/10 bg-white/[.06] p-4"><BarChart3 className="mb-3 text-lime" size={20} /><p className="text-sm font-semibold">51,060 ر.س محصّلة</p><p className="mt-1 text-xs text-white/55">تقرير محدث من الفواتير</p></div>
          </div>
          <div className="mt-8 flex items-center gap-3 text-sm text-white/70"><CheckCircle2 size={17} className="text-lime" />بيانات تجريبية واقعية، وكل زر في مساحة العمل يعمل.</div>
        </div>
        <p className="relative z-10 text-xs text-white/40">مصمم للشركات الصغيرة والمتوسطة في المنطقة العربية</p>
      </section>
      <section className="relative flex items-center justify-center bg-surface px-5 py-10 sm:px-10">
        <Link href="/" className="absolute right-6 top-6 flex items-center gap-2 text-sm font-semibold text-muted transition hover:text-ink"><ArrowRight size={16} />العودة للرئيسية</Link>
        <AuthForm />
      </section>
    </main>
  );
}
