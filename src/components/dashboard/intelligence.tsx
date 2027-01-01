"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  ArrowLeft,
  Brain,
  Database,
  Plus,
  Radar,
  SlidersHorizontal,
  Sparkles,
  Trash2,
} from "lucide-react";
import type { BiDigest, SimulationResult } from "@/lib/bi-engine";
import { useWorkspace } from "./workspace-context";
import { Badge, Button, EmptyState } from "@/components/ui";
import { SectionHeader } from "./shared";
import { formatDate, formatMoney } from "@/lib/utils";

type MemoryRow = {
  id: string;
  sourceType: string;
  kind: string;
  title: string;
  content: string;
  occurredAt: string;
};

export function IntelligenceHub() {
  const { data, notify } = useWorkspace();
  const [tab, setTab] = useState<"bi" | "radar" | "memory" | "twin">("bi");
  const [period, setPeriod] = useState<"daily" | "weekly" | "monthly">("monthly");
  const [digest, setDigest] = useState<BiDigest | null>(null);
  const [narrative, setNarrative] = useState("");
  const [loadingAi, setLoadingAi] = useState(false);

  const [memory, setMemory] = useState<MemoryRow[]>([]);
  const [memQuery, setMemQuery] = useState("");

  const [simInput, setSimInput] = useState({
    priceChangePct: 0,
    expenseChangePct: 0,
    loseTopClient: false,
    newHireMonthlyCost: 0,
    paymentDelayExtraDays: 0,
    churnPct: 0,
  });
  const [simResult, setSimResult] = useState<SimulationResult | null>(null);
  const currency = data.company.currency || "SAR";

  const loadBi = useCallback(async (withNarrative = false) => {
    if (withNarrative) setLoadingAi(true);
    try {
      const res = await fetch(
        `/api/intelligence?period=${period}${withNarrative ? "&narrative=true" : ""}`,
        { cache: "no-store" },
      );
      const json = await res.json();
      if (res.ok) {
        setDigest(json.digest);
        if (json.narrative) setNarrative(json.narrative);
      }
    } finally {
      if (withNarrative) setLoadingAi(false);
    }
  }, [period]);

  const loadMemory = useCallback(async () => {
    const res = await fetch(`/api/memory?q=${encodeURIComponent(memQuery)}`, { cache: "no-store" });
    const json = await res.json();
    if (res.ok) setMemory(json.items || []);
  }, [memQuery]);

  const runSim = useCallback(async () => {
    const res = await fetch("/api/intelligence", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(simInput),
    });
    const json = await res.json();
    if (res.ok) setSimResult(json.result);
  }, [simInput]);

  useEffect(() => {
    const id = window.setTimeout(() => {
      void loadBi(false);
    }, 0);
    return () => window.clearTimeout(id);
  }, [loadBi]);

  useEffect(() => {
    const id = window.setTimeout(() => {
      if (tab === "memory") void loadMemory();
      if (tab === "twin") void runSim();
    }, 0);
    return () => window.clearTimeout(id);
  }, [tab, loadMemory, runSim]);

  async function addMemory(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const payload = Object.fromEntries(new FormData(form));
    const res = await fetch("/api/memory", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      form.reset();
      notify("تم حفظ العنصر في ذاكرة الأعمال");
      await loadMemory();
    }
  }

  async function deleteMemory(id: string) {
    const res = await fetch(`/api/memory?id=${id}`, { method: "DELETE" });
    if (res.ok) await loadMemory();
  }

  const confLabel = (c: string) =>
    c === "high" ? "ثقة عالية" : c === "medium" ? "ثقة متوسطة" : "تقديري";

  return (
    <div>
      <SectionHeader
        eyebrow="العقل التشغيلي والابتكار"
        title="الذكاء التنفيذي والرادار والتوأم الرقمي"
        description="تحليل حتمي مرتبط بمصادر البيانات الفعلية، رادار مخاطر تنبؤي، ذاكرة أعمال، ومحاكاة سيناريوهات."
      />

      <div className="mb-5 flex flex-wrap gap-2">
        {(
          [
            ["bi", "العقل التشغيلي BI", Brain],
            ["radar", `رادار المخاطر (${digest?.radar.length || 0})`, Radar],
            ["memory", "ذاكرة الأعمال", Database],
            ["twin", "التوأم الرقمي", SlidersHorizontal],
          ] as const
        ).map(([k, label, Icon]) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
              tab === k
                ? "bg-forest text-white"
                : "border border-line bg-surface text-muted hover:text-ink"
            }`}
          >
            <Icon size={14} />
            {label}
          </button>
        ))}
      </div>

      {tab === "bi" && digest && (
        <div className="space-y-5">
          <section className="ai-accent-card rounded-[24px] p-6 text-white">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Sparkles size={17} className="text-lime" />
                <span className="text-xs font-bold text-lime">الملخص التنفيذي</span>
                {(["daily", "weekly", "monthly"] as const).map((p) => (
                  <button
                    key={p}
                    onClick={() => setPeriod(p)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                      period === p ? "bg-lime text-[#103C35]" : "bg-white/10 text-white/75"
                    }`}
                  >
                    {p === "daily" ? "يومي" : p === "weekly" ? "أسبوعي" : "شهري"}
                  </button>
                ))}
              </div>
              <Button variant="lime" size="sm" loading={loadingAi} onClick={() => loadBi(true)}>
                <Sparkles size={14} />
                تفسير تنفيذي بـ Gemini
              </Button>
            </div>
            <p className="mt-4 text-lg font-semibold leading-8">{digest.headline}</p>
            {narrative && (
              <div className="mt-4 whitespace-pre-wrap rounded-2xl border border-white/15 bg-black/20 p-4 text-xs leading-7 text-white/90">
                {narrative}
              </div>
            )}
          </section>

          <div className="grid gap-4 md:grid-cols-2">
            {digest.findings.map((f) => (
              <Link
                key={f.id}
                href={f.sourceHref}
                className="panel p-5 transition hover:border-[var(--line-strong)]"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold text-ink">{f.title}</p>
                    <p className="mt-1.5 text-xs leading-6 text-muted">{f.explanation}</p>
                  </div>
                  <Badge tone={f.tone === "good" ? "green" : f.tone === "danger" ? "red" : "amber"}>
                    {f.metric}
                  </Badge>
                </div>
                <div className="mt-3 flex items-center justify-between border-t border-line pt-3 text-[11px] text-muted">
                  <span>المصدر: {f.sourceLabel}</span>
                  <span className="font-semibold text-emerald">{confLabel(f.confidence)}</span>
                </div>
              </Link>
            ))}
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <section className="panel p-5">
              <h3 className="mb-3 text-sm font-bold text-ink">توقعات التدفق النقدي (90 يوماً)</h3>
              <div className="space-y-3">
                {digest.cashflowForecast.map((row) => (
                  <div key={row.window} className="rounded-xl border border-line p-3 text-xs">
                    <div className="flex justify-between font-bold text-ink">
                      <span>{row.window}</span>
                      <span className={row.net >= 0 ? "text-emerald ltr" : "text-[var(--danger)] ltr"}>
                        {formatMoney(row.net, currency)}
                      </span>
                    </div>
                    <div className="mt-1.5 flex justify-between text-[11px] text-muted">
                      <span>متوقع داخل: {formatMoney(row.expectedIn, currency)}</span>
                      <span>متوقع خارج: {formatMoney(row.expectedOut, currency)}</span>
                    </div>
                  </div>
                ))}
              </div>
            </section>
            <section className="panel p-5">
              <h3 className="mb-3 text-sm font-bold text-ink">أعمار المستحقات</h3>
              <div className="space-y-2.5">
                {digest.aging.map((b) => (
                  <div key={b.label} className="flex items-center justify-between rounded-xl border border-line p-3 text-xs">
                    <span className="text-ink">
                      {b.label} <span className="text-muted">({b.count})</span>
                    </span>
                    <span className="font-bold text-ink ltr">{formatMoney(b.amount, currency)}</span>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>
      )}

      {tab === "radar" && digest && (
        <div className="grid gap-4 md:grid-cols-2">
          {digest.radar.length ? (
            digest.radar.map((r) => (
              <section key={r.id} className="panel p-5">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-sm font-bold text-ink">{r.title}</h3>
                  <Badge tone={r.probability >= 75 ? "red" : "amber"}>احتمال {r.probability}%</Badge>
                </div>
                <p className="mt-2 text-xs leading-6 text-muted">
                  <b className="text-ink">البيانات الكاشفة: </b>
                  {r.evidence}
                </p>
                <p className="mt-2 text-xs leading-6 text-emerald">
                  <b>الإجراء المقترح: </b>
                  {r.suggestedAction}
                </p>
                <div className="mt-4 flex items-center justify-between border-t border-line pt-3 text-xs">
                  <span className="text-muted">
                    الأثر المتوقع: <b className="text-ink">{r.impactLabel}</b> · {confLabel(r.confidence)}
                  </span>
                  <Link href={r.href} className="inline-flex items-center gap-1 font-bold text-emerald hover:underline">
                    تنفيذ
                    <ArrowLeft size={13} />
                  </Link>
                </div>
              </section>
            ))
          ) : (
            <EmptyState
              icon={<Radar />}
              title="الرادار هادئ"
              description="لا توجد مخاطر عالية مرصودة بناءً على بياناتك الحالية."
            />
          )}
        </div>
      )}

      {tab === "memory" && (
        <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
          <section className="panel p-5">
            <input
              className="input mb-4"
              placeholder="ابحث في القرارات والوعود والملاحظات..."
              value={memQuery}
              onChange={(e) => setMemQuery(e.target.value)}
            />
            {memory.length ? (
              <div className="divide-y divide-line">
                {memory.map((m) => (
                  <div key={m.id} className="py-3.5 first:pt-0">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Badge tone={m.kind === "decision" ? "green" : m.kind === "commitment" ? "amber" : "gray"}>
                          {m.kind === "decision" ? "قرار" : m.kind === "commitment" ? "وعد / التزام" : m.kind === "summary" ? "ملخص" : "ملاحظة"}
                        </Badge>
                        <p className="text-xs font-bold text-ink">{m.title}</p>
                      </div>
                      <button onClick={() => deleteMemory(m.id)} className="text-muted hover:text-[var(--danger)]">
                        <Trash2 size={13} />
                      </button>
                    </div>
                    <p className="mt-2 text-xs leading-6 text-muted">{m.content}</p>
                    <p className="mt-1.5 text-[10px] text-[var(--muted-soft)]">
                      المصدر: {m.sourceType} · {formatDate(m.occurredAt, "ar-SA", true)}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState
                icon={<Database />}
                title="ذاكرة الأعمال فارغة"
                description="وثّق القرارات والوعود مع العملاء ليجيبك المساعد مستقبلاً مع المصدر والتاريخ."
              />
            )}
          </section>

          <section className="panel p-5">
            <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-ink">
              <Plus size={15} className="text-emerald" />
              إضافة إلى الذاكرة التشغيلية
            </h3>
            <form onSubmit={addMemory} className="space-y-3">
              <input className="input" name="title" placeholder="عنوان القرار أو الاتفاق" required />
              <select className="input" name="kind" defaultValue="decision">
                <option value="decision">قرار</option>
                <option value="commitment">وعد / التزام</option>
                <option value="summary">ملخص اجتماع</option>
                <option value="note">ملاحظة</option>
              </select>
              <textarea className="input min-h-28" name="content" placeholder="التفاصيل والسياق والمرجع..." required />
              <Button type="submit" className="w-full">
                حفظ في ذاكرة الشركة
              </Button>
            </form>
          </section>
        </div>
      )}

      {tab === "twin" && (
        <div className="grid gap-5 lg:grid-cols-[1fr_1.2fr]">
          <section className="panel space-y-4 p-5">
            <h3 className="text-sm font-bold text-ink">متغيرات المحاكاة (ماذا لو؟)</h3>
            <SimSlider label="تعديل الأسعار %" value={simInput.priceChangePct} min={-30} max={50} onChange={(v) => setSimInput((s) => ({ ...s, priceChangePct: v }))} />
            <SimSlider label="تغيّر المصروفات %" value={simInput.expenseChangePct} min={-30} max={80} onChange={(v) => setSimInput((s) => ({ ...s, expenseChangePct: v }))} />
            <SimSlider label="نسبة فقدان عملاء (Churn) %" value={simInput.churnPct} min={0} max={50} onChange={(v) => setSimInput((s) => ({ ...s, churnPct: v }))} />
            <SimSlider label="تأخير تحصيل إضافي (أيام)" value={simInput.paymentDelayExtraDays} min={0} max={90} onChange={(v) => setSimInput((s) => ({ ...s, paymentDelayExtraDays: v }))} />
            <div>
              <label className="label">تكلفة موظف جديد شهرياً ({currency})</label>
              <input
                className="input ltr"
                type="number"
                min="0"
                value={simInput.newHireMonthlyCost}
                onChange={(e) => setSimInput((s) => ({ ...s, newHireMonthlyCost: Number(e.target.value) || 0 }))}
              />
            </div>
            <label className="flex items-center gap-2 text-xs font-semibold text-ink">
              <input
                type="checkbox"
                checked={simInput.loseTopClient}
                onChange={(e) => setSimInput((s) => ({ ...s, loseTopClient: e.target.checked }))}
              />
              محاكاة فقدان أكبر عميل ({simResult?.baseline.topClientName || "—"})
            </label>
            <Button onClick={runSim} className="w-full">
              تشغيل المحاكاة
            </Button>
          </section>

          {simResult && (
            <section className="panel space-y-4 p-5">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-ink">مقارنة خط الأساس الفعلي بالمحاكاة</h3>
                <Badge tone={simResult.delta.riskLevel === "high" ? "red" : simResult.delta.riskLevel === "moderate" ? "amber" : "green"}>
                  {simResult.delta.riskLevel === "high" ? "مخاطرة عالية" : simResult.delta.riskLevel === "moderate" ? "مخاطرة متوسطة" : "مستقر"}
                </Badge>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-2xl border border-line bg-[var(--surface-subtle)] p-4 text-xs">
                  <p className="font-bold text-emerald">الواقع الفعلي (محسوب)</p>
                  <p className="mt-2">إيراد شهري: <b>{formatMoney(simResult.baseline.monthlyRevenue, currency)}</b></p>
                  <p className="mt-1">مصروف شهري: <b>{formatMoney(simResult.baseline.monthlyExpenses, currency)}</b></p>
                  <p className="mt-2 text-sm font-bold text-ink">الصافي السنوي: {formatMoney(simResult.baseline.annualNet, currency)}</p>
                </div>
                <div className="rounded-2xl border border-[var(--warning-border)] bg-[var(--warning-bg)]/50 p-4 text-xs">
                  <p className="font-bold text-[var(--warning)]">نتيجة المحاكاة (تقدير افتراضي)</p>
                  <p className="mt-2">إيراد شهري: <b>{formatMoney(simResult.simulated.monthlyRevenue, currency)}</b></p>
                  <p className="mt-1">مصروف شهري: <b>{formatMoney(simResult.simulated.monthlyExpenses, currency)}</b></p>
                  <p className="mt-2 text-sm font-bold text-ink">الصافي السنوي: {formatMoney(simResult.simulated.annualNet, currency)}</p>
                </div>
              </div>
              <div className="rounded-xl border border-line p-3 text-xs">
                <p>
                  الفارق السنوي المتوقع:{" "}
                  <b className={simResult.delta.annualNetDelta >= 0 ? "text-emerald" : "text-[var(--danger)]"}>
                    {formatMoney(simResult.delta.annualNetDelta, currency)}
                  </b>
                  {simResult.simulated.delayedCashExposure > 0 && (
                    <> · سيولة متأثرة مؤقتاً بالتأخير: <b>{formatMoney(simResult.simulated.delayedCashExposure, currency)}</b></>
                  )}
                </p>
              </div>
              <div className="space-y-1 text-[11px] leading-5 text-muted">
                <p className="font-bold text-ink">الافتراضات المستخدمة:</p>
                {simResult.assumptions.map((a) => (
                  <p key={a}>• {a}</p>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}

function SimSlider({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
}) {
  return (
    <label className="block">
      <div className="flex justify-between text-xs font-semibold text-ink">
        <span>{label}</span>
        <span className="ltr text-emerald">{value}%</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-2 w-full accent-[#176B57]"
      />
    </label>
  );
}
