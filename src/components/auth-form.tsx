"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Check, Eye, EyeOff, Sparkles } from "lucide-react";
import { Button } from "@/components/ui";

export function AuthForm() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [loading, setLoading] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);
  const [error, setError] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setLoading(true);
    const values = Object.fromEntries(new FormData(event.currentTarget));
    try {
      const response = await fetch(`/api/auth/${mode}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(values) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "حدث خطأ غير متوقع");
      router.replace("/dashboard");
      router.refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "تعذر إكمال الطلب");
      setLoading(false);
    }
  }

  async function demo() {
    setDemoLoading(true);
    setError("");
    try {
      const response = await fetch("/api/auth/demo", { method: "POST" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      router.replace("/dashboard");
      router.refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "تعذر تشغيل التجربة");
      setDemoLoading(false);
    }
  }

  return (
    <div className="w-full max-w-[430px]">
      <div className="mb-8 flex rounded-xl bg-[var(--surface-subtle)] p-1">
        <button onClick={() => { setMode("login"); setError(""); }} className={`flex-1 rounded-[9px] py-2.5 text-sm font-semibold transition ${mode === "login" ? "bg-surface text-ink shadow-[var(--shadow-xs)]" : "text-muted hover:text-ink"}`}>تسجيل الدخول</button>
        <button onClick={() => { setMode("register"); setError(""); }} className={`flex-1 rounded-[9px] py-2.5 text-sm font-semibold transition ${mode === "register" ? "bg-surface text-ink shadow-[var(--shadow-xs)]" : "text-muted hover:text-ink"}`}>شركة جديدة</button>
      </div>
      <h1 className="text-[28px] font-bold tracking-tight text-ink">{mode === "login" ? "أهلاً بعودتك" : "ابدأ مساحة شركتك"}</h1>
      <p className="mt-2 text-sm leading-6 text-muted">{mode === "login" ? "كل ما يحتاج انتباهك، بانتظارك في مكان واحد." : "أنشئ حسابك وابدأ بإضافة عملائك. لا تحتاج بطاقة ائتمانية."}</p>
      <form onSubmit={submit} className="mt-7 space-y-4">
        {mode === "register" && <div className="grid gap-4 sm:grid-cols-2"><div><label className="label" htmlFor="name">اسمك</label><input className="input" id="name" name="name" placeholder="مثال: سارة محمد" required /></div><div><label className="label" htmlFor="companyName">اسم الشركة</label><input className="input" id="companyName" name="companyName" placeholder="شركتك" required /></div></div>}
        <div><label className="label" htmlFor="email">البريد الإلكتروني</label><input className="input ltr" id="email" name="email" type="email" defaultValue={mode === "login" ? "demo@mudir.ai" : ""} placeholder="name@company.com" autoComplete="email" required /></div>
        <div><label className="label" htmlFor="password">كلمة المرور</label><div className="relative"><input className="input ltr pl-11" id="password" name="password" type={showPassword ? "text" : "password"} defaultValue={mode === "login" ? "demo1234" : ""} placeholder="8 أحرف على الأقل" minLength={mode === "register" ? 8 : undefined} autoComplete={mode === "login" ? "current-password" : "new-password"} required /><button type="button" onClick={() => setShowPassword((value) => !value)} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted hover:text-ink" aria-label="إظهار كلمة المرور">{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></div></div>
        {mode === "register" && <div><label className="label" htmlFor="industry">نشاط الشركة</label><select className="input" id="industry" name="industry" defaultValue="services"><option value="services">خدمات مهنية</option><option value="retail">متجر وتجارة</option><option value="restaurant">مطعم وأغذية</option><option value="realestate">عقارات</option><option value="agency">وكالة إبداعية</option><option value="other">نشاط آخر</option></select></div>}
        {error && <div role="alert" className="rounded-xl border border-[var(--danger-border)] bg-[var(--danger-bg)] px-4 py-3 text-sm leading-6 text-[var(--danger)]">{error}</div>}
        <Button type="submit" size="lg" loading={loading} className="w-full">{mode === "login" ? "الدخول إلى مساحة العمل" : "إنشاء الحساب"}<ArrowLeft size={17} /></Button>
      </form>
      {mode === "login" && <><div className="my-5 flex items-center gap-3 text-[11px] text-muted"><span className="h-px flex-1 bg-line" />أو استكشف ببيانات جاهزة<span className="h-px flex-1 bg-line" /></div><Button variant="secondary" size="lg" loading={demoLoading} onClick={demo} className="w-full"><Sparkles size={17} className="text-emerald" />تجربة شركة أثير</Button><p className="mt-3 text-center text-[11px] text-muted">demo@mudir.ai · demo1234</p></>}
      {mode === "register" && <div className="mt-6 space-y-2 text-xs text-muted">{["100 عملية مساعد مجانية", "بيانات شركتك معزولة ومحفوظة", "يمكنك البدء من دون بيانات تجريبية"].map((item) => <div key={item} className="flex items-center gap-2"><Check size={14} className="text-emerald" />{item}</div>)}</div>}
    </div>
  );
}
