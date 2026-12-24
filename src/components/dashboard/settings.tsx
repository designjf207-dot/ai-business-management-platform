"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  Bot,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  Database,
  Download,
  KeyRound,
  Link2,
  MessageCircle,
  RefreshCw,
  Save,
  Send,
  ShieldCheck,
  Sparkles,
  UsersRound,
  Webhook,
} from "lucide-react";
import { useWorkspace } from "./workspace-context";
import { Avatar, Badge, Button, Toggle } from "@/components/ui";
import { SectionHeader } from "./shared";
import { PhoneInput, countryCodeFromTimezone } from "./phone-input";
import { downloadJson } from "@/lib/export";
import { relativeTime } from "@/lib/utils";

type WebhookEventLog = {
  id: string;
  method: string;
  phoneNumberId: string | null;
  status: string;
  httpStatus: number;
  summary: string;
  errorMessage: string | null;
  createdAt: string;
};

type HealthReport = {
  whatsapp: {
    configured: boolean;
    source: "company" | "env" | "none";
    phoneNumberId: string;
    appSecretConfigured: boolean;
    tokenValid: boolean;
    tokenExpiresAt: string | null;
    tokenIsPermanent: boolean;
    hoursRemaining: number | null;
    displayPhoneNumber: string | null;
    verifiedName: string | null;
    qualityRating: string | null;
    error: string | null;
  };
  webhookUrl: string;
  verifyTokenConfigured: boolean;
  recentWebhooks?: WebhookEventLog[];
  aiProvider: "gemini" | "openrouter" | "openai" | "local";
  aiModel: string;
  remindersMode: "webhook" | "whatsapp" | "internal";
};

