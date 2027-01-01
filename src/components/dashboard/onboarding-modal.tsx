"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowLeft, Building2, CheckCircle2, MessageCircle, Sparkles, UserPlus } from "lucide-react";
import { Button, Modal } from "@/components/ui";
import { useWorkspace } from "./workspace-context";
import { PhoneInput, countryCodeFromTimezone } from "./phone-input";

export function OnboardingModal() {
  const { data, setData, save, notify } = useWorkspace();
  const [step, setStep] = useState(1);
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState(data.company.name);
  const [currency, setCurrency] = useState(data.company.currency || "SAR");
  const [taxRate, setTaxRate] = useState(String(data.company.taxRate ?? "15"));
  const [clientName, setClientName] = useState("");
  const [clientCompany, setClientCompany] = useState("");
  const [clientPhone, setClientPhone] = useState("");

  if (data.integrations.isDemo || data.company.onboardingCompleted) return null;

  async function saveCompanyStep() {
    setSaving(true);
    try {
      const res = await fetch("/api/company", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, legalName: name, currency, taxRate: Number(taxRate) || 0 }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setData((curr) => ({ ...curr, company: json.record }));
      setStep(2);
    } catch (e) {
      notify(e instanceof Error ? e.message : "تعذر حفظ بيانات الشركة", "error");
    } finally {
      setSaving(false);
    }
  }

  async function saveClientStep(skip = false) {
    if (skip || (!clientName.trim() && !clientCompany.trim())) {
      setStep(3);
      return;
    }
    setSaving(true);
    try {
      await save("clients", {
        name: clientName.trim() || clientCompany.trim(),
        companyName: clientCompany.trim() || clientName.trim(),
        phone: clientPhone,
        status: "active",
      });
      setStep(3);
    } catch {
      // toast shown by save
    } finally {
      setSaving(false);
    }
  }

  async function finish() {
    setSaving(true);
    try {
      const res = await fetch("/api/company", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ onboardingCompleted: true }),
      });
      const json = await res.json();
      if (res.ok) setData((curr) => ({ ...curr, company: json.record }));
      notify("مساحة عملك جاهزة الآن! أهلاً بك في مُدير");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open
      onClose={finish}
      title="تهيئة مساحة عملك في 3 خطوات"
      description="إعداد سريع لتخصيص العملة والضريبة وأول عميل قبل البدء."
    >
      <div className="p-5 sm:p-6">
        <div className="mb-6 flex items-center gap-2">
          {[1, 2, 3].map((n) => (
            <div key={n} className="flex flex-1 items-center gap-2">
              <span
                className={`flex size-7 items-center justify-center rounded-full text-xs font-bold ${
                  step >= n ? "bg-forest text-lime" : "bg-[var(--surface-subtle)] text-muted"
                }`}
              >
                {step > n ? <CheckCircle2 size={14} /> : n}
              </span>
              {n < 3 && (
                <span className={`h-0.5 flex-1 ${step > n ? "bg-emerald" : "bg-[#e3e8e2]"}`} />
              )}
            </div>
          ))}
        </div>

        {step === 1 && (
          <div className="space-y-4">
            <div className="flex items-center gap-3 rounded-xl bg-[#f3f8e9] p-3 text-xs text-[#546d32]">
              <Building2 size={18} />
              <span>حدّد العملة ونسبة الضريبة الافتراضية لتظهر تلقائياً في الفواتير والمساعد الذكي.</span>
            </div>
            <div>
              <label className="label">اسم الشركة</label>
              <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label">العملة الأساسية</label>
                <select className="input" value={currency} onChange={(e) => setCurrency(e.target.value)}>
                  <option value="SAR">ريال سعودي (SAR)</option>
                  <option value="EGP">جنيه مصري (EGP)</option>
                  <option value="AED">درهم إماراتي (AED)</option>
                  <option value="USD">دولار أمريكي (USD)</option>
                  <option value="SDG">جنيه سوداني (SDG)</option>
                </select>
              </div>
              <div>
                <label className="label">نسبة الضريبة %</label>
                <input
                  className="input ltr"
                  type="number"
                  min={0}
                  max={100}
                  value={taxRate}
                  onChange={(e) => setTaxRate(e.target.value)}
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-3">
              <Button variant="ghost" onClick={finish}>تخطي الإعداد</Button>
              <Button loading={saving} onClick={saveCompanyStep}>
                التالي <ArrowLeft size={15} />
              </Button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <div className="flex items-center gap-3 rounded-xl bg-[#f3f8e9] p-3 text-xs text-[#546d32]">
              <UserPlus size={18} />
              <span>أضف أول عميل بالصيغة الدولية لتتمكن من مراسلته عبر واتساب وإصدار الفواتير.</span>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="label">اسم جهة الاتصال</label>
                <input className="input" value={clientName} onChange={(e) => setClientName(e.target.value)} placeholder="مثال: أحمد علي" />
              </div>
              <div>
                <label className="label">اسم النشاط / الشركة</label>
                <input className="input" value={clientCompany} onChange={(e) => setClientCompany(e.target.value)} placeholder="مثال: متجر النور" />
              </div>
            </div>
            <div>
              <label className="label">رقم الهاتف (دولي لواتساب)</label>
              <PhoneInput
                value={clientPhone}
                onChange={setClientPhone}
                defaultCountryCode={
                  currency === "SAR"
                    ? "+966"
                    : currency === "AED"
                      ? "+971"
                      : currency === "SDG"
                        ? "+249"
                        : currency === "EGP"
                          ? "+20"
                          : countryCodeFromTimezone(data.company.timezone)
                }
              />
            </div>
            <div className="flex justify-between pt-3">
              <Button variant="ghost" onClick={() => setStep(1)}>السابق</Button>
              <div className="flex gap-2">
                <Button variant="secondary" onClick={() => saveClientStep(true)}>تخطي الآن</Button>
                <Button loading={saving} onClick={() => saveClientStep(false)}>
                  حفظ ومتابعة <ArrowLeft size={15} />
                </Button>
              </div>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <div className="rounded-2xl bg-forest p-5 text-white">
              <div className="flex items-center gap-2 text-lime">
                <Sparkles size={18} />
                <span className="text-sm font-bold">كل شيء جاهز للانطلاق!</span>
              </div>
              <p className="mt-2 text-xs leading-6 text-white/70">
                يمكنك الآن استخدام المساعد الذكي فوراً، أو فتح صفحة الإعدادات لربط رقم واتساب الخاص بشركتك واختبار الإرسال.
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Link
                href="/dashboard/settings"
                onClick={finish}
                className="flex items-center gap-3 rounded-xl border border-line p-4 transition hover:bg-[#f6f9f4]"
              >
                <span className="flex size-10 items-center justify-center rounded-xl bg-[#e8f5ed] text-emerald">
                  <MessageCircle size={18} />
                </span>
                <div>
                  <p className="text-xs font-bold">ربط واتساب الآن</p>
                  <p className="mt-1 text-[10px] text-muted">إعداد رقمك واختبار الإرسال</p>
                </div>
              </Link>
              <button
                onClick={finish}
                className="flex items-center gap-3 rounded-xl border border-line p-4 text-right transition hover:bg-[#f6f9f4]"
              >
                <span className="flex size-10 items-center justify-center rounded-xl bg-[#edf3e9] text-forest">
                  <CheckCircle2 size={18} />
                </span>
                <div>
                  <p className="text-xs font-bold">دخول لوحة التحكم</p>
                  <p className="mt-1 text-[10px] text-muted">ابدأ بإدارة عملائك وطلباتك</p>
                </div>
              </button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
