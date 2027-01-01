"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Bot, Check, Play, Plus, ShieldCheck, Trash2, X, Zap } from "lucide-react";
import { useWorkspace } from "./workspace-context";
import { Badge, Button, EmptyState, Modal, Toggle } from "@/components/ui";
import { SectionHeader } from "./shared";
import { relativeTime } from "@/lib/utils";

type Agent = { key: string; name: string; role: string; triggers: string[] };
type Rule = {
  id: string;
  name: string;
  agentKey: string;
  triggerEvent: string;
  enabled: boolean;
  approvalRequired: boolean;
  lastRunAt: string | null;
  runCount: number;
};
type Run = { id: string; agentKey: string; status: string; summary: string; createdAt: string };
type PendingAction = {
  id: string;
  toolName: string;
  title: string;
  summary: string;
  status: string;
  createdAt: string;
};

const TRIGGER_LABELS: Record<string, string> = {
  invoice_overdue: "تأخر فاتورة",
  client_stale: "توقف تواصل عميل 14+ يوم",
  conversation_unanswered: "محادثة بلا رد > 4 ساعات",
  order_due: "طلب قريب/متأخر التسليم",
  deal_stalled: "صفقة متوقفة 7+ أيام",
};

export function AutomationHub() {
  const { notify, refresh } = useWorkspace();
  const [agents, setAgents] = useState<Agent[]>([]);
  const [rules, setRules] = useState<Rule[]>([]);
  const [runs, setRuns] = useState<Run[]>([]);
  const [actions, setActions] = useState<PendingAction[]>([]);
  const [running, setRunning] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch("/api/automation/rules", { cache: "no-store" });
    const json = await res.json();
    if (res.ok) {
      setAgents(json.agents || []);
      setRules(json.rules || []);
      setRuns(json.runs || []);
      setActions(json.actions || []);
    }
  }, []);

  useEffect(() => {
    const id = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(id);
  }, [load]);

  async function runNow() {
    setRunning(true);
    try {
      const res = await fetch("/api/automation/rules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ runNow: true }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      notify(`تم تنفيذ ${json.executed} قواعد ورصد ${json.matched} حالات`);
      await load();
      await refresh("tasks");
    } catch (e) {
      notify(e instanceof Error ? e.message : "تعذر التشغيل", "error");
    } finally {
      setRunning(false);
    }
  }

  async function toggleRule(rule: Rule, field: "enabled" | "approvalRequired") {
    const res = await fetch("/api/automation/rules", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: rule.id, [field]: !rule[field] }),
    });
    if (res.ok) await load();
  }

  async function createRule(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const res = await fetch("/api/automation/rules", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: fd.get("name"),
        agentKey: fd.get("agentKey"),
        triggerEvent: fd.get("triggerEvent"),
        approvalRequired: fd.get("approvalRequired") === "on",
      }),
    });
    if (res.ok) {
      notify("تمت إضافة القاعدة بنجاح");
      setCreateOpen(false);
      await load();
    }
  }

  async function deleteRule(id: string) {
    const res = await fetch(`/api/automation/rules?id=${id}`, { method: "DELETE" });
    if (res.ok) await load();
  }

  async function decideAction(id: string, decision: "approve" | "reject") {
    const res = await fetch(`/api/assistant/actions/${id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ decision }),
    });
    if (res.ok) {
      notify(decision === "approve" ? "تم اعتماد وتنفيذ الإجراء" : "تم رفض الإجراء");
      await load();
      if (decision === "approve") {
        await refresh("tasks");
        await refresh("invoices");
      }
    }
  }

  const pendingActions = actions.filter((a) => a.status === "pending");

  return (
    <div>
      <SectionHeader
        eyebrow="الأتمتة والوكلاء الذكيون"
        title="قواعد When → If → Then والموافقات"
        description="قواعد أتمتة قابلة للتخصيص، 6 وكلاء محدودي الصلاحية، وقائمة موافقات بشرية قبل أي إجراء حساس."
        action={
          <>
            <Button variant="secondary" onClick={() => setCreateOpen(true)}>
              <Plus size={15} />
              قاعدة جديدة
            </Button>
            <Button loading={running} onClick={runNow}>
              <Play size={15} />
              تشغيل القواعد الآن
            </Button>
          </>
        }
      />

      {/* Pending Human Approval Queue */}
      {pendingActions.length > 0 && (
        <section className="mb-5 rounded-[22px] border border-[var(--warning-border)] bg-[var(--warning-bg)]/60 p-5">
          <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-ink">
            <ShieldCheck size={17} className="text-[var(--warning)]" />
            بانتظار موافقتك ({pendingActions.length})
          </h3>
          <div className="grid gap-3 md:grid-cols-2">
            {pendingActions.map((a) => (
              <div key={a.id} className="rounded-xl border border-line bg-surface p-4">
                <p className="text-xs font-bold text-ink">{a.title}</p>
                <p className="mt-1 text-[11px] leading-5 text-muted">{a.summary}</p>
                <div className="mt-3 flex gap-2">
                  <Button size="sm" onClick={() => decideAction(a.id, "approve")}>
                    <Check size={13} />
                    اعتماد وتنفيذ
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => decideAction(a.id, "reject")}>
                    <X size={13} />
                    رفض
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Scoped AI Agents */}
      <section className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {agents.map((ag) => {
          const count = rules.filter((r) => r.agentKey === ag.key && r.enabled).length;
          return (
            <div key={ag.key} className="panel p-4">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-xs font-bold text-ink">
                  <span className="flex size-8 items-center justify-center rounded-xl bg-forest text-lime">
                    <Bot size={15} />
                  </span>
                  {ag.name}
                </span>
                <Badge tone={count > 0 ? "green" : "gray"}>{count > 0 ? `${count} مفعّلة` : "موقوف"}</Badge>
              </div>
              <p className="mt-2.5 text-[11px] leading-5 text-muted">{ag.role}</p>
            </div>
          );
        })}
      </section>

      <div className="grid gap-5 xl:grid-cols-[1.35fr_1fr]">
        {/* Rules List */}
        <section className="panel p-5">
          <h3 className="mb-4 flex items-center gap-2 text-sm font-bold text-ink">
            <Zap size={16} className="text-emerald" />
            قواعد الأتمتة المخصصة
          </h3>
          {rules.length ? (
            <div className="divide-y divide-line">
              {rules.map((r) => (
                <div key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3.5 first:pt-0">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-ink">{r.name}</p>
                    <p className="mt-1 text-[11px] text-muted">
                      الحدث: {TRIGGER_LABELS[r.triggerEvent] || r.triggerEvent} · نُفّذت {r.runCount} مرة
                      {r.lastRunAt ? ` · آخر تشغيل ${relativeTime(r.lastRunAt)}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => toggleRule(r, "approvalRequired")}
                      className="rounded-lg border border-line px-2 py-1 text-[10px] font-semibold text-muted hover:text-ink"
                      title="اشتراط موافقة بشرية"
                    >
                      {r.approvalRequired ? "بموافقة" : "تلقائي"}
                    </button>
                    <Toggle checked={r.enabled} onChange={() => toggleRule(r, "enabled")} label={r.name} />
                    <button
                      onClick={() => deleteRule(r.id)}
                      className="text-muted hover:text-[var(--danger)]"
                      aria-label="حذف القاعدة"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState icon={<Zap />} title="لا توجد قواعد" description="أضف أول قاعدة When → If → Then." />
          )}
        </section>

        {/* Execution Log */}
        <section className="panel p-5">
          <h3 className="mb-4 text-sm font-bold text-ink">سجل تنفيذ القواعد</h3>
          {runs.length ? (
            <div className="space-y-2.5">
              {runs.slice(0, 12).map((run) => (
                <div key={run.id} className="rounded-xl border border-line p-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <Badge tone={run.status === "ok" ? "green" : run.status === "pending_approval" ? "amber" : "gray"}>
                      {run.status === "ok" ? "نجح" : run.status === "pending_approval" ? "بانتظار موافقة" : "تخطّي"}
                    </Badge>
                    <span className="text-[10px] text-muted">{relativeTime(run.createdAt)}</span>
                  </div>
                  <p className="mt-1.5 text-[11px] leading-5 text-ink">{run.summary}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="py-6 text-center text-xs text-muted">اضغط «تشغيل القواعد الآن» لمشاهدة سجل التنفيذ.</p>
          )}
        </section>
      </div>

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="إنشاء قاعدة When → If → Then">
        <form onSubmit={createRule} className="space-y-4 p-5">
          <div>
            <label className="label">اسم القاعدة</label>
            <input className="input" name="name" required placeholder="مثال: عند تأخر فاتورة أنشئ مهمة تحصيل" />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label">الحدث (When)</label>
              <select className="input" name="triggerEvent" defaultValue="invoice_overdue">
                {Object.entries(TRIGGER_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">الوكيل المسؤول</label>
              <select className="input" name="agentKey" defaultValue="finance">
                {agents.map((a) => (
                  <option key={a.key} value={a.key}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs font-semibold text-ink">
            <input type="checkbox" name="approvalRequired" />
            اطلب موافقتي قبل التنفيذ (موصى به للعمليات الحساسة)
          </label>
          <div className="flex justify-end gap-2 border-t border-line pt-4">
            <Button type="button" variant="ghost" onClick={() => setCreateOpen(false)}>
              إلغاء
            </Button>
            <Button type="submit">حفظ القاعدة</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
