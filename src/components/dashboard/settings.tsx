"use client";

import { useState, type FormEvent } from "react";
import { Bot, Building2, Check, ChevronDown, Database, Download, KeyRound, Link2, Save, ShieldCheck, Sparkles, UsersRound, Webhook } from "lucide-react";
import { useWorkspace } from "./workspace-context";
import { Avatar, Badge, Button, Toggle } from "@/components/ui";
import { ProgressBar, SectionHeader } from "./shared";
import { downloadJson } from "@/lib/export";
import { formatMoney } from "@/lib/utils";

export function Settings() {
  const { data, setData, notify } = useWorkspace();
  const [autoReminders, setAutoReminders] = useState(data.company.autoReminders);
  const [autoReplies, setAutoReplies] = useState(data.company.autoReplies);
  const [saving, setSaving] = useState(false);
  const [integrationOpen, setIntegrationOpen] = useState(false);
  const staff = Array.from(new Set([...data.appointments.map((item) => item.staffName), ...data.orders.map((item) => item.assignedTo)])).filter((name) => name && name !== "غير معيّن");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    const values = Object.fromEntries(new FormData(event.currentTarget));
    const payload = { ...values, autoReminders, autoReplies };
    const previous = data.company;
    setData((current) => ({ ...current, company: { ...current.company, ...payload } }));
    try {
      const response = await fetch("/api/company", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      setData((current) => ({ ...current, company: result.record }));
      notify("تم حفظ إعدادات الشركة والأتمتة");
    } catch (error) { setData((current) => ({ ...current, company: previous })); notify(error instanceof Error ? error.message : "تعذر الحفظ", "error"); }
    finally { setSaving(false); }
  }

  function exportWorkspace() {
    downloadJson(`mudir-${data.company.name}-backup.json`, { exportedAt: new Date(), ...data });
    notify("تم تنزيل نسخة كاملة من بيانات مساحة العمل");
  }

  return <div>
    <SectionHeader title="الإعدادات والباقة" description="ملف الشركة وقواعد الأتمتة والاستخدام والبيانات—كلها محفوظة في مساحة شركتك." />
    <form onSubmit={submit} className="grid items-start gap-5 xl:grid-cols-[1.45fr_1fr]">
      <div className="space-y-5">
        <section className="panel p-5 sm:p-6"><div className="mb-5 flex items-center gap-3"><span className="flex size-10 items-center justify-center rounded-xl bg-[#edf3eb] text-emerald"><Building2 size={19} /></span><div><h3 className="text-sm font-bold">ملف الشركة</h3><p className="mt-1 text-xs text-[#859087]">تظهر هذه البيانات في المستندات والتقارير.</p></div></div><div className="grid gap-4 sm:grid-cols-2"><div><label className="label">الاسم المختصر</label><input className="input" name="name" defaultValue={data.company.name} required /></div><div><label className="label">الاسم القانوني</label><input className="input" name="legalName" defaultValue={data.company.legalName} required /></div><div><label className="label">النشاط</label><select className="input" name="industry" defaultValue={data.company.industry}><option value="agency">وكالة إبداعية</option><option value="services">خدمات مهنية</option><option value="retail">متجر وتجارة</option><option value="restaurant">مطعم وأغذية</option><option value="realestate">عقارات</option><option value="other">نشاط آخر</option></select></div><div><label className="label">العملة</label><select className="input" name="currency" defaultValue={data.company.currency}><option value="SAR">ريال سعودي SAR</option><option value="AED">درهم إماراتي AED</option><option value="USD">دولار USD</option><option value="EGP">جنيه مصري EGP</option></select></div><div><label className="label">لغة المساعدة الافتراضية</label><select className="input" name="language" defaultValue={data.company.language}><option value="ar">العربية</option><option value="en">English</option></select></div><div><label className="label">المنطقة الزمنية</label><select className="input" name="timezone" defaultValue={data.company.timezone}><option value="Asia/Riyadh">الرياض (GMT+3)</option><option value="Asia/Dubai">دبي (GMT+4)</option><option value="Africa/Cairo">القاهرة (GMT+2)</option><option value="UTC">UTC</option></select></div></div></section>
        <section className="panel p-5 sm:p-6"><div className="mb-2 flex items-center gap-3"><span className="flex size-10 items-center justify-center rounded-xl bg-[#edf3eb] text-emerald"><Bot size={19} /></span><div><h3 className="text-sm font-bold">سلوك المساعد والأتمتة</h3><p className="mt-1 text-xs text-[#859087]">قواعد واضحة يمكنك إيقافها في أي وقت.</p></div></div><div className="divide-y divide-line"><Toggle checked={autoReminders} onChange={setAutoReminders} label="تجهيز تذكيرات الاستحقاق تلقائياً" description="عند فتح مساحة العمل، يفحص المحرك المتأخر وما يستحق خلال يومين وينشئ مهمة داخلية غير مكررة." /><Toggle checked={autoReplies} onChange={setAutoReplies} label="إتاحة مسودات الرد الذكية" description="يقترح المساعد رداً من سياق المحادثة، ولا يحفظه أو يرسله قبل مراجعتك." /></div><div className="mt-3 rounded-xl border border-[#e4e8d6] bg-[#f7f9f0] p-3 text-[11px] leading-5 text-[#748064]"><b>حدود واضحة:</b> لا يجري المساعد عمليات دفع أو حذف. الإرسال إلى البريد أو واتساب لا يحدث دون تكامل خارجي مفعّل.</div></section>
        <section className="panel p-5 sm:p-6"><div className="flex items-center justify-between"><div className="flex items-center gap-3"><span className="flex size-10 items-center justify-center rounded-xl bg-[#edf3eb] text-emerald"><Link2 size={19} /></span><div><h3 className="text-sm font-bold">القنوات والتكاملات</h3><p className="mt-1 text-xs text-[#859087]">حالة الربط الفعلية، لا مؤشرات اتصال شكلية.</p></div></div><Badge tone={data.integrations.inbox || data.integrations.outbox ? "green" : "gray"}>{data.integrations.inbox || data.integrations.outbox ? "تكاملات مفعّلة" : "لم تُربط قنوات"}</Badge></div><button type="button" onClick={() => setIntegrationOpen((value) => !value)} className="mt-4 flex w-full items-center justify-between rounded-xl border border-line px-4 py-3 text-right text-xs font-semibold hover:bg-[#fafbf9]"><span className="flex items-center gap-2"><Webhook size={15} />كيف يعمل الإرسال الخارجي؟</span><ChevronDown size={15} className={`transition ${integrationOpen ? "rotate-180" : ""}`} /></button>{integrationOpen && <div className="mt-3 rounded-xl bg-[#f5f7f3] p-4 text-xs leading-6 text-[#69766d]"><p>البيانات الحالية محلية داخل التطبيق. لتفعيل تسليم التذكيرات خارجياً، اضبط <code className="rounded bg-white px-1 ltr">REMINDER_WEBHOOK_URL</code> على خادم التكامل الخاص بشركتك، واربط ذلك الخادم بمزود البريد أو الرسائل.</p><p className="mt-2">لاستقبال رسائل العملاء، اضبط <code className="rounded bg-white px-1 ltr">INBOX_WEBHOOK_TOKEN</code> ووجّه مزود القناة إلى <code className="rounded bg-white px-1 ltr">POST /api/webhooks/inbox</code> مع Bearer token ومعرف الشركة. ولتسليم الردود الصادرة اضبط <code className="rounded bg-white px-1 ltr">MESSAGE_WEBHOOK_URL</code>؛ تُحفظ حالة التسليم على كل رسالة.</p><p className="mt-2">ولتمكين الردود الحرة بمزود لغوي، اضبط <code className="rounded bg-white px-1 ltr">OPENAI_API_KEY</code> على الخادم فقط. من دونه يستمر المحرك المحلي في التلخيص والأوامر والمسودات.</p><div className="mt-3 flex flex-wrap gap-2"><Badge tone={data.integrations.inbox ? "green" : "gray"}>الاستقبال: {data.integrations.inbox ? "مفعّل" : "غير مربوط"}</Badge><Badge tone={data.integrations.outbox ? "green" : "gray"}>الإرسال: {data.integrations.outbox ? "مفعّل" : "غير مربوط"}</Badge><Badge tone={data.integrations.reminders ? "green" : "gray"}>التذكيرات: {data.integrations.reminders ? "webhook" : "داخلية"}</Badge></div></div>}</section>
        <div className="flex justify-end"><Button type="submit" loading={saving}><Save size={16} />حفظ الإعدادات</Button></div>
      </div>
      <div className="space-y-5">
        <section className="overflow-hidden rounded-[20px] bg-forest p-5 text-white"><div className="flex items-center justify-between"><Badge tone="green" className="bg-lime text-forest">باقة {data.company.plan === "growth" ? "النمو" : "الانطلاق"}</Badge><Sparkles size={18} className="text-lime" /></div><h3 className="mt-5 text-xl font-bold">مساعدك يتوسع مع شركتك</h3><p className="mt-2 text-xs leading-6 text-white/55">تُحسب العمليات عند تحليل أمر أو تجهيز رد، ويمكن ترقية الحدود مع نمو الفريق.</p><div className="mt-6"><div className="mb-2 flex justify-between text-xs"><span className="text-white/60">عمليات الذكاء المتبقية</span><span className="font-bold ltr">{data.company.aiCredits} / {data.company.aiMonthlyLimit}</span></div><div className="h-2 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-lime" style={{ width: `${Math.min(100, data.company.aiCredits / data.company.aiMonthlyLimit * 100)}%` }} /></div></div><div className="mt-5 grid grid-cols-2 gap-3 border-t border-white/10 pt-4 text-xs"><div><p className="text-white/45">العملاء</p><p className="mt-1 font-bold">{data.clients.length}</p></div><div><p className="text-white/45">العمليات النشطة</p><p className="mt-1 font-bold">{data.orders.filter((item) => !["completed", "cancelled"].includes(item.status)).length}</p></div></div><a href="mailto:sales@mudir.ai?subject=ترقية باقة مُدير" className="mt-5 flex items-center justify-center gap-2 rounded-xl bg-lime py-3 text-xs font-bold text-forest transition hover:bg-[#ccef66]">طلب ترقية الباقة</a></section>
        <section className="panel p-5"><div className="mb-4 flex items-center gap-2"><UsersRound size={17} className="text-emerald" /><h3 className="text-sm font-bold">الفريق الظاهر في العمل</h3></div><div className="space-y-3"><div className="flex items-center gap-3"><Avatar name={data.user.name} /><div className="flex-1"><p className="text-xs font-semibold">{data.user.name}</p><p className="mt-0.5 text-[10px] text-[#8a958d]">{data.user.title}</p></div><Badge tone="green">مالك</Badge></div>{staff.filter((name) => name !== data.user.name && name !== "المدير").slice(0, 6).map((name) => <div key={name} className="flex items-center gap-3"><Avatar name={name} /><div className="flex-1"><p className="text-xs font-semibold">{name}</p><p className="mt-0.5 text-[10px] text-[#8a958d]">{data.appointments.filter((item) => item.staffName === name).length} مواعيد · {data.orders.filter((item) => item.assignedTo === name).length} طلبات</p></div></div>)}</div></section>
        <section className="panel p-5"><div className="flex items-center gap-3"><Database size={18} className="text-emerald" /><div><h3 className="text-sm font-bold">بياناتك ملكك</h3><p className="mt-1 text-xs leading-5 text-[#859087]">نزّل كل السجلات بصيغة JSON قابلة للنقل والأرشفة.</p></div></div><Button type="button" variant="secondary" className="mt-4 w-full" onClick={exportWorkspace}><Download size={15} />تنزيل نسخة كاملة</Button><div className="mt-4 flex items-center gap-2 border-t border-line pt-4 text-[10px] text-[#849087]"><ShieldCheck size={14} className="text-emerald" />جلسة آمنة · تشفير كلمة المرور · عزل بيانات الشركة</div></section>
      </div>
    </form>
  </div>;
}
