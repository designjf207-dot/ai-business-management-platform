"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ArrowLeft, ArrowRight, FileText, Plus, ShoppingBag, Target, Trash2 } from "lucide-react";
import { useWorkspace } from "./workspace-context";
import { Badge, Button, Modal } from "@/components/ui";
import { SectionHeader } from "./shared";
import { formatMoney } from "@/lib/utils";

type Opp = {
  id: string;
  clientId: string | null;
  title: string;
  stage: string;
  value: string;
  probability: number;
  expectedCloseAt: string | null;
  lostReason: string;
  ownerName: string;
  source: string;
  notes: string;
  updatedAt: string;
};

const STAGES = [
  { key: "lead", label: "عميل محتمل", tone: "gray" as const },
  { key: "qualified", label: "مؤهّل", tone: "blue" as const },
  { key: "proposal", label: "عرض سعر", tone: "amber" as const },
  { key: "negotiation", label: "تفاوض", tone: "violet" as const },
  { key: "won", label: "مكسوبة", tone: "green" as const },
  { key: "lost", label: "خاسرة", tone: "red" as const },
];

export function Pipeline() {
  const { data, notify, refresh } = useWorkspace();
  const [rows, setRows] = useState<Opp[]>([]);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const currency = data.company.currency || "SAR";

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/opportunities", { cache: "no-store" });
      const json = await res.json();
      if (res.ok) setRows(json.opportunities || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const id = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(id);
  }, [load]);

  async function createOpp(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const payload = Object.fromEntries(new FormData(e.currentTarget));
    const res = await fetch("/api/opportunities", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    if (!res.ok) {
      notify(json.error || "تعذر إنشاء الفرصة", "error");
      return;
    }
    notify("تمت إضافة الفرصة إلى مسار المبيعات");
    setCreateOpen(false);
    await load();
  }

  async function moveStage(id: string, stage: string) {
    const res = await fetch("/api/opportunities", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, stage }),
    });
    if (res.ok) {
      await load();
      notify("تم تحديث مرحلة الصفقة");
    }
  }

  async function convert(id: string, convertTo: "quote" | "order") {
    const res = await fetch("/api/opportunities", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, convertTo }),
    });
    if (res.ok) {
      notify(convertTo === "quote" ? "تم تحويل الفرصة إلى عرض سعر مسودة" : "تم تحويل الفرصة إلى طلب مؤكد");
      await load();
      await refresh(convertTo === "quote" ? "invoices" : "orders");
    }
  }

  async function remove(id: string) {
    const res = await fetch(`/api/opportunities?id=${id}`, { method: "DELETE" });
    if (res.ok) {
      notify("تم حذف الفرصة");
      await load();
    }
  }

  const openTotal = rows
    .filter((o) => !["won", "lost"].includes(o.stage))
    .reduce((s, o) => s + Number(o.value), 0);
  const weighted = rows
    .filter((o) => !["won", "lost"].includes(o.stage))
    .reduce((s, o) => s + Number(o.value) * (o.probability / 100), 0);

  return (
    <div>
      <SectionHeader
        eyebrow="دورة المبيعات الكاملة"
        title="مسار الصفقات والفرص (Kanban)"
        description="Lead → Qualified → Proposal → Negotiation → Won — مع قيمة مرجّحة وتحويل بنقرة إلى عرض سعر أو طلب."
        action={
          <Button onClick={() => setCreateOpen(true)}>
            <Plus size={15} />
            فرصة جديدة
          </Button>
        }
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        <div className="panel p-4">
          <p className="text-[11px] text-muted">إجمالي الفرص المفتوحة</p>
          <p className="mt-1 text-2xl font-bold text-ink">{formatMoney(openTotal, currency)}</p>
        </div>
        <div className="panel p-4">
          <p className="text-[11px] text-muted">القيمة المرجّحة حسب الاحتمالية</p>
          <p className="mt-1 text-2xl font-bold text-emerald">{formatMoney(weighted, currency)}</p>
        </div>
        <div className="panel p-4">
          <p className="text-[11px] text-muted">إجمالي الصفقات المكسوبة</p>
          <p className="mt-1 text-2xl font-bold text-ink">
            {rows.filter((o) => o.stage === "won").length} / {rows.length}
          </p>
        </div>
      </div>

      {loading ? (
        <p className="panel p-8 text-center text-sm text-muted">جارٍ تحميل المسار...</p>
      ) : (
        <div className="thin-scrollbar flex gap-3 overflow-x-auto pb-4">
          {STAGES.map((stage, idx) => {
            const stageRows = rows.filter((o) => o.stage === stage.key);
            const sum = stageRows.reduce((s, o) => s + Number(o.value), 0);
            return (
              <div key={stage.key} className="panel flex w-[275px] shrink-0 flex-col bg-[var(--surface-subtle)]/50 p-3">
                <div className="mb-3 flex items-center justify-between px-1">
                  <div className="flex items-center gap-2">
                    <Badge tone={stage.tone}>{stage.label}</Badge>
                    <span className="text-[11px] font-bold text-muted">{stageRows.length}</span>
                  </div>
                  <span className="text-[11px] font-semibold text-ink ltr">
                    {sum.toLocaleString("en-US")}
                  </span>
                </div>
                <div className="space-y-2.5">
                  {stageRows.map((opp) => (
                    <article key={opp.id} className="rounded-xl border border-line bg-surface p-3 shadow-[var(--shadow-xs)]">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs font-bold leading-5 text-ink">{opp.title}</p>
                        <button
                          onClick={() => remove(opp.id)}
                          className="text-muted hover:text-[var(--danger)]"
                          aria-label="حذف"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                      <p className="mt-1 text-[11px] text-muted">
                        {data.clients.find((c) => c.id === opp.clientId)?.companyName || "دون عميل"}
                      </p>
                      <div className="mt-2.5 flex items-center justify-between text-xs">
                        <span className="font-bold text-emerald ltr">{formatMoney(opp.value, currency)}</span>
                        <span className="rounded-md bg-[var(--surface-subtle)] px-1.5 py-0.5 text-[10px] font-semibold text-muted">
                          {opp.probability}%
                        </span>
                      </div>
                      <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-line pt-2.5">
                        {idx > 0 && (
                          <button
                            onClick={() => moveStage(opp.id, STAGES[idx - 1].key)}
                            className="rounded-lg border border-line p-1 text-muted hover:bg-[var(--surface-subtle)] hover:text-ink"
                            title="المرحلة السابقة"
                          >
                            <ArrowRight size={12} />
                          </button>
                        )}
                        {idx < STAGES.length - 1 && (
                          <button
                            onClick={() => moveStage(opp.id, STAGES[idx + 1].key)}
                            className="rounded-lg border border-line p-1 text-muted hover:bg-[var(--surface-subtle)] hover:text-emerald"
                            title="المرحلة التالية"
                          >
                            <ArrowLeft size={12} />
                          </button>
                        )}
                        <button
                          onClick={() => convert(opp.id, "quote")}
                          className="mr-auto inline-flex items-center gap-1 rounded-lg bg-[var(--surface-subtle)] px-2 py-1 text-[10px] font-semibold text-ink hover:bg-[var(--success-bg)] hover:text-emerald"
                        >
                          <FileText size={11} />
                          عرض
                        </button>
                        <button
                          onClick={() => convert(opp.id, "order")}
                          className="inline-flex items-center gap-1 rounded-lg bg-[var(--success-bg)] px-2 py-1 text-[10px] font-semibold text-emerald hover:opacity-85"
                        >
                          <ShoppingBag size={11} />
                          طلب
                        </button>
                      </div>
                    </article>
                  ))}
                  {stageRows.length === 0 && (
                    <div className="flex flex-col items-center rounded-xl border border-dashed border-line py-6 text-[11px] text-muted">
                      <Target size={16} className="mb-1 opacity-40" />
                      فارغة
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="إضافة فرصة بيع جديدة">
        <form onSubmit={createOpp} className="space-y-4 p-5">
          <div>
            <label className="label">عنوان الصفقة / الفرصة</label>
            <input className="input" name="title" required placeholder="مثال: باقة هوية بصرية كاملة" />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label">العميل</label>
              <select className="input" name="clientId">
                <option value="">اختر عميلاً (اختياري)</option>
                {data.clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.companyName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">القيمة المتوقعة ({currency})</label>
              <input className="input ltr" name="value" type="number" min="0" step="0.01" required />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label">المرحلة</label>
              <select className="input" name="stage" defaultValue="lead">
                {STAGES.map((s) => (
                  <option key={s.key} value={s.key}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">احتمالية الإغلاق %</label>
              <input className="input ltr" name="probability" type="number" min="0" max="100" defaultValue="30" />
            </div>
          </div>
          <div>
            <label className="label">ملاحظات</label>
            <textarea className="input min-h-20" name="notes" />
          </div>
          <div className="flex justify-end gap-2 border-t border-line pt-4">
            <Button type="button" variant="ghost" onClick={() => setCreateOpen(false)}>
              إلغاء
            </Button>
            <Button type="submit">حفظ الفرصة</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
