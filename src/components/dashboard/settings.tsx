"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Bot,
  Building2,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  Database,
  Download,
  ExternalLink,
  KeyRound,
  Link2,
  Mail,
  MessageCircle,
  Monitor,
  Moon,
  RefreshCw,
  Save,
  Send,
  ShieldCheck,
  Sparkles,
  Sun,
  UsersRound,
  Webhook,
  Zap,
} from "lucide-react";
import { useWorkspace } from "./workspace-context";
import { useTheme, type ThemeMode } from "@/components/theme-provider";
import { useLocale } from "@/components/locale-provider";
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

type MetaPagesReport = {
  webhookUrl: string;
  verifyTokenConfigured: boolean;
  connected: {
    pageId: string;
    pageName: string;
    igId: string;
    igUsername: string;
    defaultInboundCompanyId?: string;
  };
  pages: Array<{
    id: string;
    name: string;
    subscribed: boolean;
    instagram: { id: string; username: string } | null;
  }>;
};

type HealthReport = {
  whatsapp: {
    configured: boolean;
    source: "company" | "platform" | "env" | "none";
    phoneNumberId: string;
    appIdConfigured?: boolean;
    appSecretConfigured: boolean;
    canAutoUpgrade?: boolean;
    tokenValid: boolean;
    tokenType?: "permanent" | "long_lived" | "temporary" | "unknown";
    tokenExpiresAt: string | null;
    tokenIsPermanent: boolean;
    hoursRemaining: number | null;
    daysRemaining?: number | null;
    displayPhoneNumber: string | null;
    verifiedName: string | null;
    qualityRating: string | null;
    error: string | null;
  };
  webhookUrl: string;
  verifyTokenConfigured: boolean;
  emailDirectConfigured?: boolean;
  inboxWebhookConfigured?: boolean;
  recentWebhooks?: WebhookEventLog[];
  aiProvider: "gemini" | "openrouter" | "openai" | "local";
  aiModel: string;
  remindersMode: "webhook" | "whatsapp" | "internal";
};