export function Settings() {
  const { data, setData, notify } = useWorkspace();
  const [autoReminders, setAutoReminders] = useState(data.company.autoReminders);
  const [autoReplies, setAutoReplies] = useState(data.company.autoReplies);
  const [waAutoReminders, setWaAutoReminders] = useState(Boolean(data.company.whatsappAutoReminders));
  const [waPhoneId, setWaPhoneId] = useState(data.company.whatsappPhoneNumberId || "");
  const [waToken, setWaToken] = useState("");
  const [waSecret, setWaSecret] = useState("");
  const [saving, setSaving] = useState(false);
  const [integrationOpen, setIntegrationOpen] = useState(false);
  const [health, setHealth] = useState<HealthReport | null>(null);
  const [healthLoading, setHealthLoading] = useState(true);
  const [testPhone, setTestPhone] = useState("");
  const [testMode, setTestMode] = useState<"text" | "template">("text");
  const [testSending, setTestSending] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const staff = Array.from(
    new Set([
      ...data.appointments.map((item) => item.staffName),
      ...data.orders.map((item) => item.assignedTo),
    ]),
  ).filter((name) => name && name !== "غير معيّن");

  async function loadHealth() {
    setHealthLoading(true);
    try {
      const res = await fetch("/api/whatsapp/status", { cache: "no-store" });
      if (res.ok) {
        setHealth((await res.json()) as HealthReport);
      }
    } finally {
      setHealthLoading(false);
    }
  }

  useEffect(() => {
    loadHealth();
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    const values = Object.fromEntries(new FormData(event.currentTarget));
    const payload = {
      ...values,
      taxRate: Number(values.taxRate ?? 15),
      autoReminders,
      autoReplies,
      whatsappPhoneNumberId: waPhoneId,
      whatsappAutoReminders: waAutoReminders,
      ...(waToken.trim() ? { whatsappAccessToken: waToken.trim() } : {}),
      ...(waSecret.trim() ? { whatsappAppSecret: waSecret.trim() } : {}),
    };
    try {
      const response = await fetch("/api/company", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      setData((current) => ({
        ...current,
        company: result.record,
        integrations: {
          ...current.integrations,
          whatsapp: Boolean(
            (waPhoneId && (waToken.trim() || result.record.whatsappAccessTokenConfigured)) ||
              current.integrations.whatsappSource === "env",
          ),
          whatsappAutoReminders: waAutoReminders,
        },
      }));
      setWaToken("");
      setWaSecret("");
      notify("تم حفظ إعدادات الشركة والربط بنجاح");
      await loadHealth();
    } catch (error) {
      notify(error instanceof Error ? error.message : "تعذر الحفظ", "error");
    } finally {
      setSaving(false);
    }
  }

  async function sendTestWhatsApp() {
    if (!testPhone) {
      notify("أدخل رقم هاتف دولي للاختبار", "error");
      return;
    }
    setTestSending(true);
    setTestResult(null);
    try {
      const res = await fetch("/api/whatsapp/status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ to: testPhone, mode: testMode }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setTestResult({ ok: false, text: json.error || "فشل إرسال رسالة الاختبار" });
        notify(json.error || "فشل الاختبار", "error");
      } else {
        setTestResult({
          ok: true,
          text: `تم التسليم إلى Meta بنجاح (معرّف الرسالة: ${json.messageId || "OK"})`,
        });
        notify("تم إرسال رسالة الاختبار بنجاح ✅");
      }
    } catch (err) {
      setTestResult({ ok: false, text: err instanceof Error ? err.message : "خطأ شبكة" });
    } finally {
      setTestSending(false);
    }
  }

  async function copyWebhookUrl() {
    if (!health?.webhookUrl) return;
    await navigator.clipboard.writeText(health.webhookUrl).catch(() => undefined);
    setCopiedUrl(true);
    window.setTimeout(() => setCopiedUrl(false), 2000);
  }

  function exportWorkspace() {
    downloadJson(`mudir-${data.company.name}-backup.json`, {
      exportedAt: new Date(),
      ...data,
    });
    notify("تم تنزيل نسخة كاملة من بيانات مساحة العمل");
  }

  const aiLabel =
    health?.aiProvider === "gemini"
      ? `Google Gemini (${health.aiModel})`
      : health?.aiProvider === "openrouter"
        ? `OpenRouter (${health.aiModel})`
        : health?.aiProvider === "openai"
          ? `OpenAI (${health.aiModel})`
          : "المحرك المحلي المدمج";

  return (
    <div>
      <SectionHeader
        title="الإعدادات والربط والباقة"
        description="ملف الشركة، الفحص الحي لواتساب والذكاء الاصطناعي، وربط رقم واتساب مستقل لشركتك."
      />

      {/* Live Diagnostics Banner */}
      <section className="panel mb-5 p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex size-10 items-center justify-center rounded-xl bg-[#edf3eb] text-emerald">
              <Link2 size={19} />
            </span>
            <div>
              <h3 className="text-sm font-bold">لوحة فحص الاتصال الحي</h3>
              <p className="mt-0.5 text-xs text-[#859087]">
                حالة فعلية مباشرة من خوادم Meta وGemini — وليست مؤشرات شكلية.
              </p>
            </div>
          </div>
          <Button variant="secondary" size="sm" loading={healthLoading} onClick={loadHealth}>
            <RefreshCw size={14} />
            إعادة الفحص الآن
          </Button>
        </div>

        <div className="grid gap-3 md:grid-cols-3">
          <div className="rounded-2xl border border-line bg-[#fafcf9] p-4">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-xs font-bold">
                <MessageCircle size={15} className="text-emerald" />
                واتساب Cloud API
              </span>
              {health?.whatsapp.tokenValid ? (
                <Badge tone="green">متصل</Badge>
              ) : health?.whatsapp.configured ? (
                <Badge tone="red">الرمز منتهي</Badge>
              ) : (
                <Badge tone="gray">غير مربوط</Badge>
              )}
            </div>
            <p className="mt-2.5 text-xs text-[#69766d]">
              {health?.whatsapp.displayPhoneNumber ? (
                <>
                  الرقم: <span className="font-mono font-bold ltr">{health.whatsapp.displayPhoneNumber}</span>
                  {health.whatsapp.verifiedName ? ` · ${health.whatsapp.verifiedName}` : ""}
                </>
              ) : health?.whatsapp.error ? (
                <span className="text-[#b65340]">{health.whatsapp.error}</span>
              ) : (
                "أضف Phone Number ID وAccess Token أدناه أو عبر Vercel."
              )}
            </p>
            {health?.whatsapp.configured && (
              <p className="mt-1.5 text-[10px] text-[#7f8a82]">
                {health.whatsapp.tokenIsPermanent ? (
                  <span className="inline-flex items-center gap-1 font-semibold text-emerald">
                    <CheckCircle2 size={11} />
                    رمز دائم (لا ينتهي)
                  </span>
                ) : health.whatsapp.hoursRemaining !== null ? (
                  <span
                    className={`inline-flex items-center gap-1 font-semibold ${
                      health.whatsapp.hoursRemaining < 6 ? "text-[#b65340]" : "text-[#a47319]"
                    }`}
                  >
                    <AlertTriangle size={11} />
                    رمز مؤقت — متبقٍ {health.whatsapp.hoursRemaining} ساعة
                  </span>
                ) : null}
              </p>
            )}
          </div>

          <div className="rounded-2xl border border-line bg-[#fafcf9] p-4">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-xs font-bold">
                <Sparkles size={15} className="text-emerald" />
                الذكاء الاصطناعي
              </span>
              <Badge tone={health?.aiProvider && health.aiProvider !== "local" ? "green" : "gray"}>
                {health?.aiProvider && health.aiProvider !== "local" ? "نشط" : "محلي"}
              </Badge>
            </div>
            <p className="mt-2.5 text-xs font-medium text-[#5e6b62]">{aiLabel}</p>
            <p className="mt-1.5 text-[10px] text-[#7f8a82]">
              يدعم الردود الحرة، مسودات صندوق الوارد، وتحويل الصوت لنص.
            </p>
          </div>

          <div className="rounded-2xl border border-line bg-[#fafcf9] p-4">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-xs font-bold">
                <ShieldCheck size={15} className="text-emerald" />
                أمان وجدولة التذكيرات
              </span>
              <Badge tone={health?.whatsapp.appSecretConfigured ? "green" : "amber"}>
                {health?.whatsapp.appSecretConfigured ? "توقيع موثّق" : "بدون App Secret"}
              </Badge>
            </div>
            <p className="mt-2.5 text-xs text-[#69766d]">
              التذكيرات:{" "}
              <b>
                {health?.remindersMode === "whatsapp"
                  ? "واتساب تلقائي يومياً (8:00 UTC)"
                  : health?.remindersMode === "webhook"
                    ? "عبر Webhook خارجي"
                    : "مهام داخلية فقط"}
              </b>
            </p>
            <p className="mt-1.5 text-[10px] text-[#7f8a82]">
              Cron مجدول يومياً عبر Vercel (`/api/cron/reminders`).
            </p>
          </div>
        </div>

        {/* Interactive Test Sender */}
        {health?.whatsapp.configured && (
          <div className="mt-4 rounded-2xl border border-[#d6e4cc] bg-[#f4f8ee] p-4">
            <p className="mb-2 text-xs font-bold text-[#3f5927]">
              اختبار إرسال رسالة واتساب مباشرة
            </p>
            <div className="flex flex-col gap-3 md:flex-row md:items-start">
              <div className="flex-1">
                <PhoneInput
                  value={testPhone}
                  onChange={setTestPhone}
                  defaultCountryCode={countryCodeFromTimezone(data.company.timezone)}
                />
              </div>
              <div className="flex gap-2">
                <select
                  className="input w-auto bg-white text-xs"
                  value={testMode}
                  onChange={(e) => setTestMode(e.target.value as "text" | "template")}
                  aria-label="نوع رسالة الاختبار"
                >
                  <option value="text">رسالة نصية</option>
                  <option value="template">قالب hello_world</option>
                </select>
                <Button
                  type="button"
                  size="sm"
                  loading={testSending}
                  onClick={sendTestWhatsApp}
                  className="h-10 shrink-0"
                >
                  <Send size={14} />
                  إرسال اختبار
                </Button>
              </div>
            </div>
            {testResult && (
              <p
                className={`mt-2.5 rounded-xl px-3 py-2 text-xs font-medium ${
                  testResult.ok
                    ? "bg-[#e7f6ec] text-[#1f6a45]"
                    : "bg-[#fff0ec] text-[#a54534]"
                }`}
              >
                {testResult.text}
              </p>
            )}
          </div>
        )}

        {/* Live Inbound Webhook Log */}
        <div className="mt-4 rounded-2xl border border-line bg-[#fafcf9] p-4">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <p className="flex items-center gap-2 text-xs font-bold text-ink">
              <Webhook size={14} className="text-emerald" />
              سجل طلبات الاستقبال الواردة من Meta (Webhook Log)
            </p>
            <span className="text-[10px] text-[#839087]">
              يكشف فوراً هل تصل رسائل العملاء من Meta إلى الخادم أم لا
            </span>
          </div>

          {health?.recentWebhooks && health.recentWebhooks.length > 0 ? (
            <div className="divide-y divide-line rounded-xl border border-line bg-white">
              {health.recentWebhooks.map((ev) => (
                <div key={ev.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-[11px]">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-ink">{ev.summary}</p>
                    {ev.errorMessage && (
                      <p className="mt-0.5 text-[10px] text-[#b65340]">{ev.errorMessage}</p>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Badge tone={ev.httpStatus >= 200 && ev.httpStatus < 300 ? "green" : "red"}>
                      {ev.method} {ev.httpStatus}
                    </Badge>
                    <span className="text-[10px] text-[#929c94]">{relativeTime(ev.createdAt)}</span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-[#d5ded3] bg-white p-3.5 text-xs leading-6 text-[#5f6c63]">
              <p className="font-bold text-[#9c6b17]">
                لم يصل أي طلب POST وارد من Meta حتى الآن.
              </p>
              <p className="mt-1 text-[11px]">
                تأكد من هذه النقاط الثلاث في لوحة <b>Meta Developers ← تطبيق «مديرك الذكي»</b>:
              </p>
              <ul className="mr-4 mt-1.5 list-disc space-y-1 text-[11px]">
                <li>
                  في <b>WhatsApp ← Configuration ← Webhook fields</b>: فعّل زر <b>Subscribe</b> بجانب الحقل <b>messages</b> (وليس فقط حفظ الرابط!).
                </li>
                <li>
                  اضغط زر <b>Test</b> بجانب <b>messages</b> — إذا وصل، سيظهر السطر هنا خلال ثوانٍ!
                </li>
                <li>
                  تأكد أنك تراسل <b>رقم الاختبار المجاني</b> (مثل <code>+1 555-635-5418</code>) من هاتف مضاف داخل قائمة المستلمين <b>To</b>.
                </li>
              </ul>
            </div>
          )}
        </div>
      </section>

      <form onSubmit={submit} className="grid items-start gap-5 xl:grid-cols-[1.45fr_1fr]">
        <div className="space-y-5">
          <section className="panel p-5 sm:p-6">
            <div className="mb-5 flex items-center gap-3">
              <span className="flex size-10 items-center justify-center rounded-xl bg-[#edf3eb] text-emerald">
                <Building2 size={19} />
              </span>
              <div>
                <h3 className="text-sm font-bold">ملف الشركة</h3>
                <p className="mt-1 text-xs text-[#859087]">تظهر في المستندات والفواتير وردود المساعد الذكي.</p>
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label">الاسم المختصر</label>
                <input className="input" name="name" defaultValue={data.company.name} required />
              </div>
              <div>
                <label className="label">الاسم القانوني</label>
                <input className="input" name="legalName" defaultValue={data.company.legalName} required />
              </div>
              <div>
                <label className="label">النشاط</label>
                <select className="input" name="industry" defaultValue={data.company.industry}>
                  <option value="agency">وكالة إبداعية</option>
                  <option value="services">خدمات مهنية</option>
                  <option value="retail">متجر وتجارة</option>
                  <option value="restaurant">مطعم وأغذية</option>
                  <option value="realestate">عقارات</option>
                  <option value="other">نشاط آخر</option>
                </select>
              </div>
              <div>
                <label className="label">العملة الأساسية</label>
                <select className="input" name="currency" defaultValue={data.company.currency}>
                  <option value="SAR">ريال سعودي SAR</option>
                  <option value="EGP">جنيه مصري EGP</option>
                  <option value="AED">درهم إماراتي AED</option>
                  <option value="USD">دولار USD</option>
                  <option value="SDG">جنيه سوداني SDG</option>
                </select>
              </div>
              <div>
                <label className="label">نسبة الضريبة الافتراضية %</label>
                <input
                  className="input ltr"
                  name="taxRate"
                  type="number"
                  min={0}
                  max={100}
                  step="0.01"
                  defaultValue={String(data.company.taxRate ?? 15)}
                />
              </div>
              <div>
                <label className="label">لغة المساعدة الافتراضية</label>
                <select className="input" name="language" defaultValue={data.company.language}>
                  <option value="ar">العربية</option>
                  <option value="en">English</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="label">المنطقة الزمنية</label>
                <select className="input" name="timezone" defaultValue={data.company.timezone}>
                  <option value="Africa/Cairo">القاهرة (GMT+2)</option>
                  <option value="Africa/Khartoum">الخرطوم (GMT+2)</option>
                  <option value="Asia/Riyadh">الرياض (GMT+3)</option>
                  <option value="Asia/Dubai">دبي (GMT+4)</option>
                  <option value="UTC">UTC</option>
                </select>
              </div>
            </div>
          </section>

          {/* Multi-tenant WhatsApp settings */}
          <section className="panel p-5 sm:p-6">
            <div className="mb-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="flex size-10 items-center justify-center rounded-xl bg-[#e8f5ed] text-emerald">
                  <KeyRound size={19} />
                </span>
                <div>
                  <h3 className="text-sm font-bold">إعداد واتساب الخاص بشركتك (SaaS)</h3>
                  <p className="mt-1 text-xs text-[#859087]">
                    يمكن لكل شركة ربط رقم Meta WhatsApp Business مستقل هنا بأمان.
                  </p>
                </div>
              </div>
              <Badge tone={health?.whatsapp.source === "company" ? "green" : health?.whatsapp.source === "env" ? "blue" : "gray"}>
                {health?.whatsapp.source === "company"
                  ? "ربط خاص بالشركة"
                  : health?.whatsapp.source === "env"
                    ? "ربط النظام"
                    : "غير مضبوط"}
              </Badge>
            </div>

            {health?.webhookUrl && (
              <div className="mb-4 rounded-xl border border-line bg-[#f7f9f5] p-3 text-xs">
                <p className="mb-1 font-semibold text-[#5b695f]">رابط Webhook لإدخاله في Meta:</p>
                <div className="flex items-center gap-2">
                  <code className="flex-1 truncate rounded-lg bg-white px-2.5 py-1.5 font-mono text-[11px] ltr">
                    {health.webhookUrl}
                  </code>
                  <Button type="button" size="sm" variant="secondary" onClick={copyWebhookUrl}>
                    {copiedUrl ? <Check size={13} /> : <Copy size={13} />}
                    {copiedUrl ? "تم النسخ" : "نسخ"}
                  </Button>
                </div>
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label">Phone Number ID</label>
                <input
                  className="input ltr"
                  value={waPhoneId}
                  onChange={(e) => setWaPhoneId(e.target.value)}
                  placeholder="مثال: 123456789012345"
                />
              </div>
              <div>
                <label className="label">
                  App Secret (اختياري للأمان){" "}
                  {data.company.whatsappAppSecretConfigured && (
                    <span className="text-[10px] text-emerald">(محفوظ ✓)</span>
                  )}
                </label>
                <input
                  className="input ltr"
                  type="password"
                  value={waSecret}
                  onChange={(e) => setWaSecret(e.target.value)}
                  placeholder={data.company.whatsappAppSecretConfigured ? "اتركه فارغاً للإبقاء على الحالي" : "App Secret من Meta"}
                />
              </div>
              <div className="sm:col-span-2">
                <label className="label">
                  Access Token (يُفضّل Permanent System User Token){" "}
                  {data.company.whatsappAccessTokenConfigured && (
                    <span className="text-[10px] text-emerald">(محفوظ ✓)</span>
                  )}
                </label>
                <input
                  className="input ltr"
                  type="password"
                  value={waToken}
                  onChange={(e) => setWaToken(e.target.value)}
                  placeholder={data.company.whatsappAccessTokenConfigured ? "اتركه فارغاً للإبقاء على الرمز الحالي" : "EAA..."}
                />
                <p className="mt-1 text-[10px] text-[#8a948c]">
                  لا يُعاد إرسال الرموز السرية إلى المتصفح أبداً بعد حفظها.
                </p>
              </div>
            </div>

            <div className="mt-3 divide-y divide-line border-t border-line pt-1">
              <Toggle
                checked={waAutoReminders}
                onChange={setWaAutoReminders}
                label="إرسال تذكيرات الفواتير تلقائياً عبر واتساب"
                description="أوقف هذا الخيار أثناء التجربة بأرقام وهمية؛ فعّله فقط عند إدخال أرقام عملاء حقيقية."
              />
            </div>
          </section>

          <section className="panel p-5 sm:p-6">
            <div className="mb-2 flex items-center gap-3">
              <span className="flex size-10 items-center justify-center rounded-xl bg-[#edf3eb] text-emerald">
                <Bot size={19} />
              </span>
              <div>
                <h3 className="text-sm font-bold">سلوك المساعد والأتمتة</h3>
                <p className="mt-1 text-xs text-[#859087]">قواعد واضحة يمكنك إيقافها في أي وقت.</p>
              </div>
            </div>
            <div className="divide-y divide-line">
              <Toggle
                checked={autoReminders}
                onChange={setAutoReminders}
                label="تجهيز تذكيرات الاستحقاق تلقائياً"
                description="يفحص المتأخر وما يستحق خلال يومين (يومياً الساعة 8:00 UTC وعند فتح اللوحة)."
              />
              <Toggle
                checked={autoReplies}
                onChange={setAutoReplies}
                label="إتاحة مسودات الرد الذكية"
                description="يقترح المساعد رداً من سياق المحادثة والفواتير والطلبات، ولا يرسله قبل مراجعتك."
              />
            </div>
            <button
              type="button"
              onClick={() => setIntegrationOpen((value) => !value)}
              className="mt-3 flex w-full items-center justify-between rounded-xl border border-line px-4 py-3 text-right text-xs font-semibold hover:bg-[#fafbf9]"
            >
              <span className="flex items-center gap-2">
                <Webhook size={15} />
                تفاصيل المتغيرات السحابية (متقدم)
              </span>
              <ChevronDown size={15} className={`transition ${integrationOpen ? "rotate-180" : ""}`} />
            </button>
            {integrationOpen && (
              <div className="mt-3 rounded-xl bg-[#f5f7f3] p-4 text-xs leading-6 text-[#69766d]">
                <p>
                  الذكاء الاصطناعي يدعم بالترتيب: <code className="rounded bg-white px-1 ltr">GEMINI_API_KEY</code>، ثم{" "}
                  <code className="rounded bg-white px-1 ltr">OPENROUTER_API_KEY</code>، ثم{" "}
                  <code className="rounded bg-white px-1 ltr">OPENAI_API_KEY</code>، مع المحرك المحلي كاحتياط.
                </p>
                <p className="mt-2">
                  للتكاملات الخارجية العامة: <code className="rounded bg-white px-1 ltr">INBOX_WEBHOOK_TOKEN</code>،{" "}
                  <code className="rounded bg-white px-1 ltr">MESSAGE_WEBHOOK_URL</code>،{" "}
                  <code className="rounded bg-white px-1 ltr">REMINDER_WEBHOOK_URL</code>، و
                  <code className="rounded bg-white px-1 ltr">CRON_SECRET</code>.
                </p>
              </div>
            )}
          </section>

          <div className="flex justify-end">
            <Button type="submit" loading={saving}>
              <Save size={16} />
              حفظ الإعدادات
            </Button>
          </div>
        </div>

        <div className="space-y-5">
          <section className="overflow-hidden rounded-[20px] bg-forest p-5 text-white">
            <div className="flex items-center justify-between">
              <Badge tone="green" className="bg-lime text-forest">
                باقة {data.company.plan === "growth" ? "النمو" : "الانطلاق"}
              </Badge>
              <Sparkles size={18} className="text-lime" />
            </div>
            <h3 className="mt-5 text-xl font-bold">مساعدك يتوسع مع شركتك</h3>
            <p className="mt-2 text-xs leading-6 text-white/55">
              تُحسب العمليات عند تحليل أمر أو تجهيز مسودة رد، ويمكن ترقية الحدود مع نمو الفريق.
            </p>
            <div className="mt-6">
              <div className="mb-2 flex justify-between text-xs">
                <span className="text-white/60">عمليات الذكاء المتبقية</span>
                <span className="font-bold ltr">
                  {data.company.aiCredits} / {data.company.aiMonthlyLimit}
                </span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-lime"
                  style={{
                    width: `${Math.min(100, (data.company.aiCredits / data.company.aiMonthlyLimit) * 100)}%`,
                  }}
                />
              </div>
            </div>
            <div className="mt-5 grid grid-cols-2 gap-3 border-t border-white/10 pt-4 text-xs">
              <div>
                <p className="text-white/45">العملاء</p>
                <p className="mt-1 font-bold">{data.clients.length}</p>
              </div>
              <div>
                <p className="text-white/45">العمليات النشطة</p>
                <p className="mt-1 font-bold">
                  {data.orders.filter((item) => !["completed", "cancelled"].includes(item.status)).length}
                </p>
              </div>
            </div>
            <a
              href="mailto:sales@mudir.ai?subject=ترقية باقة مُدير"
              className="mt-5 flex items-center justify-center gap-2 rounded-xl bg-lime py-3 text-xs font-bold text-forest transition hover:bg-[#ccef66]"
            >
              طلب ترقية الباقة
            </a>
          </section>

          <section className="panel p-5">
            <div className="mb-4 flex items-center gap-2">
              <UsersRound size={17} className="text-emerald" />
              <h3 className="text-sm font-bold">الفريق الظاهر في العمل</h3>
            </div>
            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <Avatar name={data.user.name} />
                <div className="flex-1">
                  <p className="text-xs font-semibold">{data.user.name}</p>
                  <p className="mt-0.5 text-[10px] text-[#8a958d]">{data.user.title}</p>
                </div>
                <Badge tone="green">مالك</Badge>
              </div>
              {staff
                .filter((name) => name !== data.user.name && name !== "المدير")
                .slice(0, 6)
                .map((name) => (
                  <div key={name} className="flex items-center gap-3">
                    <Avatar name={name} />
                    <div className="flex-1">
                      <p className="text-xs font-semibold">{name}</p>
                      <p className="mt-0.5 text-[10px] text-[#8a958d]">
                        {data.appointments.filter((item) => item.staffName === name).length} مواعيد ·{" "}
                        {data.orders.filter((item) => item.assignedTo === name).length} طلبات
                      </p>
                    </div>
                  </div>
                ))}
            </div>
          </section>

          <section className="panel p-5">
            <div className="flex items-center gap-3">
              <Database size={18} className="text-emerald" />
              <div>
                <h3 className="text-sm font-bold">بياناتك ملكك</h3>
                <p className="mt-1 text-xs leading-5 text-[#859087]">
                  نزّل كل السجلات بصيغة JSON (دون تضمين مفاتيح واتساب السرية).
                </p>
              </div>
            </div>
            <Button type="button" variant="secondary" className="mt-4 w-full" onClick={exportWorkspace}>
              <Download size={15} />
              تنزيل نسخة كاملة
            </Button>
            <div className="mt-4 flex items-center gap-2 border-t border-line pt-4 text-[10px] text-[#849087]">
              <ShieldCheck size={14} className="text-emerald" />
              جلسة آمنة · تشفير كلمة المرور · عزل كامل لبيانات كل شركة
            </div>
          </section>
        </div>
      </form>
    </div>
  );
}
