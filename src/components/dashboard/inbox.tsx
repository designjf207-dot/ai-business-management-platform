"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowRight, Bot, CheckCheck, Mail, MessageCircle, MessageSquarePlus, MoreHorizontal, Search, Send, Sparkles } from "lucide-react";
import { useWorkspace, type AnyRecord } from "./workspace-context";
import { Avatar, Badge, Button, EmptyState, Skeleton, StatusBadge } from "@/components/ui";
import { ChannelIcon, SectionHeader } from "./shared";
import { RecordActions } from "./record-actions";
import { relativeTime } from "@/lib/utils";
import type { Message } from "@/lib/types";

export function Inbox() {
  const { data, setData, openForm, notify } = useWorkspace();
  const [selectedId, setSelectedId] = useState(data.conversations[0]?.id || "");
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [mobileView, setMobileView] = useState<"list" | "thread">("list");
  const [thread, setThread] = useState<Message[]>(() => data.messages.filter((item) => item.conversationId === data.conversations[0]?.id));
  const [loading, setLoading] = useState(Boolean(data.conversations[0]));
  const [draft, setDraft] = useState("");
  const [draftEngine, setDraftEngine] = useState("");
  const [drafting, setDrafting] = useState(false);
  const [sending, setSending] = useState(false);
  const selected = data.conversations.find((item) => item.id === selectedId);
  const client = data.clients.find((item) => item.id === selected?.clientId);
  const conversations = useMemo(() => data.conversations.filter((item) => (filter === "all" || (filter === "unread" && item.unreadCount > 0) || item.status === filter) && `${item.subject} ${data.clients.find((client) => client.id === item.clientId)?.companyName || ""}`.toLowerCase().includes(query.toLowerCase())), [data.conversations, data.clients, filter, query]);

  useEffect(() => {
    if (!selectedId) return;
    let active = true;
    fetch(`/api/conversations/${selectedId}/messages`)
      .then((response) => response.json())
      .then((result) => { if (active && result.records) setThread(result.records); })
      .catch(() => { if (active) notify("تعذر تحديث الرسائل", "error"); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [selectedId, notify]);

  async function selectConversation(id: string) {
    setSelectedId(id);
    setThread(data.messages.filter((item) => item.conversationId === id));
    setLoading(true);
    setDraft("");
    setDraftEngine("");
    setMobileView("thread");
    const conversation = data.conversations.find((item) => item.id === id);
    if (conversation?.unreadCount) {
      setData((current) => ({ ...current, conversations: current.conversations.map((item) => item.id === id ? { ...item, unreadCount: 0 } : item) }));
      await fetch(`/api/resources/conversations/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ unreadCount: 0 }) });
    }
  }

  async function generateDraft() {
    if (!selected) return;
    setDrafting(true);
    try {
      const response = await fetch(`/api/conversations/${selected.id}/draft`, { method: "POST" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      setDraft(result.draft);
      setDraftEngine(result.engine);
      setData((current) => ({ ...current, company: { ...current.company, aiCredits: Math.max(0, current.company.aiCredits - 1) } }));
    } catch (error) { notify(error instanceof Error ? error.message : "تعذر تجهيز الرد", "error"); }
    finally { setDrafting(false); }
  }

  async function send() {
    if (!selected || !draft.trim()) return;
    setSending(true);
    const temporary: Message = { id: `temp-${Date.now()}`, conversationId: selected.id, direction: "outbound", senderName: data.user.name, body: draft.trim(), language: /[\u0600-\u06FF]/.test(draft) ? "ar" : "en", isAi: Boolean(draftEngine), deliveryStatus: "recorded", externalId: null, createdAt: new Date() };
    setThread((current) => [...current, temporary]);
    setData((current) => ({ ...current, messages: [...current.messages, temporary] }));
    const body = draft.trim();
    setDraft("");
    try {
      const response = await fetch(`/api/conversations/${selected.id}/messages`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ body, isAi: Boolean(draftEngine) }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      setThread((current) => current.map((item) => item.id === temporary.id ? result.record : item));
      setData((current) => ({ ...current, messages: current.messages.map((item) => item.id === temporary.id ? result.record : item), conversations: current.conversations.map((item) => item.id === selected.id ? { ...item, status: "pending", lastMessageAt: result.record.createdAt } : item) }));
      setDraftEngine("");
      notify(
        result.delivery === "delivered"
          ? "تم إرسال الرد عبر القناة وحفظه"
          : result.delivery === "failed"
            ? `حُفظ الرد، لكن فشل الإرسال: ${result.deliveryError || "تحقق من إعدادات واتساب"}`
            : "تم حفظ الرد داخلياً في المحادثة",
        result.delivery === "failed" ? "error" : "success",
      );
    } catch (error) {
      setThread((current) => current.filter((item) => item.id !== temporary.id));
      setData((current) => ({ ...current, messages: current.messages.filter((item) => item.id !== temporary.id) }));
      setDraft(body);
      notify(error instanceof Error ? error.message : "تعذر حفظ الرد", "error");
    } finally { setSending(false); }
  }

  return <div>
    <SectionHeader title="صندوق الوارد" description="رسائل العملاء من القنوات المختلفة، مع مسودات رد مبنية على سياق الحساب—أنت تراجع قبل الحفظ والإرسال." action={<Button onClick={() => openForm("conversations")}><MessageSquarePlus size={16} />محادثة جديدة</Button>} />
    <div className="panel grid min-h-[690px] overflow-hidden lg:grid-cols-[350px_1fr]">
      <aside className={`border-l border-line ${mobileView === "thread" ? "hidden lg:block" : "block"}`}>
        <div className="border-b border-line p-3"><div className="relative"><Search size={15} className="absolute right-3 top-1/2 -translate-y-1/2 text-[#99a39b]" /><input className="input pr-9" placeholder="بحث في المحادثات..." value={query} onChange={(event) => setQuery(event.target.value)} /></div><div className="no-scrollbar mt-3 flex gap-1 overflow-x-auto">{[["all", "الكل"], ["unread", "غير مقروءة"], ["open", "مفتوحة"], ["pending", "بالانتظار"], ["resolved", "مغلقة"]].map(([key, label]) => <button key={key} onClick={() => setFilter(key)} className={`whitespace-nowrap rounded-full px-3 py-1.5 text-[10px] font-semibold transition ${filter === key ? "bg-forest text-white" : "bg-[#f0f3ee] text-[#748178]"}`}>{label}</button>)}</div></div>
        <div className="thin-scrollbar max-h-[590px] overflow-y-auto">{conversations.length ? conversations.map((conversation) => { const conversationClient = data.clients.find((item) => item.id === conversation.clientId); const last = data.messages.filter((item) => item.conversationId === conversation.id).at(-1); return <button key={conversation.id} onClick={() => selectConversation(conversation.id)} className={`flex w-full gap-3 border-b border-line px-4 py-4 text-right transition ${selectedId === conversation.id ? "bg-[#edf4e9]" : "hover:bg-[#fafbf9]"}`}><div className="relative"><Avatar name={conversationClient?.companyName || "عميل"} /><span className="absolute -bottom-1 -left-1 flex size-5 items-center justify-center rounded-full border-2 border-white bg-[#f0f4ee] text-[#557361]"><ChannelIcon channel={conversation.channel} size={10} /></span></div><div className="min-w-0 flex-1"><div className="flex items-center justify-between gap-2"><p className="truncate text-xs font-bold">{conversationClient?.companyName || "عميل"}</p><span className="shrink-0 text-[9px] text-[#98a199]">{relativeTime(conversation.lastMessageAt)}</span></div><p className="mt-1 truncate text-[11px] font-semibold text-[#5f6c63]">{conversation.subject}</p><p className="mt-1 truncate text-[10px] text-[#939c95]">{last?.body || "ابدأ المحادثة برسالة..."}</p><div className="mt-2 flex items-center gap-2">{conversation.unreadCount > 0 && <span className="flex size-4 items-center justify-center rounded-full bg-emerald text-[9px] text-white">{conversation.unreadCount}</span>}{conversation.priority !== "normal" && <StatusBadge status={conversation.priority} />}</div></div></button>; }) : <EmptyState icon={<MessageCircle />} title="لا محادثات هنا" description={data.conversations.length ? "غيّر التصفية أو البحث لعرض محادثات أخرى." : "أنشئ محادثة واربطها بعميل لتبدأ توثيق التواصل."} action={<Button size="sm" onClick={() => openForm("conversations")}>محادثة جديدة</Button>} />}</div>
      </aside>
      <section className={`flex min-w-0 flex-col ${mobileView === "list" ? "hidden lg:flex" : "flex"}`}>
        {selected ? <><header className="flex items-center gap-3 border-b border-line px-4 py-3"><button onClick={() => setMobileView("list")} className="rounded-lg p-2 hover:bg-[#edf1ec] lg:hidden" aria-label="العودة للمحادثات"><ArrowRight size={18} /></button><Avatar name={client?.companyName || "عميل"} /><div className="min-w-0 flex-1"><p className="truncate text-sm font-bold">{client?.companyName || "عميل"}</p><p className="mt-0.5 truncate text-[10px] text-[#859087]">{selected.subject} · {selected.assignee}</p></div><StatusBadge status={selected.status} /><RecordActions resource="conversations" record={selected as unknown as AnyRecord} compact /></header>
          <div className="thin-scrollbar flex-1 space-y-5 overflow-y-auto bg-[#f8faf7] p-4 sm:p-6">{loading && !thread.length ? <div className="space-y-4"><Skeleton className="h-16 w-2/3" /><Skeleton className="mr-auto h-20 w-2/3" /><Skeleton className="h-16 w-1/2" /></div> : thread.length ? thread.map((message) => <div key={message.id} className={`flex ${message.direction === "outbound" ? "justify-start flex-row-reverse" : "justify-start"}`}><div className={`max-w-[85%] sm:max-w-[72%] ${message.direction === "outbound" ? "text-left" : ""}`}><div className={`rounded-2xl px-4 py-3 text-[13px] leading-7 shadow-sm ${message.direction === "outbound" ? "rounded-tl-sm bg-forest text-white" : "rounded-tr-sm border border-line bg-white text-ink"}`} dir="auto">{message.body}</div><div className={`mt-1.5 flex items-center gap-1.5 text-[9px] text-[#939d95] ${message.direction === "outbound" ? "justify-end" : ""}`}>{message.isAi && <Sparkles size={10} className="text-emerald" />}<span>{message.senderName}</span><span>·</span><span>{relativeTime(message.createdAt)}</span>{message.direction === "outbound" && <><CheckCheck size={12} /><span className={message.deliveryStatus === "failed" ? "text-[#b65340]" : ""}>{message.deliveryStatus === "delivered" ? "تم التسليم" : message.deliveryStatus === "failed" ? "فشل التسليم" : "محفوظ داخلياً"}</span></>}</div></div></div>) : <EmptyState icon={<Mail />} title="لا رسائل بعد" description="اكتب أول رسالة أو اطلب من المساعد تجهيز مسودة بناءً على ملف العميل." />}</div>
          <footer className="border-t border-line bg-white p-3 sm:p-4"><div className="mb-2 flex items-center justify-between gap-2">{data.company.autoReplies && <button onClick={generateDraft} disabled={drafting} className="flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] font-semibold text-emerald transition hover:bg-[#edf4e9] disabled:opacity-50"><Sparkles size={14} className={drafting ? "animate-spin" : ""} />{drafting ? "يقرأ سياق المحادثة..." : "اقتراح رد ذكي"}</button>}{draftEngine && <Badge tone="green"><Bot size={11} />{draftEngine === "gemini" ? "مسودة Gemini" : draftEngine === "openrouter" ? "مسودة OpenRouter" : draftEngine === "openai" ? "مسودة OpenAI" : "مسودة محلية"} · راجع قبل الإرسال</Badge>}</div><textarea className="input min-h-20 resize-none" dir="auto" placeholder="اكتب رداً واضحاً للعميل..." value={draft} onChange={(event) => { setDraft(event.target.value); setDraftEngine(""); }} onKeyDown={(event) => { if ((event.metaKey || event.ctrlKey) && event.key === "Enter") send(); }} /><div className="mt-2 flex items-center justify-between"><span className="hidden text-[10px] text-[#98a199] sm:block">Ctrl + Enter للإرسال</span><Button size="sm" loading={sending} disabled={!draft.trim()} onClick={send}><Send size={14} />{data.integrations.outbox ? "إرسال الرد" : "حفظ الرد"}</Button></div></footer>
        </> : <EmptyState icon={<MessageCircle />} title="اختر محادثة" description="اختر محادثة من القائمة لعرض الرسائل والرد عليها." />}
      </section>
    </div>
    <p className="mt-3 flex items-center gap-2 text-[11px] leading-5 text-[#859087]"><MoreHorizontal size={14} />{data.integrations.outbox ? "القناة الخارجية مفعّلة: الردود في محادثات واتساب تُرسل مباشرة إلى رقم العميل (بالصيغة الدولية مع رمز الدولة) وتظهر حالة التسليم أسفل كل رسالة." : "الردود تُحفظ في سجل التطبيق. لا يُرسل النظام إلى واتساب أو البريد الخارجي إلا بعد ربط مزود قناة فعلي."}</p>
  </div>;
}