export function Settings() {
  const router = useRouter();
  const { data, setData, refresh, notify } = useWorkspace();
  const [autoReminders, setAutoReminders] = useState(data.company.autoReminders);
  const [autoReplies, setAutoReplies] = useState(data.company.autoReplies);
  const [autoFollowups, setAutoFollowups] = useState(Boolean(data.company.autoFollowups ?? true));
  const [autoWhatsappAiReply, setAutoWhatsappAiReply] = useState(Boolean(data.company.autoWhatsappAiReply ?? false));
  const [autoRunning, setAutoRunning] = useState(false);
  const [autoReport, setAutoReport] = useState<Record<string, number | string> | null>(null);
  const [waAutoReminders, setWaAutoReminders] = useState(Boolean(data.company.whatsappAutoReminders));
  const [waPhoneId, setWaPhoneId] = useState(data.company.whatsappPhoneNumberId || "");
  const [waAppId, setWaAppId] = useState(data.company.whatsappAppId || "");
  const [waToken, setWaToken] = useState("");
  const [waSecret, setWaSecret] = useState("");
  const [applyAllCompanies, setApplyAllCompanies] = useState(!data.integrations.isDemo);
  const [upgradingToken, setUpgradingToken] = useState(false);
  const [upgradeResult, setUpgradeResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [integrationOpen, setIntegrationOpen] = useState(false);
  const [health, setHealth] = useState<HealthReport | null>(null);
  const [healthLoading, setHealthLoading] = useState(true);
  const [testPhone, setTestPhone] = useState("");
  const [testMode, setTestMode] = useState<"text" | "template">("text");
  const [testSending, setTestSending] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [metaPages, setMetaPages] = useState<MetaPagesReport | null>(null);
  const [subscribingPageId, setSubscribingPageId] = useState("");
  const [routingCompanySaving, setRoutingCompanySaving] = useState(false);
  const [metaSyncing, setMetaSyncing] = useState(false);
  const [copiedMetaUrl, setCopiedMetaUrl] = useState(false);
  const [profileName, setProfileName] = useState(data.user.name);
  const [profileTitle, setProfileTitle] = useState(data.user.title);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [profileSaving, setProfileSaving] = useState(false);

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
    let active = true;
    Promise.all([
      fetch("/api/whatsapp/status", { cache: "no-store" }).then((res) => (res.ok ? res.json() : null)),
      fetch("/api/meta/channels", { cache: "no-store" }).then((res) => (res.ok ? res.json() : null)),
    ])
      .then(([waJson, metaJson]) => {
        if (!active) return;
        if (waJson) setHealth(waJson as HealthReport);
        if (metaJson) setMetaPages(metaJson as MetaPagesReport);
      })
      .finally(() => {
        if (active) setHealthLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function enableMetaPage(pageId: string) {
    setSubscribingPageId(pageId);
    try {
      const res = await fetch("/api/meta/channels", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pageId }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "تعذر تفعيل الصفحة");
      notify(json.message || "تم تفعيل الصفحة بنجاح");
      const refreshMeta = await fetch("/api/meta/channels", { cache: "no-store" });
      if (refreshMeta.ok) setMetaPages((await refreshMeta.json()) as MetaPagesReport);
    } catch (err) {
      notify(err instanceof Error ? err.message : "تعذر تفعيل الصفحة", "error");
    } finally {
      setSubscribingPageId("");
    }
  }

  async function setInboundDefaultCompany() {
    setRoutingCompanySaving(true);
    try {
      const res = await fetch("/api/meta/channels", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ setAsDefaultInbound: true }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "تعذر تحديث توجيه الرسائل");
      notify(json.message || "تم التحديث بنجاح");
      const refreshMeta = await fetch("/api/meta/channels", { cache: "no-store" });
      if (refreshMeta.ok) setMetaPages((await refreshMeta.json()) as MetaPagesReport);
    } catch (err) {
      notify(err instanceof Error ? err.message : "تعذر تحديث التوجيه", "error");
    } finally {
      setRoutingCompanySaving(false);
    }
  }

  async function syncMetaNow() {
    setMetaSyncing(true);
    try {
      const res = await fetch("/api/meta/sync", { method: "POST" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "تعذرت المزامنة");
      await Promise.all([refresh("clients"), refresh("conversations")]);
      notify(
        `تمت مزامنة Meta: ${json.messagesImported || 0} رسائل جديدة · ${json.clientsCreated || 0} عملاء`,
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : "تعذرت المزامنة", "error");
    } finally {
      setMetaSyncing(false);
    }
  }

  async function saveProfile() {
    setProfileSaving(true);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: profileName,
          title: profileTitle,
          ...(newPassword ? { currentPassword, newPassword } : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "تعذر تحديث الحساب");
      setData((curr) => ({ ...curr, user: json.user }));
      setCurrentPassword("");
      setNewPassword("");
      notify(
        json.passwordChanged
          ? "تم تحديث بيانات الحساب وكلمة المرور بنجاح"
          : "تم تحديث الملف الشخصي بنجاح",
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : "تعذر تحديث الحساب", "error");
    } finally {
      setProfileSaving(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    const values = Object.fromEntries(new FormData(event.currentTarget));
    const prefs =
      data.company.preferences && typeof data.company.preferences === "object"
        ? (data.company.preferences as { taxNumber?: string; showMudeerBranding?: boolean })
        : {};
    const payload = {
      ...values,
      taxRate: Number(values.taxRate ?? 15),
      taxNumber: String(values.taxNumber ?? prefs.taxNumber ?? "").trim(),
      showMudeerBranding: values.showMudeerBranding === "on",
      autoReminders,
      autoReplies,
      autoFollowups,
      autoWhatsappAiReply,
      whatsappPhoneNumberId: waPhoneId,
      whatsappAppId: waAppId,
      whatsappAutoReminders: waAutoReminders,
      applyToAllCompanies: applyAllCompanies,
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
          whatsappAppIdConfigured: Boolean(waAppId.trim() || current.integrations.whatsappAppIdConfigured),
          whatsappAppSecret: Boolean(waSecret.trim() || result.record.whatsappAppSecretConfigured),
          whatsappAutoReminders: waAutoReminders,
        },
      }));
      setWaToken("");
      setWaSecret("");
      if (result.tokenUpgrade?.message) {
        setUpgradeResult({
          ok: result.tokenUpgrade.upgraded || result.tokenUpgrade.tokenType === "permanent",
          text: `${result.tokenUpgrade.message}${result.appliedPlatformWide ? " · تم تعميمه على جميع الشركات الحالية والجديدة." : ""}`,
        });
        notify(result.tokenUpgrade.message, result.tokenUpgrade.upgraded || result.tokenUpgrade.tokenType === "permanent" ? "success" : "error");
      } else if (result.appliedPlatformWide) {
        notify("تم حفظ الإعدادات وتطبيق ربط واتساب على جميع الشركات الحالية والجديدة ✅");
      } else if (result.platformBlockedForDemo) {
        notify("حُفظ في حساب التجربة فقط — سجّل دخول بحساب شركتك لتعميمه على المنصة كاملة.", "error");
      } else {
        notify("تم حفظ إعدادات الشركة والربط بنجاح");
      }
      await loadHealth();
    } catch (error) {
      notify(error instanceof Error ? error.message : "تعذر الحفظ", "error");
    } finally {
      setSaving(false);
    }
  }

  async function runAllAutomationsNow() {
    setAutoRunning(true);
    setAutoReport(null);
    try {
      const res = await fetch("/api/automation/run", { method: "POST" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "تعذر تشغيل الأتمتة");
      setAutoReport(json);
      await Promise.all([
        refresh("tasks"),
        refresh("invoices"),
        refresh("clients"),
        refresh("conversations"),
      ]);
      notify(`اكتملت دورة الأتمتة — تم إنشاء ${json.created || 0} إجراءات تلقائية`);
    } catch (err) {
      notify(err instanceof Error ? err.message : "تعذر تشغيل الأتمتة", "error");
    } finally {
      setAutoRunning(false);
    }
  }

  async function upgradeTokenNow() {
    setUpgradingToken(true);
    setUpgradeResult(null);
    try {
      const res = await fetch("/api/whatsapp/token-upgrade", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(waToken.trim() ? { accessToken: waToken.trim() } : {}),
          ...(waAppId.trim() ? { appId: waAppId.trim() } : {}),
          ...(waSecret.trim() ? { appSecret: waSecret.trim() } : {}),
          applyToAllCompanies: applyAllCompanies,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        const msg = json.error || "تعذرت ترقية الرمز";
        setUpgradeResult({ ok: false, text: msg });
        notify(msg, "error");
        return;
      }
      setData((curr) => ({
        ...curr,
        company: json.record,
        integrations: {
          ...curr.integrations,
          whatsappTokenStatus: "valid",
          whatsappTokenType: json.tokenType,
          whatsappTokenExpiresAt: json.expiresAt,
        },
      }));
      setWaToken("");
      setWaSecret("");
      setUpgradeResult({ ok: true, text: json.message });
      notify(json.message);
      await loadHealth();
    } catch (err) {
      setUpgradeResult({
        ok: false,
        text: err instanceof Error ? err.message : "خطأ شبكة",
      });
    } finally {
      setUpgradingToken(false);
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
        eyebrow="مركز التحكم والتهيئة"
        title="الإعدادات والربط والباقة"
        description="المظهر والوضع الليلي، ملف الشركة، الفحص الحي لقنوات Meta والذكاء الاصطناعي، وإدارة التكاملات."
      />

      {/* Emerald Intelligence Appearance & Theme Card */}
      <AppearanceCard />

      {/* Live Diagnostics Banner */}
      <section className="panel mb-5 p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex size-10 items-center justify-center rounded-xl bg-[var(--success-bg)] text-emerald">
              <Link2 size={19} />
            </span>
            <div>
              <h3 className="text-sm font-bold text-ink">لوحة فحص الاتصال الحي</h3>
              <p className="mt-0.5 text-xs text-muted">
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
          <div className="rounded-2xl border border-line bg-[var(--surface-subtle)] p-4">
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
              <p className="mt-1.5 text-[10px] text-muted">
                {health.whatsapp.tokenIsPermanent ? (
                  <span className="inline-flex items-center gap-1 font-semibold text-emerald">
                    <CheckCircle2 size={11} />
                    رمز دائم (System User — لا ينتهي أبداً)
                  </span>
                ) : health.whatsapp.tokenType === "long_lived" && health.whatsapp.daysRemaining !== null ? (
                  <span className="inline-flex items-center gap-1 font-semibold text-emerald">
                    <CheckCircle2 size={11} />
                    رمز طويل الأمد — متبقٍ {health.whatsapp.daysRemaining} يوماً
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

          <div className="rounded-2xl border border-line bg-[var(--surface-subtle)] p-4">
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
            <p className="mt-1.5 text-[10px] text-muted">
              يدعم الردود الحرة، مسودات صندوق الوارد، وتحويل الصوت لنص.
            </p>
          </div>

          <div className="rounded-2xl border border-line bg-[var(--surface-subtle)] p-4">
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
            <p className="mt-1.5 text-[10px] text-muted">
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
        <div className="mt-4 rounded-2xl border border-line bg-[var(--surface-subtle)] p-4">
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
                    <span className="text-[10px] text-muted">{relativeTime(ev.createdAt)}</span>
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
              <span className="flex size-10 items-center justify-center rounded-xl bg-[var(--success-bg)] text-emerald">
                <Building2 size={19} />
              </span>
              <div>
                <h3 className="text-sm font-bold">ملف الشركة</h3>
                <p className="mt-1 text-xs text-muted">تظهر في المستندات والفواتير وردود المساعد الذكي.</p>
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
              <div>
                <label className="label">الرقم الضريبي (15 رقماً لتوليد QR الفاتورة)</label>
                <input
                  className="input ltr"
                  name="taxNumber"
                  placeholder="300000000000003"
                  defaultValue={
                    typeof (data.company.preferences as { taxNumber?: string } | undefined)?.taxNumber === "string"
                      ? (data.company.preferences as { taxNumber?: string }).taxNumber
                      : ""
                  }
                />
              </div>
              <label className="flex items-center gap-2.5 self-end rounded-xl border border-line bg-[var(--surface-subtle)] px-3.5 py-2.5 text-xs font-medium text-ink">
                <input
                  type="checkbox"
                  name="showMudeerBranding"
                  defaultChecked={
                    (data.company.preferences as { showMudeerBranding?: boolean } | undefined)?.showMudeerBranding !==
                    false
                  }
                  className="size-4 accent-[#176B57]"
                />
                إظهار «صادرة عبر مُدير الذكي» أسفل الفواتير
              </label>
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
                  <p className="mt-1 text-xs text-muted">
                    يمكن لكل شركة ربط رقم Meta WhatsApp Business مستقل هنا بأمان.
                  </p>
                </div>
              </div>
              <Badge
                tone={
                  health?.whatsapp.source === "platform" || health?.whatsapp.source === "company"
                    ? "green"
                    : health?.whatsapp.source === "env"
                      ? "blue"
                      : "gray"
                }
              >
                {health?.whatsapp.source === "platform"
                  ? "ربط المنصة (كل الشركات)"
                  : health?.whatsapp.source === "company"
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
                  App ID (لترقية الرمز تلقائياً إلى 60 يوماً)
                </label>
                <input
                  className="input ltr"
                  value={waAppId}
                  onChange={(e) => setWaAppId(e.target.value)}
                  placeholder="مثال: 1174217051809527"
                />
              </div>
              <div>
                <label className="label">
                  App Secret (للترقية التلقائية + أمان Webhook){" "}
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
              <div>
                <label className="label">
                  Access Token{" "}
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
              </div>
            </div>

            {/* Smart Token Permanence & Auto-Upgrade Assistant */}
            <div className="mt-4 rounded-2xl border border-[#d6e4cc] bg-[#f4f8ee] p-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 font-bold text-[#2f4d1c]">
                  <Zap size={14} />
                  إنهاء مشكلة انتهاء رمز الوصول كل ساعة
                </p>
                <Button
                  type="button"
                  size="sm"
                  loading={upgradingToken}
                  onClick={upgradeTokenNow}
                >
                  <Zap size={13} />
                  ترقية الرمز الآن إلى 60 يوماً
                </Button>
              </div>
              <p className="mt-1.5 text-[11px] leading-6 text-[#4d623e]">
                عند حفظ <b>App ID</b> + <b>App Secret</b> من لوحة Meta (إعدادات التطبيق ← أساسي)، يقوم التطبيق <b>تلقائياً</b> بتحويل أي رمز مؤقت تلصقه إلى رمز طويل الأمد صالح لـ <b>60 يوماً</b> مع تنبيهك قبل انتهائه بـ 48 ساعة عبر الفحص اليومي التلقائي.
              </p>
              {upgradeResult && (
                <p
                  className={`mt-2 rounded-xl px-3 py-2 text-[11px] font-semibold ${
                    upgradeResult.ok
                      ? "bg-[#e3f5e8] text-[#1c6641]"
                      : "bg-[#fff0ec] text-[#9e3f2e]"
                  }`}
                >
                  {upgradeResult.text}
                </p>
              )}
              <div className="mt-3 rounded-xl border border-[#dce6d5] bg-white p-3 text-[11px] leading-6 text-[#4f5d54]">
                <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-ink">أو الحل الأفضل (رمز دائم لا ينتهي أبداً — Never):</span>
                  <a
                    href="https://business.facebook.com/settings/system-users"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg bg-forest px-2.5 py-1 text-[10px] font-bold text-white hover:bg-[#193b30]"
                  >
                    فتح System Users في Meta
                    <ExternalLink size={11} />
                  </a>
                </div>
                <ol className="mr-4 list-decimal space-y-0.5 text-[10.5px]">
                  <li>أنشئ مستخدم نظام جديد (<b>Add</b> ← Role: <b>Admin</b>).</li>
                  <li>اضغط <b>Assign Assets</b> وأضف تطبيقك <b>مديرك الذكي</b> وحساب <b>WhatsApp</b> بصلاحية كاملة.</li>
                  <li>اضغط <b>Generate New Token</b> ← اختر الصلاحية <b>Never</b> ← فعّل <code>whatsapp_business_messaging</code> و<code>whatsapp_business_management</code>.</li>
                  <li>الصق الرمز في خانة <b>Access Token</b> أعلاه واضغط <b>حفظ الإعدادات</b> — ولن تحتاج تجديده مرة أخرى!</li>
                </ol>
              </div>
              <p className="mt-2 text-[10px] text-[#6d7c64]">
                لا يُعاد إرسال الرموز السرية إلى المتصفح أبداً بعد حفظها.
              </p>
            </div>

            {/* Email & Instagram Channel Readiness */}
            <div className="mt-4 rounded-2xl border border-[#d7e3f4] bg-[#f5f9ff] p-4 text-xs">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 font-bold text-[#1447a6]">
                  <MessageCircle size={15} />
                  قنوات Meta المباشرة (ماسنجر + إنستغرام DM)
                </span>
                <Badge tone={metaPages?.pages?.some((p) => p.subscribed) ? "green" : "amber"}>
                  {metaPages?.pages?.some((p) => p.subscribed)
                    ? "مشترك وجاهز"
                    : "جاهز للتفعيل بنقرة"}
                </Badge>
              </div>
              {metaPages?.webhookUrl && (
                <div className="mb-3 flex items-center gap-2">
                  <code className="flex-1 truncate rounded-lg bg-white px-2.5 py-1.5 font-mono text-[10.5px] ltr">
                    {metaPages.webhookUrl}
                  </code>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={async () => {
                      await navigator.clipboard.writeText(metaPages.webhookUrl).catch(() => undefined);
                      setCopiedMetaUrl(true);
                      window.setTimeout(() => setCopiedMetaUrl(false), 2000);
                    }}
                  >
                    {copiedMetaUrl ? <Check size={12} /> : <Copy size={12} />}
                    {copiedMetaUrl ? "تم" : "نسخ"}
                  </Button>
                </div>
              )}
              {metaPages?.pages && metaPages.pages.length > 0 ? (
                <div className="space-y-2">
                  {metaPages.pages.map((p) => (
                    <div
                      key={p.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#dce6f5] bg-white px-3 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-ink">صفحة فيسبوك: {p.name}</p>
                        <p className="mt-0.5 text-[10.5px] text-[#6d7a71]">
                          {p.instagram ? (
                            <span className="font-semibold text-[#9c3262]">
                              إنستغرام مربوط: @{p.instagram.username || p.instagram.id}
                            </span>
                          ) : (
                            "إنستغرام غير مربوط بهذه الصفحة بعد — اربطه من إعدادات Meta لتفعيل DM المباشر."
                          )}
                        </p>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant={p.subscribed ? "secondary" : "primary"}
                        loading={subscribingPageId === p.id}
                        onClick={() => enableMetaPage(p.id)}
                      >
                        {p.subscribed ? "إعادة تأكيد الاشتراك" : "تفعيل استقبال ماسنجر"}
                      </Button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-[11px] text-[#5c6b63]">
                  ستظهر صفحات فيسبوك وحسابات إنستغرام المرتبطة بالرمز الدائم هنا تلقائياً عند توفرها.
                </p>
              )}
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#dce6f5] pt-3">
                <p className="text-[10.5px] text-[#4e5f76]">
                  {metaPages?.connected?.defaultInboundCompanyId === data.company.id
                    ? `✓ جميع رسائل واتساب وماسنجر وإنستغرام الواردة تصل الآن مباشرة إلى «${data.company.name}».`
                    : `لتوجيه رسائل العملاء الحقيقية (واتساب + ماسنجر + إنستغرام) إلى «${data.company.name}»، فعّل التوجيه أدناه.`}
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    loading={metaSyncing}
                    onClick={syncMetaNow}
                  >
                    <RefreshCw size={13} className={metaSyncing ? "animate-spin" : ""} />
                    مزامنة المحادثات الآن
                  </Button>
                  {!data.integrations.isDemo &&
                    metaPages?.connected?.defaultInboundCompanyId !== data.company.id && (
                      <Button
                        type="button"
                        size="sm"
                        loading={routingCompanySaving}
                        onClick={setInboundDefaultCompany}
                      >
                        توجيه كل الرسائل إلى «{data.company.name}»
                      </Button>
                    )}
                </div>
              </div>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-line bg-[var(--surface-subtle)] p-3 text-[11px]">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 font-bold text-[#2b5485]">
                    <Mail size={14} />
                    البريد الإلكتروني
                  </span>
                  <Badge tone="green">
                    {health?.emailDirectConfigured ? "إرسال مباشر نشط" : "Gmail / Mailto جاهز"}
                  </Badge>
                </div>
                <p className="mt-1.5 leading-5 text-[#66736a]">
                  {health?.emailDirectConfigured
                    ? "يُرسل البريد مباشرة من داخل صندوق الوارد مع إمكانية فتح Gmail."
                    : "جاهز فوراً بدون إعداد: زر «حفظ وفتح Gmail» وتطبيق البريد يملآن الرسالة والموضوع تلقائياً. وللإرسال المباشر من الخادم أضف RESEND_API_KEY."}
                </p>
              </div>
              <div className="rounded-xl border border-line bg-[var(--surface-subtle)] p-3 text-[11px]">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 font-bold text-[#9c3262]">
                    <Camera size={14} />
                    إنستغرام DM
                  </span>
                  <Badge tone="green">جاهز بنقرة واحدة</Badge>
                </div>
                <p className="mt-1.5 leading-5 text-[#66736a]">
                  أضف <code>@username</code> في ملف العميل، وسيقوم زر «نسخ وفتح Instagram DM» بنسخ رسالتك وحفظها وفتح محادثة <code>ig.me/m</code> مباشرة!
                </p>
              </div>
            </div>

            <div className="mt-3 divide-y divide-line border-t border-line pt-1">
              <Toggle
                checked={applyAllCompanies}
                onChange={setApplyAllCompanies}
                label="تطبيق هذا الرمز على المنصة كاملة (كل الشركات الحالية والجديدة)"
                description={
                  data.integrations.isDemo
                    ? "لحماية الشركات الحقيقية، التعميم على المنصة متاح فقط من داخل حساب شركتك (وليس الحساب التجريبي)."
                    : "عند تفعيل هذا الخيار، ترث كل شركة حالية وأي شركة جديدة تُسجّل مستقبلاً هذا الربط تلقائياً ما لم تُدخل رقماً خاصاً بها."
                }
              />
              <Toggle
                checked={waAutoReminders}
                onChange={setWaAutoReminders}
                label="إرسال تذكيرات الفواتير تلقائياً عبر واتساب"
                description="أوقف هذا الخيار أثناء التجربة بأرقام وهمية؛ فعّله فقط عند إدخال أرقام عملاء حقيقية."
              />
            </div>
          </section>

          <section className="panel p-5 sm:p-6">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="flex size-10 items-center justify-center rounded-xl bg-[var(--success-bg)] text-emerald">
                  <Bot size={19} />
                </span>
                <div>
                  <h3 className="text-sm font-bold">مركز الأتمتة الذكية الكاملة</h3>
                  <p className="mt-1 text-xs text-muted">تشغيل تلقائي يومي وعند فتح اللوحة — مع إمكانية التشغيل الفوري بضغطة زر.</p>
                </div>
              </div>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                loading={autoRunning}
                onClick={runAllAutomationsNow}
              >
                <Zap size={14} />
                تشغيل كل الأتمتات الآن
              </Button>
            </div>
            {autoReport && (
              <div className="mb-3 grid grid-cols-2 gap-2 rounded-2xl border border-[#d6e4cc] bg-[#f4f8ee] p-3 text-[11px] sm:grid-cols-3">
                <div>إجراءات جديدة: <b className="text-emerald">{String(autoReport.created ?? 0)}</b></div>
                <div>فواتير متأخرة: <b>{String(autoReport.overdueInvoices ?? 0)}</b></div>
                <div>عملاء خاملون: <b>{String(autoReport.staleClients ?? 0)}</b></div>
                <div>محادثات متأخرة (SLA): <b>{String(autoReport.slaConversations ?? 0)}</b></div>
                <div>طلبات قريبة/متأخرة: <b>{String(autoReport.overdueOrders ?? 0)}</b></div>
                <div>مواعيد خلال 24س: <b>{String(autoReport.upcomingAppointments ?? 0)}</b></div>
              </div>
            )}
            <div className="divide-y divide-line">
              <Toggle
                checked={autoReminders}
                onChange={setAutoReminders}
                label="تحديث الفواتير المتأخرة وتجهيز تذكيرات التحصيل"
                description="يحوّل أي فاتورة تجاوزت الاستحقاق إلى متأخرة وينشئ مهام تحصيل دون تكرار (يومياً 8:00 UTC وعند فتح اللوحة)."
              />
              <Toggle
                checked={autoFollowups}
                onChange={setAutoFollowups}
                label="المتابعة التلقائية للعملاء والطلبات والمحادثات والمواعيد"
                description="يرصد العملاء الصامتين (+7 أيام / تحويل لخطر بعد 14 يوم)، المحادثات غير المجاب عليها (+4 ساعات)، الطلبات المتأخرة، والمواعيد خلال 24 ساعة."
              />
              <Toggle
                checked={autoReplies}
                onChange={setAutoReplies}
                label="إتاحة مسودات الرد الذكية"
                description="يقترح المساعد رداً من سياق المحادثة والفواتير والطلبات، ولا يرسله قبل مراجعتك."
              />
              <Toggle
                checked={autoWhatsappAiReply}
                onChange={setAutoWhatsappAiReply}
                label="الرد التلقائي الذكي بالذكاء الاصطناعي على واتساب الوارد"
                description="عند وصول رسالة جديدة من عميل على واتساب، يجهّز Gemini رداً مبنياً على بيانات حسابه ويرسله تلقائياً (أوقفه إذا كنت تفضّل المراجعة اليدوية دائماً)."
              />
            </div>
            <button
              type="button"
              onClick={() => setIntegrationOpen((value) => !value)}
              className="mt-3 flex w-full items-center justify-between rounded-xl border border-line px-4 py-3 text-right text-xs font-semibold hover:bg-[var(--surface-subtle)]"
            >
              <span className="flex items-center gap-2">
                <Webhook size={15} />
                تفاصيل المتغيرات السحابية (متقدم)
              </span>
              <ChevronDown size={15} className={`transition ${integrationOpen ? "rotate-180" : ""}`} />
            </button>
            {integrationOpen && (
              <div className="mt-3 rounded-xl bg-[var(--surface-subtle)] p-4 text-xs leading-6 text-[#69766d]">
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
              <h3 className="text-sm font-bold">حسابي الشخصي وكلمة المرور</h3>
            </div>
            <div className="space-y-3">
              <div>
                <label className="label">الاسم الظاهر</label>
                <input
                  className="input"
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                />
              </div>
              <div>
                <label className="label">المسمى الوظيفي</label>
                <input
                  className="input"
                  value={profileTitle}
                  onChange={(e) => setProfileTitle(e.target.value)}
                />
              </div>
              {!data.integrations.isDemo && (
                <div className="grid gap-3 border-t border-line pt-3 sm:grid-cols-2">
                  <div>
                    <label className="label">كلمة المرور الحالية</label>
                    <input
                      className="input ltr"
                      type="password"
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      placeholder="للتغيير فقط"
                    />
                  </div>
                  <div>
                    <label className="label">كلمة المرور الجديدة</label>
                    <input
                      className="input ltr"
                      type="password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="8 أحرف فأكثر"
                    />
                  </div>
                </div>
              )}
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="w-full"
                loading={profileSaving}
                onClick={saveProfile}
              >
                <Save size={14} />
                حفظ بيانات الحساب
              </Button>
              {!data.integrations.isDemo && (
                <button
                  type="button"
                  onClick={async () => {
                    if (!window.confirm("سيتم تسجيل الخروج من هذا الجهاز وكل الأجهزة الأخرى. متابعة؟")) return;
                    const res = await fetch("/api/auth/logout-all", { method: "POST" });
                    const json = await res.json().catch(() => ({}));
                    if (!res.ok) {
                      notify(json.error || "تعذر إنهاء الجلسات", "error");
                      return;
                    }
                    router.replace("/login");
                    router.refresh();
                  }}
                  className="w-full rounded-xl border border-line bg-[var(--surface-subtle)] px-3 py-2 text-[11px] font-semibold text-[var(--danger)] transition hover:bg-[var(--danger-bg)]"
                >
                  تسجيل الخروج من جميع الأجهزة
                </button>
              )}
            </div>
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
                  <p className="mt-0.5 text-[10px] text-muted">{data.user.title}</p>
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
                      <p className="mt-0.5 text-[10px] text-muted">
                        {data.appointments.filter((item) => item.staffName === name).length} مواعيد ·{" "}
                        {data.orders.filter((item) => item.assignedTo === name).length} طلبات
                      </p>
                    </div>
                  </div>
                ))}
            </div>
          </section>

          <section className="panel p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles size={17} className="text-emerald" />
                <h3 className="text-sm font-bold text-ink">الباقة ومقياس الاستهلاك</h3>
              </div>
              <Badge tone="green">
                {data.company.plan === "growth" ? "Growth" : data.company.plan === "pro" ? "Pro" : "Starter"}
              </Badge>
            </div>
            <div className="space-y-3 text-xs">
              {[
                {
                  label: "رصيد الذكاء الاصطناعي المتبقي",
                  used: Math.max(0, data.company.aiMonthlyLimit - data.company.aiCredits),
                  limit: data.company.aiMonthlyLimit || 1000,
                },
                { label: "العملاء النشطون", used: data.clients.length, limit: data.company.plan === "pro" ? 5000 : 1000 },
                { label: "المحادثات المسجلة", used: data.conversations.length, limit: data.company.plan === "pro" ? 10000 : 2500 },
                { label: "الفواتير والعروض", used: data.invoices.length, limit: data.company.plan === "pro" ? 10000 : 2000 },
              ].map((meter) => {
                const pct = Math.min(100, Math.round((meter.used / Math.max(1, meter.limit)) * 100));
                return (
                  <div key={meter.label}>
                    <div className="mb-1 flex items-center justify-between text-[11px]">
                      <span className="text-muted">{meter.label}</span>
                      <span className="font-bold text-ink">
                        {meter.used.toLocaleString("en-US")} / {meter.limit.toLocaleString("en-US")}
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                      <div
                        className={`h-full rounded-full transition-all ${
                          pct >= 90 ? "bg-[var(--danger)]" : pct >= 70 ? "bg-[var(--warning)]" : "bg-emerald"
                        }`}
                        style={{ width: `${Math.max(pct, meter.used > 0 ? 4 : 0)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
            <p className="mt-3 text-[10px] leading-5 text-muted">
              جاهز للربط مع بوابات الدفع (Stripe / Moyasar) عند التوسّع التجاري.
            </p>
          </section>

          <section className="panel p-5">
            <div className="flex items-center gap-3">
              <Database size={18} className="text-emerald" />
              <div>
                <h3 className="text-sm font-bold text-ink">بياناتك ملكك</h3>
                <p className="mt-1 text-xs leading-5 text-muted">
                  نزّل كل السجلات بصيغة JSON (دون تضمين مفاتيح واتساب السرية).
                </p>
              </div>
            </div>
            <Button type="button" variant="secondary" className="mt-4 w-full" onClick={exportWorkspace}>
              <Download size={15} />
              تنزيل نسخة كاملة
            </Button>
            <div className="mt-4 flex items-center gap-2 border-t border-line pt-4 text-[10px] text-muted">
              <ShieldCheck size={14} className="text-emerald" />
              جلسة آمنة · تشفير كلمة المرور · عزل كامل لبيانات كل شركة
            </div>
          </section>
        </div>
      </form>
    </div>
  );
}

function AppearanceCard() {
  const { mode, setMode, resolved } = useTheme();
  const { locale, setLocale } = useLocale();
  const options: Array<{
    mode: ThemeMode;
    title: string;
    description: string;
    icon: typeof Sun;
    previewBg: string;
    previewCard: string;
    previewBar: string;
  }> = [
    {
      mode: "light",
      title: "الوضع الفاتح",
      description: "الافتراضي — خلفيات هادئة وتباين مريح للعمل اليومي",
      icon: Sun,
      previewBg: "bg-[#F5F8F6]",
      previewCard: "bg-white border-[#E4EBE7]",
      previewBar: "bg-[#103C35]",
    },
    {
      mode: "dark",
      title: "الوضع الداكن",
      description: "مريح للعين في الإضاءة الخافتة مع الحفاظ على هوية Emerald",
      icon: Moon,
      previewBg: "bg-[#0A1412]",
      previewCard: "bg-[#111F1C] border-[#213732]",
      previewBar: "bg-[#0C2A25]",
    },
    {
      mode: "system",
      title: "تلقائي حسب النظام",
      description: "يتبع إعدادات جهازك تلقائياً بين الفاتح والداكن",
      icon: Monitor,
      previewBg: "bg-gradient-to-l from-[#F5F8F6] via-[#F5F8F6] to-[#0A1412]",
      previewCard: "bg-surface border-line",
      previewBar: "bg-[#176B57]",
    },
  ];

  return (
    <section className="panel mb-5 p-5 sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-xl bg-forest text-lime">
            {resolved === "dark" ? <Moon size={18} /> : <Sun size={18} />}
          </span>
          <div>
            <h3 className="text-sm font-bold text-ink">المظهر ونظام العرض — Emerald Intelligence</h3>
            <p className="mt-0.5 text-xs text-muted">
              اختر الوضع المريح لك. يُحفظ اختيارك تلقائياً في متصفحك ويُطبّق فوراً على كل الصفحات.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-line bg-[var(--surface-subtle)] p-0.5 text-[11px] font-bold">
            <button
              type="button"
              onClick={() => setLocale("ar")}
              className={`rounded-lg px-2.5 py-1 transition ${
                locale === "ar" ? "bg-forest text-lime" : "text-muted hover:text-ink"
              }`}
            >
              العربية RTL
            </button>
            <button
              type="button"
              onClick={() => setLocale("en")}
              className={`rounded-lg px-2.5 py-1 transition ${
                locale === "en" ? "bg-forest text-lime" : "text-muted hover:text-ink"
              }`}
            >
              English LTR
            </button>
          </div>
          <div className="flex items-center gap-2 rounded-full border border-line bg-[var(--surface-subtle)] px-3 py-1.5 text-[10px] font-semibold text-muted">
            <span className="size-3 rounded-full bg-[#103C35] ring-1 ring-black/10" title="Deep Emerald #103C35" />
            <span className="size-3 rounded-full bg-[#176B57] ring-1 ring-black/10" title="Rich Green #176B57" />
            <span className="size-3 rounded-full bg-[#C8F169] ring-1 ring-black/10" title="Intelligence Lime #C8F169" />
            <span>الهوية الرسمية</span>
          </div>
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        {options.map((opt) => {
          const active = mode === opt.mode;
          const Icon = opt.icon;
          return (
            <button
              key={opt.mode}
              type="button"
              onClick={() => setMode(opt.mode)}
              className={`group rounded-2xl border p-4 text-right transition ${
                active
                  ? "border-emerald bg-[var(--success-bg)]/60 ring-2 ring-emerald/20"
                  : "border-line bg-surface hover:border-[var(--line-strong)] hover:bg-[var(--surface-hover)]"
              }`}
              aria-pressed={active}
            >
              <div className={`mb-3 flex h-14 overflow-hidden rounded-xl border border-line ${opt.previewBg}`}>
                <div className={`w-5 shrink-0 ${opt.previewBar}`} />
                <div className="flex flex-1 flex-col justify-center gap-1.5 p-2">
                  <div className={`h-2 w-2/3 rounded-full border ${opt.previewCard}`} />
                  <div className="flex gap-1.5">
                    <div className={`h-4 flex-1 rounded-md border ${opt.previewCard}`} />
                    <div className="h-4 w-6 rounded-md bg-[#C8F169]" />
                  </div>
                </div>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-xs font-bold text-ink">
                  <Icon size={14} className={active ? "text-emerald" : "text-muted"} />
                  {opt.title}
                </span>
                {active && (
                  <span className="flex size-5 items-center justify-center rounded-full bg-emerald text-white">
                    <Check size={11} />
                  </span>
                )}
              </div>
              <p className="mt-1.5 text-[11px] leading-5 text-muted">{opt.description}</p>
            </button>
          );
        })}
      </div>
    </section>
  );
}
