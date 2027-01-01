"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  Copy,
  FileScan,
  FileText,
  Merge,
  Plus,
  ShieldCheck,
  Trash2,
  Upload,
  UsersRound,
} from "lucide-react";
import { useWorkspace } from "./workspace-context";
import { Badge, Button, EmptyState } from "@/components/ui";
import { SectionHeader } from "./shared";
import { renderTemplate } from "@/lib/default-templates";
import { relativeTime } from "@/lib/utils";

type TemplateRow = { id: string; kind: string; name: string; subject: string; body: string; variables: string[]; isSystem: boolean };
type DupGroup = { key: string; reason: string; clients: Array<{ id: string; companyName: string; name: string; phone: string; email: string }> };
type Member = { id: string; name: string; email: string; role: string; title: string };
type Invite = { id: string; email: string; role: string; status: string; createdAt: string };
type AuditRow = { id: string; actorName: string; entityType: string; action: string; createdAt: string };

export function ToolsHub() {
  const { data, notify, refresh, openForm } = useWorkspace();
  const [tab, setTab] = useState<"templates" | "duplicates" | "import" | "ocr" | "team">("templates");

  // Templates
  const [templates, setTemplates] = useState<TemplateRow[]>([]);
  // Duplicates
  const [dups, setDups] = useState<DupGroup[]>([]);
  // Import CSV
  const [csvText, setCsvText] = useState("");
  // OCR
  const [ocrLoading, setOcrLoading] = useState(false);
  const [ocrResult, setOcrResult] = useState<{ extracted: Record<string, unknown>; matchedClient: { id: string; companyName: string } | null } | null>(null);
  // Team & Audit
  const [members, setMembers] = useState<Member[]>([]);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [audits, setAudits] = useState<AuditRow[]>([]);

  const loadTemplates = useCallback(async () => {
    const res = await fetch("/api/templates", { cache: "no-store" });
    if (res.ok) setTemplates((await res.json()).templates || []);
  }, []);

  const loadDups = useCallback(async () => {
    const res = await fetch("/api/clients/duplicates", { cache: "no-store" });
    if (res.ok) setDups((await res.json()).groups || []);
  }, []);

  const loadTeam = useCallback(async () => {
    const res = await fetch("/api/team", { cache: "no-store" });
    if (res.ok) {
      const json = await res.json();
      setMembers(json.members || []);
      setInvites(json.invitations || []);
      setAudits(json.auditLogs || []);
    }
  }, []);

  useEffect(() => {
    const id = window.setTimeout(() => {
      if (tab === "templates") void loadTemplates();
      if (tab === "duplicates") void loadDups();
      if (tab === "team") void loadTeam();
    }, 0);
    return () => window.clearTimeout(id);
  }, [tab, loadTemplates, loadDups, loadTeam]);

  async function addTemplate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const res = await fetch("/api/templates", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(Object.fromEntries(new FormData(form))),
    });
    if (res.ok) {
      form.reset();
      notify("تم حفظ القالب الجديد");
      await loadTemplates();
    }
  }

  async function mergeClients(primaryId: string, duplicateId: string) {
    const res = await fetch("/api/clients/duplicates", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ primaryId, duplicateId }),
    });
    const json = await res.json();
    if (!res.ok) {
      notify(json.error || "تعذر الدمج", "error");
      return;
    }
    notify("تم دمج الملفين ونقل كل الطلبات والفواتير والمحادثات بأمان");
    await loadDups();
    await refresh("clients");
  }

  async function importCsv() {
    const lines = csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (!lines.length) {
      notify("الصق صفوف CSV أولاً (الاسم، الشركة، الهاتف، البريد)", "error");
      return;
    }
    const rows = lines.map((line) => {
      const [name, companyName, phone, email] = line.split(",").map((s) => s.trim());
      return { name, companyName: companyName || name, phone, email };
    });
    const res = await fetch("/api/import", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rows, skipDuplicates: true }),
    });
    const json = await res.json();
    if (!res.ok) {
      notify(json.error || "تعذر الاستيراد", "error");
      return;
    }
    notify(`تم استيراد ${json.imported} عملاء جدد (تخطّي ${json.skipped} مكرر/غير صالح)`);
    setCsvText("");
    await refresh("clients");
  }

  async function handleOcrFile(file: File | undefined) {
    if (!file) return;
    setOcrLoading(true);
    setOcrResult(null);
    try {
      const base64Data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      const res = await fetch("/api/ai/extract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mimeType: file.type, base64Data }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setOcrResult({ extracted: json.extracted, matchedClient: json.matchedClient });
      notify("تم استخراج بيانات المستند — راجعها قبل الحفظ");
    } catch (e) {
      notify(e instanceof Error ? e.message : "تعذر تحليل المستند", "error");
    } finally {
      setOcrLoading(false);
    }
  }

  async function inviteMember(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const res = await fetch("/api/team", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(Object.fromEntries(new FormData(form))),
    });
    const json = await res.json();
    if (!res.ok) {
      notify(json.error || "تعذر إرسال الدعوة", "error");
      return;
    }
    form.reset();
    notify("تم إنشاء دعوة الموظف بنجاح");
    await loadTeam();
  }

  return (
    <div>
      <SectionHeader
        eyebrow="أدوات الإنتاجية والفريق"
        title="القوالب، دمج المكررات، الاستيراد، OCR، والفريق"
        description="كل الأدوات اليومية التي تختصر الوقت وتمنع التكرار وتنظّم عمل فريقك وسجل التدقيق."
      />

      <div className="mb-5 flex flex-wrap gap-2">
        {(
          [
            ["templates", "مكتبة القوالب", FileText],
            ["duplicates", "كشف ودمج المكررات", Merge],
            ["import", "استيراد CSV", Upload],
            ["ocr", "قراءة فاتورة OCR", FileScan],
            ["team", "الفريق وسجل التدقيق", UsersRound],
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

      {tab === "templates" && (
        <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
          <section className="space-y-3">
            {templates.map((t) => {
              const sample = renderTemplate(t.body, {
                client_name: data.clients[0]?.name || "أحمد",
                company_name: data.company.name,
                invoice_number: "INV-2093",
                amount: "2,500",
                currency: data.company.currency,
                due_date: "2027-01-15",
              });
              return (
                <div key={t.id} className="panel p-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Badge tone="green">{t.kind}</Badge>
                      <h3 className="text-xs font-bold text-ink">{t.name}</h3>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => {
                          void navigator.clipboard.writeText(sample);
                          notify("تم نسخ نص القالب");
                        }}
                        className="rounded-lg p-1.5 text-muted hover:bg-[var(--surface-subtle)] hover:text-emerald"
                        aria-label="نسخ"
                      >
                        <Copy size={14} />
                      </button>
                      {!t.isSystem && (
                        <button
                          onClick={async () => {
                            await fetch(`/api/templates?id=${t.id}`, { method: "DELETE" });
                            await loadTemplates();
                          }}
                          className="rounded-lg p-1.5 text-muted hover:bg-[var(--danger-bg)] hover:text-[var(--danger)]"
                          aria-label="حذف"
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="mt-2 rounded-xl bg-[var(--surface-subtle)] p-3 text-xs leading-6 text-ink">
                    {sample}
                  </p>
                </div>
              );
            })}
          </section>

          <section className="panel h-fit p-5">
            <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-ink">
              <Plus size={15} className="text-emerald" />
              إنشاء قالب مخصص
            </h3>
            <form onSubmit={addTemplate} className="space-y-3">
              <input className="input" name="name" placeholder="اسم القالب" required />
              <select className="input" name="kind" defaultValue="followup">
                <option value="welcome">ترحيب</option>
                <option value="followup">متابعة</option>
                <option value="collection">تحصيل</option>
                <option value="quote">عرض سعر</option>
                <option value="invoice">فاتورة</option>
                <option value="task">مهمة</option>
              </select>
              <textarea
                className="input min-h-28"
                name="body"
                required
                placeholder="مثال: أهلاً {{client_name}}، تذكير بالفاتورة {{invoice_number}}..."
              />
              <Button type="submit" className="w-full">
                حفظ القالب
              </Button>
            </form>
          </section>
        </div>
      )}

      {tab === "duplicates" && (
        <section className="panel p-5">
          {dups.length ? (
            <div className="space-y-4">
              {dups.map((g) => (
                <div key={g.key} className="rounded-2xl border border-line p-4">
                  <div className="mb-3 flex items-center justify-between">
                    <Badge tone="amber">{g.reason}</Badge>
                    {g.clients.length >= 2 && (
                      <Button
                        size="sm"
                        onClick={() => mergeClients(g.clients[0].id, g.clients[1].id)}
                      >
                        <Merge size={13} />
                        دمج في «{g.clients[0].companyName}»
                      </Button>
                    )}
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {g.clients.map((c) => (
                      <div key={c.id} className="rounded-xl bg-[var(--surface-subtle)] p-3 text-xs">
                        <p className="font-bold text-ink">{c.companyName}</p>
                        <p className="mt-1 text-muted">
                          {c.name} · {c.phone || c.email || "—"}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              icon={<Merge />}
              title="لا توجد ملفات عملاء مكررة"
              description="قاعدة عملائك نظيفة وموحّدة حالياً."
            />
          )}
        </section>
      )}

      {tab === "import" && (
        <section className="panel p-5">
          <h3 className="text-sm font-bold text-ink">استيراد عملاء سريع من CSV</h3>
          <p className="mt-1 text-xs text-muted">
            الصق كل عميل في سطر بصيغة: <code className="ltr">الاسم, اسم الشركة, الهاتف الدولي, البريد</code> — يُكتشف التكرار تلقائياً.
          </p>
          <textarea
            className="input mt-4 min-h-40 ltr font-mono text-xs"
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            placeholder={"أحمد علي, شركة النور, +201001234567, ahmed@alnoor.com\nسارة محمد, متجر أفق, +966551234567, sara@ofuq.sa"}
          />
          <div className="mt-4 flex justify-end">
            <Button onClick={importCsv}>
              <Upload size={14} />
              فحص واستيراد العملاء
            </Button>
          </div>
        </section>
      )}

      {tab === "ocr" && (
        <section className="panel p-5">
          <h3 className="text-sm font-bold text-ink">استخراج بيانات فاتورة أو إيصال بالذكاء الاصطناعي (OCR)</h3>
          <p className="mt-1 text-xs text-muted">
            ارفع صورة JPG/PNG/WebP أو PDF — سيتم استخراج الحقول واقتراح مطابقة العملاء الموجودين لمراجعتها قبل الحفظ.
          </p>
          <label className="mt-4 flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-line bg-[var(--surface-subtle)]/50 p-8 text-center transition hover:border-emerald">
            <FileScan size={28} className="mb-2 text-emerald" />
            <span className="text-xs font-bold text-ink">
              {ocrLoading ? "جارٍ قراءة المستند عبر Gemini..." : "اضغط لرفع صورة أو PDF للفاتورة"}
            </span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,application/pdf"
              className="hidden"
              onChange={(e) => handleOcrFile(e.target.files?.[0])}
            />
          </label>
          {ocrResult && (
            <div className="mt-4 rounded-2xl border border-[var(--success-border)] bg-[var(--success-bg)]/50 p-4 text-xs">
              <div className="mb-2 flex items-center justify-between">
                <span className="font-bold text-emerald">البيانات المستخرجة (للمراجعة قبل الاعتماد)</span>
                {ocrResult.matchedClient && (
                  <Badge tone="green">عميل مطابق: {ocrResult.matchedClient.companyName}</Badge>
                )}
              </div>
              <pre className="thin-scrollbar overflow-x-auto rounded-xl bg-surface p-3 text-[11px] text-ink ltr">
                {JSON.stringify(ocrResult.extracted, null, 2)}
              </pre>
              <Button
                size="sm"
                className="mt-3"
                onClick={() =>
                  openForm("invoices", undefined, {
                    clientId: ocrResult.matchedClient?.id || "",
                    notes: `مستخرج بـ OCR من فاتورة رقم ${String(ocrResult.extracted.documentNumber || "")}`,
                    items: Array.isArray(ocrResult.extracted.items) ? ocrResult.extracted.items : [],
                  })
                }
              >
                تعبئة نموذج الفاتورة للمراجعة
              </Button>
            </div>
          )}
        </section>
      )}

      {tab === "team" && (
        <div className="grid gap-5 xl:grid-cols-[1.2fr_1fr]">
          <div className="space-y-5">
            <section className="panel p-5">
              <h3 className="mb-3 text-sm font-bold text-ink">أعضاء الفريق ({members.length})</h3>
              <div className="divide-y divide-line">
                {members.map((m) => (
                  <div key={m.id} className="flex items-center justify-between py-2.5 text-xs">
                    <div>
                      <p className="font-bold text-ink">{m.name}</p>
                      <p className="text-[11px] text-muted">{m.email}</p>
                    </div>
                    <Badge tone={m.role === "owner" ? "lime" : "gray"}>{m.role}</Badge>
                  </div>
                ))}
              </div>
            </section>

            <section className="panel p-5">
              <h3 className="mb-3 text-sm font-bold text-ink">دعوة موظف جديد</h3>
              <form onSubmit={inviteMember} className="grid gap-3 sm:grid-cols-2">
                <input className="input" name="name" placeholder="الاسم" required />
                <input className="input ltr" name="email" type="email" placeholder="staff@company.com" required />
                <select className="input" name="role" defaultValue="sales">
                  <option value="manager">مدير</option>
                  <option value="sales">مبيعات</option>
                  <option value="finance">مالية</option>
                  <option value="support">دعم عملاء</option>
                  <option value="viewer">عرض فقط</option>
                </select>
                <Button type="submit">إنشاء دعوة</Button>
              </form>
              {invites.length > 0 && (
                <div className="mt-4 space-y-2 border-t border-line pt-3">
                  {invites.map((inv) => (
                    <div key={inv.id} className="flex items-center justify-between text-xs">
                      <span className="text-ink">{inv.email} ({inv.role})</span>
                      <Badge tone={inv.status === "pending" ? "amber" : "gray"}>{inv.status}</Badge>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          <section className="panel p-5">
            <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-ink">
              <ShieldCheck size={16} className="text-emerald" />
              سجل التدقيق (`audit_logs`)
            </h3>
            {audits.length ? (
              <div className="divide-y divide-line">
                {audits.slice(0, 20).map((a) => (
                  <div key={a.id} className="py-2.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-ink">
                        {a.actorName} — {a.entityType}
                      </span>
                      <Badge tone="gray">{a.action}</Badge>
                    </div>
                    <p className="mt-0.5 text-[10px] text-muted">{relativeTime(a.createdAt)}</p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="py-6 text-center text-xs text-muted">لا توجد سجلات تدقيق بعد.</p>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
