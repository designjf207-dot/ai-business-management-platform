"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  CircleDollarSign,
  Download,
  Plus,
  ReceiptText,
  Scale,
  Trash2,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { useWorkspace } from "./workspace-context";
import { Badge, Button, EmptyState, Modal } from "@/components/ui";
import { MetricCard, SectionHeader } from "./shared";
import { downloadCsv } from "@/lib/export";
import { formatDate, formatMoney } from "@/lib/utils";

type PaymentRow = {
  id: string;
  invoiceId: string | null;
  clientId: string | null;
  amount: string;
  currency: string;
  method: string;
  reference: string;
  reconciled: boolean;
  paidAt: string;
  notes: string;
};

type ExpenseRow = {
  id: string;
  category: string;
  vendor: string;
  description: string;
  amount: string;
  taxAmount: string;
  currency: string;
  paymentMethod: string;
  status: string;
  incurredAt: string;
  notes: string;
};

type DupGroup = {
  key: string;
  invoices: Array<{ id: string; documentNumber: string; total: string; issueDate: string; clientName: string }>;
};

export function Finance() {
  const { data, notify, refresh } = useWorkspace();
  const [tab, setTab] = useState<"payments" | "expenses" | "duplicates">("payments");
  const [payments, setPayments] = useState<PaymentRow[]>([]);
  const [expenses, setExpenses] = useState<ExpenseRow[]>([]);
  const [dups, setDups] = useState<DupGroup[]>([]);
  const [summary, setSummary] = useState({
    totalPayments: 0,
    totalExpenses: 0,
    netCash: 0,
    profitMarginPct: 0,
    reconciledTotal: 0,
    unreconciledCount: 0,
  });
  const [modalOpen, setModalOpen] = useState<"payment" | "expense" | null>(null);
  const [loading, setLoading] = useState(true);
  const currency = data.company.currency || "SAR";

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/finance", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setPayments(json.payments || []);
      setExpenses(json.expenses || []);
      setDups(json.duplicateInvoices || []);
      setSummary(json.summary || {});
    } catch (e) {
      notify(e instanceof Error ? e.message : "تعذر تحميل المالية", "error");
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    const id = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(id);
  }, [load]);

  async function submitEntry(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fd = new FormData(event.currentTarget);
    const payload = { ...Object.fromEntries(fd), type: modalOpen };
    const idem = `fin-${modalOpen}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const res = await fetch("/api/finance", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Idempotency-Key": idem },
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    if (!res.ok) {
      notify(json.error || "تعذر الحفظ", "error");
      return;
    }
    notify(modalOpen === "payment" ? "تم تسجيل الدفعة وتحديث رصيد الفاتورة" : "تم تسجيل المصروف بنجاح");
    setModalOpen(null);
    await load();
    if (modalOpen === "payment") await refresh("invoices");
  }

  async function toggleReconcile(row: PaymentRow) {
    const res = await fetch("/api/finance", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "payment", id: row.id, reconciled: !row.reconciled }),
    });
    if (res.ok) {
      notify(row.reconciled ? "تم إلغاء المطابقة" : "تمت مطابقة وتسوية الدفعة");
      await load();
    }
  }

  async function removeRow(type: "payment" | "expense", id: string) {
    const res = await fetch(`/api/finance?type=${type}&id=${id}`, { method: "DELETE" });
    if (res.ok) {
      notify("تم حذف السجل");
      await load();
    }
  }

  function exportLedger() {
    if (tab === "expenses") {
      downloadCsv(`mudir-expenses-${new Date().toISOString().slice(0, 10)}.csv`, [
        ["التاريخ", "الوصف", "المورد", "التصنيف", "المبلغ", "الضريبة", "الحالة"],
        ...expenses.map((e) => [
          formatDate(e.incurredAt),
          e.description,
          e.vendor,
          e.category,
          e.amount,
          e.taxAmount,
          e.status,
        ]),
      ]);
    } else {
      downloadCsv(`mudir-payments-${new Date().toISOString().slice(0, 10)}.csv`, [
        ["التاريخ", "المرجع", "الطريقة", "المبلغ", "مطابقة", "ملاحظات"],
        ...payments.map((p) => [
          formatDate(p.paidAt),
          p.reference,
          p.method,
          p.amount,
          p.reconciled ? "نعم" : "لا",
          p.notes,
        ]),
      ]);
    }
    notify("تم تصدير السجل بصيغة CSV المتوافقة مع Excel");
  }

  const clientName = (id: string | null) =>
    data.clients.find((c) => c.id === id)?.companyName || "غير مرتبط";
  const invoiceNum = (id: string | null) =>
    data.invoices.find((i) => i.id === id)?.documentNumber || "—";

  return (
    <div>
      <SectionHeader
        eyebrow="الإدارة المالية والربحية"
        title="المدفوعات والمصروفات والتسوية"
        description="دفتر مدفوعات مستقل متزامن مع الفواتير، متابعة المصروفات وصافي الربح، وكشف الفواتير المكررة."
        action={
          <>
            <Button variant="secondary" size="sm" onClick={exportLedger}>
              <Download size={14} />
              تصدير Excel/CSV
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setModalOpen("expense")}>
              <Plus size={14} />
              مصروف
            </Button>
            <Button size="sm" onClick={() => setModalOpen("payment")}>
              <Plus size={14} />
              تسجيل دفعة
            </Button>
          </>
        }
      />

      <div className="mb-5 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <MetricCard
          label="إجمالي المدفوعات المسجلة"
          value={formatMoney(summary.totalPayments, currency)}
          note={`${payments.length} عمليات · ${summary.unreconciledCount} بانتظار المطابقة`}
          icon={<CircleDollarSign size={20} />}
        />
        <MetricCard
          label="إجمالي المصروفات"
          value={formatMoney(summary.totalExpenses, currency)}
          note={`${expenses.length} بنود مسجلة`}
          icon={<TrendingDown size={20} />}
        />
        <MetricCard
          label="صافي التدفق / الربح"
          value={formatMoney(summary.netCash, currency)}
          note={`هامش صافي ${summary.profitMarginPct}%`}
          icon={<TrendingUp size={20} />}
          tone={summary.netCash < 0 ? "danger" : "default"}
        />
        <MetricCard
          label="المدفوعات المسوّاة بنكياً"
          value={formatMoney(summary.reconciledTotal, currency)}
          note={dups.length ? `${dups.length} تنبيهات فواتير مكررة` : "لا فواتير مكررة"}
          icon={<Scale size={20} />}
        />
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        {(
          [
            ["payments", `دفتر المدفوعات (${payments.length})`],
            ["expenses", `المصروفات (${expenses.length})`],
            ["duplicates", `كشف التكرار (${dups.length})`],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            className={`rounded-xl px-4 py-2 text-xs font-semibold transition ${
              tab === k
                ? "bg-forest text-white"
                : "border border-line bg-surface text-muted hover:text-ink"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <section className="panel overflow-hidden">
        {loading ? (
          <p className="p-8 text-center text-sm text-muted">جارٍ تحميل البيانات المالية...</p>
        ) : tab === "payments" ? (
          payments.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[700px] text-right text-xs">
                <thead className="bg-[var(--surface-subtle)] text-muted">
                  <tr>
                    <th className="px-5 py-3 font-semibold">التاريخ</th>
                    <th className="px-3 py-3 font-semibold">العميل</th>
                    <th className="px-3 py-3 font-semibold">الفاتورة</th>
                    <th className="px-3 py-3 font-semibold">الطريقة / المرجع</th>
                    <th className="px-3 py-3 font-semibold">المبلغ</th>
                    <th className="px-3 py-3 font-semibold">التسوية</th>
                    <th className="px-5 py-3" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {payments.map((p) => (
                    <tr key={p.id} className="hover:bg-[var(--surface-hover)]">
                      <td className="px-5 py-3.5 text-muted">{formatDate(p.paidAt)}</td>
                      <td className="px-3 py-3.5 font-semibold text-ink">{clientName(p.clientId)}</td>
                      <td className="px-3 py-3.5 text-muted">{invoiceNum(p.invoiceId)}</td>
                      <td className="px-3 py-3.5 text-muted">
                        {p.method}
                        {p.reference ? ` · ${p.reference}` : ""}
                      </td>
                      <td className="px-3 py-3.5 font-bold text-emerald ltr">
                        {formatMoney(p.amount, p.currency || currency)}
                      </td>
                      <td className="px-3 py-3.5">
                        <button onClick={() => toggleReconcile(p)}>
                          <Badge tone={p.reconciled ? "green" : "amber"} dot>
                            {p.reconciled ? "مسوّاة" : "معلّقة"}
                          </Badge>
                        </button>
                      </td>
                      <td className="px-5 py-3.5 text-left">
                        <button
                          onClick={() => removeRow("payment", p.id)}
                          className="rounded-lg p-1.5 text-muted hover:bg-[var(--danger-bg)] hover:text-[var(--danger)]"
                          aria-label="حذف"
                        >
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState
              icon={<CircleDollarSign />}
              title="لا توجد مدفوعات مسجلة"
              description="سجّل أول دفعة لتحديث أرصدة الفواتير والتقارير تلقائياً."
              action={<Button onClick={() => setModalOpen("payment")}>تسجيل دفعة</Button>}
            />
          )
        ) : tab === "expenses" ? (
          expenses.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[700px] text-right text-xs">
                <thead className="bg-[var(--surface-subtle)] text-muted">
                  <tr>
                    <th className="px-5 py-3 font-semibold">التاريخ</th>
                    <th className="px-3 py-3 font-semibold">الوصف</th>
                    <th className="px-3 py-3 font-semibold">المورد</th>
                    <th className="px-3 py-3 font-semibold">التصنيف</th>
                    <th className="px-3 py-3 font-semibold">الإجمالي</th>
                    <th className="px-5 py-3" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {expenses.map((e) => (
                    <tr key={e.id} className="hover:bg-[var(--surface-hover)]">
                      <td className="px-5 py-3.5 text-muted">{formatDate(e.incurredAt)}</td>
                      <td className="px-3 py-3.5 font-semibold text-ink">{e.description}</td>
                      <td className="px-3 py-3.5 text-muted">{e.vendor || "—"}</td>
                      <td className="px-3 py-3.5">
                        <Badge tone="gray">{e.category}</Badge>
                      </td>
                      <td className="px-3 py-3.5 font-bold text-[var(--danger)] ltr">
                        {formatMoney(Number(e.amount) + Number(e.taxAmount || 0), e.currency || currency)}
                      </td>
                      <td className="px-5 py-3.5 text-left">
                        <button
                          onClick={() => removeRow("expense", e.id)}
                          className="rounded-lg p-1.5 text-muted hover:bg-[var(--danger-bg)] hover:text-[var(--danger)]"
                          aria-label="حذف"
                        >
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState
              icon={<ReceiptText />}
              title="لا توجد مصروفات مسجلة"
              description="أضف مصروفاتك التشغيلية لحساب صافي الربح وهامش الربح بدقة."
              action={<Button onClick={() => setModalOpen("expense")}>إضافة مصروف</Button>}
            />
          )
        ) : dups.length ? (
          <div className="divide-y divide-line p-5">
            {dups.map((g) => (
              <div key={g.key} className="py-3 first:pt-0 last:pb-0">
                <p className="mb-2 flex items-center gap-2 text-xs font-bold text-[var(--warning)]">
                  <AlertTriangle size={14} />
                  اشتباه فواتير مكررة (نفس العميل والمبلغ والتاريخ)
                </p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {g.invoices.map((i) => (
                    <div key={i.id} className="rounded-xl border border-[var(--warning-border)] bg-[var(--warning-bg)] p-3 text-xs">
                      <span className="font-bold text-ink">{i.documentNumber}</span> — {i.clientName} ·{" "}
                      <span className="ltr font-semibold">{formatMoney(i.total, currency)}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState
            icon={<CheckCircle2 />}
            title="لا توجد فواتير مكررة"
            description="تم فحص جميع الفواتير النشطة ولم يُكتشف أي تكرار مشبوه."
          />
        )}
      </section>

      <p className="mt-4 text-[11px] leading-6 text-muted">
        * تنبيه مهني: هذه الوحدة تساعدك على متابعة التدفقات النقدية والربحية التشغيلية، وليست بديلاً عن نظام محاسبي قانوني أو متطلبات الامتثال الضريبي الرسمية في بلدك.
      </p>

      <Modal
        open={modalOpen !== null}
        onClose={() => setModalOpen(null)}
        title={modalOpen === "payment" ? "تسجيل دفعة جديدة" : "تسجيل مصروف تشغيلي"}
      >
        <form onSubmit={submitEntry} className="space-y-4 p-5">
          {modalOpen === "payment" ? (
            <>
              <div>
                <label className="label">الفاتورة المرتبطة (اختياري)</label>
                <select name="invoiceId" className="input">
                  <option value="">دفعة عامة غير مرتبطة بفاتورة</option>
                  {data.invoices
                    .filter((i) => i.kind === "invoice" && i.status !== "paid")
                    .map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.documentNumber} — متبقٍ{" "}
                        {Math.max(0, Number(i.total) - Number(i.paidAmount)).toLocaleString("en-US")} {currency}
                      </option>
                    ))}
                </select>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="label">المبلغ ({currency})</label>
                  <input className="input ltr" name="amount" type="number" step="0.01" min="0.01" required />
                </div>
                <div>
                  <label className="label">طريقة الدفع</label>
                  <select name="method" className="input">
                    <option value="تحويل بنكي">تحويل بنكي</option>
                    <option value="مدى">مدى</option>
                    <option value="بطاقة ائتمانية">بطاقة ائتمانية</option>
                    <option value="نقدي">نقدي</option>
                  </select>
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="label">رقم المرجع / الحوالة</label>
                  <input className="input ltr" name="reference" placeholder="REF-..." />
                </div>
                <div>
                  <label className="label">تاريخ الدفع</label>
                  <input className="input ltr" name="paidAt" type="date" defaultValue={new Date().toISOString().slice(0, 10)} />
                </div>
              </div>
              <div>
                <label className="label">ملاحظات</label>
                <textarea className="input min-h-20" name="notes" />
              </div>
            </>
          ) : (
            <>
              <div>
                <label className="label">وصف المصروف</label>
                <input className="input" name="description" required placeholder="مثال: اشتراك إعلانات أو استضافة" />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="label">المورد</label>
                  <input className="input" name="vendor" placeholder="اسم المورد" />
                </div>
                <div>
                  <label className="label">التصنيف</label>
                  <select name="category" className="input">
                    <option value="operations">تشغيل</option>
                    <option value="marketing">تسويق</option>
                    <option value="software">برامج واشتراكات</option>
                    <option value="salaries">رواتب ومكافآت</option>
                    <option value="rent">إيجار ومرافق</option>
                    <option value="other">أخرى</option>
                  </select>
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="label">المبلغ</label>
                  <input className="input ltr" name="amount" type="number" step="0.01" min="0.01" required />
                </div>
                <div>
                  <label className="label">الضريبة</label>
                  <input className="input ltr" name="taxAmount" type="number" step="0.01" min="0" defaultValue="0" />
                </div>
                <div>
                  <label className="label">التاريخ</label>
                  <input className="input ltr" name="incurredAt" type="date" defaultValue={new Date().toISOString().slice(0, 10)} />
                </div>
              </div>
            </>
          )}
          <div className="flex justify-end gap-2 border-t border-line pt-4">
            <Button type="button" variant="ghost" onClick={() => setModalOpen(null)}>
              إلغاء
            </Button>
            <Button type="submit">حفظ العملية</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
