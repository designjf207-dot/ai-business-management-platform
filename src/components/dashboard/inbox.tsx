"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Bot,
  Camera,
  CheckCheck,
  Copy,
  ExternalLink,
  FileDown,
  FileText,
  Mail,
  MessageCircle,
  MessageSquarePlus,
  MoreHorizontal,
  Phone,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Sparkles,
  UserRound,
} from "lucide-react";
import { useWorkspace, type AnyRecord } from "./workspace-context";
import { Avatar, Badge, Button, EmptyState, Modal, Skeleton, StatusBadge } from "@/components/ui";
import { ChannelIcon, SectionHeader } from "./shared";
import { RecordActions } from "./record-actions";
import {
  formatMoney,
  gmailComposeUrl,
  instagramDmUrl,
  isInternationalPhone,
  mailtoUrl,
  relativeTime,
  whatsappWebUrl,
} from "@/lib/utils";
import type { Conversation, Message } from "@/lib/types";

type ThreadMessage = Message & { channel?: string };

const channelLabels: Record<string, string> = {
  whatsapp: "واتساب",
  messenger: "ماسنجر",
  instagram: "إنستغرام",
  email: "بريد",
  web: "موقع",
};

const QUICK_REPLIES = [
  { label: "ترحيب", text: "أهلاً بك! شكراً لتواصلك معنا، كيف نقدر نساعدك اليوم؟" },
  { label: "استلام الطلب", text: "تم استلام طلبك بنجاح وجارٍ مراجعته الآن، وسنوافيك بالتحديث فوراً." },
  { label: "متابعة سداد", text: "تذكير لطيف بشأن الفاتورة المستحقة، إذا تم التحويل يُرجى مشاركة الإيصال لتحديث الحساب." },
  { label: "تأكيد موعد", text: "تم تأكيد الموعد بنجاح، ونتطلع للتحدث معك في الوقت المحدد." },
];

type UnifiedItem = {
  key: string;
  clientId: string | null;
  primaryConversation: Conversation;
  allConversations: Conversation[];
  unreadCount: number;
  lastMessageAt: Date | string;
};

type WaTemplate = { name: string; language: string; status: string; category: string };
type ExtractedAction = {
  kind: "task" | "order" | "invoice";
  title: string;
  amount: number;
  dueDays: number;
  summary: string;
  priority: "low" | "normal" | "high" | "urgent";
  confidence: number;
  engine: string;
};

function computeDueIso(dueDays: number): string {
  return new Date(Date.now() + Math.max(0, dueDays) * 86_400_000).toISOString();
}

export function Inbox() {
  const { data, setData, openForm, save, notify } = useWorkspace();
  const searchParams = useSearchParams();
  const initialClientParam = searchParams.get("client");

  const [viewMode, setViewMode] = useState<"unified" | "threads">("unified");
  const [selectedKey, setSelectedKey] = useState<string>(() => {
    if (initialClientParam) return `client:${initialClientParam}`;
    const first = data.conversations[0];
    if (!first) return "";
    return first.clientId ? `client:${first.clientId}` : `conv:${first.id}`;
  });
  const [targetConvOverride, setTargetConvOverride] = useState<string>("");
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [mobileView, setMobileView] = useState<"list" | "thread">(
    initialClientParam ? "thread" : "list",
  );
  const [thread, setThread] = useState<ThreadMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [metaSyncing, setMetaSyncing] = useState(false);
  const [draft, setDraft] = useState("");
  const [draftEngine, setDraftEngine] = useState("");
  const [drafting, setDrafting] = useState(false);
  const [sending, setSending] = useState(false);
  const [retryingId, setRetryingId] = useState("");
  const [tplOpen, setTplOpen] = useState(false);
  const [templates, setTemplates] = useState<WaTemplate[]>([]);
  const [tplLoading, setTplLoading] = useState(false);
  const [extractingId, setExtractingId] = useState("");
  const [actionDraft, setActionDraft] = useState<{
    suggestion: ExtractedAction;
    clientId: string | null;
  } | null>(null);
  const [actionSaving, setActionSaving] = useState(false);

  const listItems = useMemo<UnifiedItem[]>(() => {
    const filteredConvs = data.conversations.filter((item) => {
      const cName = data.clients.find((c) => c.id === item.clientId)?.companyName || "";
      const cPhone = data.clients.find((c) => c.id === item.clientId)?.phone || "";
      const matchesQuery = `${item.subject} ${cName} ${cPhone}`
        .toLowerCase()
        .includes(query.toLowerCase());
      const matchesFilter =
        filter === "all" ||
        (filter === "unread" && item.unreadCount > 0) ||
        item.status === filter;
      return matchesQuery && matchesFilter;
    });

    if (viewMode === "threads") {
      return filteredConvs.map((conv) => ({
        key: `conv:${conv.id}`,
        clientId: conv.clientId,
        primaryConversation: conv,
        allConversations: [conv],
        unreadCount: conv.unreadCount,
        lastMessageAt: conv.lastMessageAt,
      }));
    }

    const grouped = new Map<string, UnifiedItem>();
    for (const conv of filteredConvs) {
      const key = conv.clientId ? `client:${conv.clientId}` : `conv:${conv.id}`;
      const existing = grouped.get(key);
      if (!existing) {
        grouped.set(key, {
          key,
          clientId: conv.clientId,
          primaryConversation: conv,
          allConversations: [conv],
          unreadCount: conv.unreadCount,
          lastMessageAt: conv.lastMessageAt,
        });
      } else {
        existing.allConversations.push(conv);
        existing.unreadCount += conv.unreadCount;
        if (new Date(conv.lastMessageAt) > new Date(existing.lastMessageAt)) {
          existing.lastMessageAt = conv.lastMessageAt;
          existing.primaryConversation = conv;
        }
      }
    }
    return [...grouped.values()].sort(
      (a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime(),
    );
  }, [data.conversations, data.clients, filter, query, viewMode]);

  const activeItem =
    listItems.find((i) => i.key === selectedKey) ||
    (selectedKey.startsWith("client:")
      ? (() => {
          const cid = selectedKey.slice("client:".length);
          const convs = data.conversations.filter((c) => c.clientId === cid);
          if (!convs.length) return undefined;
          const sorted = [...convs].sort(
            (a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime(),
          );
          return {
            key: selectedKey,
            clientId: cid,
            primaryConversation: sorted[0],
            allConversations: sorted,
            unreadCount: sorted.reduce((s, c) => s + c.unreadCount, 0),
            lastMessageAt: sorted[0].lastMessageAt,
          } satisfies UnifiedItem;
        })()
      : undefined) ||
    listItems[0];

  // ALWAYS prefer a WhatsApp conversation as default reply channel when unified!
  const pickDefaultReplyConv = (item?: UnifiedItem): Conversation | undefined => {
    if (!item) return undefined;
    if (viewMode === "threads") return item.primaryConversation;
    const waConvs = item.allConversations
      .filter((c) => c.channel === "whatsapp")
      .sort((a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime());
    if (waConvs.length) return waConvs[0];
    return item.primaryConversation;
  };

  const selected =
    (targetConvOverride
      ? activeItem?.allConversations.find((c) => c.id === targetConvOverride)
      : undefined) || pickDefaultReplyConv(activeItem);

  async function extractMessageAction(message: ThreadMessage) {
    if (!selected) return;
    setExtractingId(message.id);
    try {
      const res = await fetch(`/api/conversations/${selected.id}/extract-action`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messageBody: message.body }),
      });
      const json = await res.json();
      if (!res.ok || !json.suggestion) throw new Error(json.error || "تعذر التحليل");
      setActionDraft({
        suggestion: json.suggestion as ExtractedAction,
        clientId: (json.clientId as string | null) ?? selected.clientId ?? null,
      });
    } catch (err) {
      notify(err instanceof Error ? err.message : "تعذر تحليل الرسالة", "error");
    } finally {
      setExtractingId("");
    }
  }

  async function commitExtractedAction(kind: "task" | "order" | "invoice") {
    if (!actionDraft) return;
    setActionSaving(true);
    const { suggestion, clientId } = actionDraft;
    const dueIso = computeDueIso(suggestion.dueDays);
    try {
      if (kind === "task") {
        await save("tasks", {
          title: suggestion.title,
          description: suggestion.summary,
          priority: suggestion.priority,
          dueAt: dueIso,
          source: "inbox",
          ...(clientId ? { relatedType: "client", relatedId: clientId } : {}),
        });
      } else if (kind === "order") {
        await save("orders", {
          title: suggestion.title,
          amount: suggestion.amount,
          channel: selected?.channel || "whatsapp",
          status: "new",
          notes: suggestion.summary,
          ...(clientId ? { clientId } : {}),
          items: [
            {
              description: suggestion.title,
              quantity: 1,
              unitPrice: suggestion.amount,
            },
          ],
        });
      } else {
        const taxRate = Number(data.company.taxRate ?? 15);
        const subtotal = suggestion.amount;
        const tax = Math.round(subtotal * (taxRate / 100) * 100) / 100;
        await save("invoices", {
          kind: "invoice",
          status: "draft",
          ...(clientId ? { clientId } : {}),
          subtotal,
          tax,
          total: subtotal + tax,
          paidAmount: 0,
          dueDate: dueIso,
          notes: suggestion.summary,
          items: [
            {
              description: suggestion.title,
              quantity: 1,
              unitPrice: subtotal,
            },
          ],
        });
      }
      setActionDraft(null);
      notify(
        kind === "task"
          ? "تم تحويل الرسالة إلى مهمة"
          : kind === "order"
            ? "تم تحويل الرسالة إلى طلب جديد"
            : "تم إنشاء مسودة فاتورة من الرسالة",
      );
    } catch {
      // toast handled by save
    } finally {
      setActionSaving(false);
    }
  }

  const uniqueChannelConvs = useMemo(() => {
    if (!activeItem) return [] as Conversation[];
    const byChannel = new Map<string, Conversation>();
    const sorted = [...activeItem.allConversations].sort(
      (a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime(),
    );
    for (const c of sorted) {
      if (!byChannel.has(c.channel)) byChannel.set(c.channel, c);
    }
    return [...byChannel.values()];
  }, [activeItem]);
  const client = data.clients.find((c) => c.id === activeItem?.clientId);
  const clientOrders = client ? data.orders.filter((o) => o.clientId === client.id) : [];
  const clientOutstanding = client
    ? data.invoices
        .filter((i) => i.kind === "invoice" && i.clientId === client.id && !["paid", "draft", "cancelled"].includes(i.status))
        .reduce((s, i) => s + Math.max(0, Number(i.total) - Number(i.paidAmount)), 0)
    : 0;
  const phoneValid = !client?.phone || isInternationalPhone(client.phone);
  const waWebUrl = whatsappWebUrl(client?.phone, draft.trim() || undefined);
  const igDmUrl = instagramDmUrl(client?.instagramHandle);
  const clientMailtoUrl = mailtoUrl(client?.email, selected?.subject, draft.trim() || undefined);
  const clientGmailUrl = gmailComposeUrl(client?.email, selected?.subject, draft.trim() || undefined);
  const tokenExpired = data.integrations.whatsappTokenStatus === "expired";

  async function copyContact(text: string, label: string) {
    await navigator.clipboard.writeText(text).catch(() => undefined);
    notify(`تم نسخ ${label}`);
  }

  async function sendWithHandoff(target: "gmail" | "mailto" | "instagram" | "wa_web") {
    if (!selected) return;
    const text = draft.trim();
    const url =
      target === "gmail"
        ? gmailComposeUrl(client?.email, selected.subject, text || undefined)
        : target === "mailto"
          ? mailtoUrl(client?.email, selected.subject, text || undefined)
          : target === "instagram"
            ? instagramDmUrl(client?.instagramHandle)
            : whatsappWebUrl(client?.phone, text || undefined);
    if (!url) {
      if (target === "instagram") notify("أضف حساب إنستغرام للعميل أولاً", "error");
      else if (target === "wa_web") notify("أضف رقم هاتف العميل أولاً", "error");
      else notify("أضف البريد الإلكتروني للعميل أولاً", "error");
      if (client) openForm("clients", client as unknown as AnyRecord);
      return;
    }

    if (target === "instagram" && text) {
      await navigator.clipboard.writeText(text).catch(() => undefined);
    }

    // Open target app synchronously before await to avoid popup blockers
    window.open(url, target === "mailto" ? "_self" : "_blank", "noopener,noreferrer");

    if (!text) {
      if (target === "instagram") notify("تم فتح محادثة إنستغرام للعميل");
      return;
    }

    // Log the outbound message smoothly in the conversation history
    setSending(true);
    try {
      const response = await fetch(`/api/conversations/${selected.id}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: text, isAi: Boolean(draftEngine), handoff: true }),
      });
      const result = await response.json();
      if (response.ok && result.record) {
        setThread((curr) => [...curr, { ...result.record, channel: selected.channel }]);
        setDraft("");
        setDraftEngine("");
      }
      notify(
        target === "instagram"
          ? "تم نسخ الرسالة وفتح Instagram DM وحفظها في السجل — اضغط Ctrl+V للإرسال ✅"
          : target === "wa_web"
            ? "تم فتح WhatsApp Web بالرسالة جاهزة وحفظها في السجل ✅"
            : "تم فتح مسودة البريد بالرسالة جاهزة وحفظها في السجل ✅",
      );
    } finally {
      setSending(false);
    }
  }

  // Sync messages when selection changes
  useEffect(() => {
    if (!selected) return;
    let active = true;
    const isUnifiedClient = viewMode === "unified" && Boolean(activeItem?.clientId);
    const localIds = new Set((activeItem?.allConversations || [selected]).map((c) => c.id));
    const channelMap = new Map(data.conversations.map((c) => [c.id, c.channel]));
    const url = isUnifiedClient
      ? `/api/conversations/sync?clientId=${activeItem!.clientId}`
      : `/api/conversations/${selected.id}/messages`;

    Promise.resolve().then(() => {
      if (!active) return;
      setThread(
        data.messages
          .filter((m) => localIds.has(m.conversationId))
          .map((m) => ({ ...m, channel: channelMap.get(m.conversationId) })),
      );
      setLoading(true);
    });

    fetch(url, { cache: "no-store" })
      .then((res) => res.json())
      .then((json) => {
        if (!active) return;
        const recs = isUnifiedClient ? json.messages : json.records;
        if (Array.isArray(recs)) setThread(recs);
      })
      .catch(() => {
        if (active) notify("تعذر تحديث الرسائل", "error");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeItem?.key, viewMode]);

  // Live polling every 5 seconds while tab is visible
  useEffect(() => {
    let active = true;
    const poll = async () => {
      if (document.hidden || sending) return;
      const isUnifiedClient = viewMode === "unified" && Boolean(activeItem?.clientId);
      const qs = isUnifiedClient
        ? `clientId=${activeItem!.clientId}`
        : selected
          ? `conversationId=${selected.id}`
          : "";
      try {
        const res = await fetch(`/api/conversations/sync${qs ? `?${qs}` : ""}`, {
          cache: "no-store",
        });
        if (!res.ok) return;
        const json = await res.json();
        if (!active) return;
        if (Array.isArray(json.conversations)) {
          setData((curr) => ({
            ...curr,
            conversations: json.conversations,
            clients: Array.isArray(json.clients) ? json.clients : curr.clients,
          }));
        }
        if (Array.isArray(json.messages) && qs) {
          setThread((curr) => {
            const pending = curr.filter((m) => m.id.startsWith("temp-"));
            return pending.length ? [...json.messages, ...pending] : json.messages;
          });
        }
      } catch {
        // silent poll retry
      }
    };
    const interval = window.setInterval(poll, 5000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeItem?.key, activeItem?.clientId, selected?.id, viewMode, sending, setData]);

  async function manualSync() {
    setSyncing(true);
    try {
      const isUnifiedClient = viewMode === "unified" && Boolean(activeItem?.clientId);
      const qs = isUnifiedClient
        ? `clientId=${activeItem!.clientId}`
        : selected
          ? `conversationId=${selected.id}`
          : "";
      const res = await fetch(`/api/conversations/sync${qs ? `?${qs}` : ""}`, {
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setData((curr) => ({
        ...curr,
        conversations: json.conversations || curr.conversations,
        clients: json.clients || curr.clients,
      }));
      if (Array.isArray(json.messages) && qs) setThread(json.messages);
      notify("تم تحديث المحادثات");
    } catch {
      notify("تعذر المزامنة", "error");
    } finally {
      setSyncing(false);
    }
  }

  async function syncMetaConversations() {
    setMetaSyncing(true);
    try {
      const res = await fetch("/api/meta/sync", { method: "POST" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "تعذرت المزامنة من Meta");
      await manualSync();
      notify(
        json.messagesImported > 0 || json.clientsCreated > 0
          ? `تمت مزامنة Meta: ${json.messagesImported} رسائل جديدة و${json.clientsCreated} عملاء`
          : json.warnings?.length
            ? `تم الفحص (${json.warnings.join(" · ")})`
            : `تم فحص ${json.threadsFound || 0} محادثة — كل الرسائل محدثة`,
        json.warnings?.length && !json.messagesImported ? "error" : "success",
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : "تعذرت المزامنة من Meta", "error");
    } finally {
      setMetaSyncing(false);
    }
  }

  async function selectItem(item: UnifiedItem) {
    setSelectedKey(item.key);
    setTargetConvOverride("");
    setDraft("");
    setDraftEngine("");
    setMobileView("thread");
    const unreadConvs = item.allConversations.filter((c) => c.unreadCount > 0);
    if (unreadConvs.length) {
      const ids = new Set(unreadConvs.map((c) => c.id));
      setData((curr) => ({
        ...curr,
        conversations: curr.conversations.map((c) =>
          ids.has(c.id) ? { ...c, unreadCount: 0 } : c,
        ),
      }));
      await Promise.all(
        unreadConvs.map((c) =>
          fetch(`/api/resources/conversations/${c.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ unreadCount: 0 }),
          }),
        ),
      );
    }
  }

  async function generateDraft() {
    if (!selected) return;
    setDrafting(true);
    try {
      const response = await fetch(`/api/conversations/${selected.id}/draft`, {
        method: "POST",
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      setDraft(result.draft);
      setDraftEngine(result.engine);
      setData((current) => ({
        ...current,
        company: {
          ...current.company,
          aiCredits: Math.max(0, current.company.aiCredits - 1),
        },
      }));
    } catch (error) {
      notify(error instanceof Error ? error.message : "تعذر تجهيز الرد", "error");
    } finally {
      setDrafting(false);
    }
  }

  async function send() {
    if (!selected || !draft.trim()) return;
    setSending(true);
    const body = draft.trim();
    const temporary: ThreadMessage = {
      id: `temp-${Date.now()}`,
      conversationId: selected.id,
      direction: "outbound",
      senderName: data.user.name,
      body,
      language: /[\u0600-\u06FF]/.test(body) ? "ar" : "en",
      isAi: Boolean(draftEngine),
      deliveryStatus: "recorded",
      externalId: null,
      errorMessage: null,
      mediaId: null,
      mediaUrl: null,
      mediaType: null,
      mediaMime: null,
      mediaFilename: null,
      channel: selected.channel,
      createdAt: new Date(),
    };
    setThread((current) => [...current, temporary]);
    setDraft("");
    try {
      const response = await fetch(`/api/conversations/${selected.id}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body, isAi: Boolean(draftEngine) }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      setThread((current) =>
        current.map((item) =>
          item.id === temporary.id ? { ...result.record, channel: selected.channel } : item,
        ),
      );
      setData((current) => ({
        ...current,
        messages: [...current.messages, result.record],
        conversations: current.conversations.map((item) =>
          item.id === selected.id
            ? { ...item, status: "pending", lastMessageAt: result.record.createdAt }
            : item,
        ),
      }));
      setDraftEngine("");
      notify(
        result.delivery === "delivered"
          ? `تم إرسال الرد عبر ${channelLabels[selected.channel] || selected.channel} وحفظه ✅`
          : result.delivery === "failed"
            ? `فشل الإرسال: ${result.deliveryError || "تحقق من إعدادات القناة"}`
            : result.deliveryError
              ? `حُفظ داخلياً: ${result.deliveryError}`
              : "تم حفظ الرد داخلياً في المحادثة",
        result.delivery === "failed" ? "error" : "success",
      );
    } catch (error) {
      setThread((current) => current.filter((item) => item.id !== temporary.id));
      setDraft(body);
      notify(error instanceof Error ? error.message : "تعذر حفظ الرد", "error");
    } finally {
      setSending(false);
    }
  }

  async function retryMessage(msg: Message) {
    setRetryingId(msg.id);
    try {
      const response = await fetch(`/api/conversations/${msg.conversationId}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ retryMessageId: msg.id }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      setThread((curr) => curr.map((m) => (m.id === msg.id ? result.record : m)));
      notify(
        result.delivery === "delivered"
          ? "تمت إعادة الإرسال بنجاح ✅"
          : `ما زال الإرسال متعذراً: ${result.deliveryError || "تحقق من رقم العميل والرمز"}`,
        result.delivery === "delivered" ? "success" : "error",
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : "فشلت إعادة المحاولة", "error");
    } finally {
      setRetryingId("");
    }
  }

  async function openTemplates() {
    setTplOpen((v) => !v);
    if (templates.length) return;
    setTplLoading(true);
    try {
      const res = await fetch("/api/whatsapp/templates", { cache: "no-store" });
      const json = await res.json();
      if (Array.isArray(json.templates)) setTemplates(json.templates);
    } finally {
      setTplLoading(false);
    }
  }

  async function sendTemplate(tpl: WaTemplate) {
    if (!selected) return;
    setTplOpen(false);
    setSending(true);
    try {
      const res = await fetch(`/api/conversations/${selected.id}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ template: { name: tpl.name, language: tpl.language } }),
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error);
      setThread((curr) => [...curr, { ...result.record, channel: selected.channel }]);
      notify(
        result.delivery === "delivered"
          ? `تم إرسال القالب «${tpl.name}» بنجاح`
          : `فشل إرسال القالب: ${result.deliveryError || "تحقق من Meta"}`,
        result.delivery === "delivered" ? "success" : "error",
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : "تعذر إرسال القالب", "error");
    } finally {
      setSending(false);
    }
  }

  const engineLabel = (engine: string) =>
    engine === "gemini"
      ? "مسودة Gemini"
      : engine === "openrouter"
        ? "مسودة OpenRouter"
        : engine === "openai"
          ? "مسودة OpenAI"
          : "مسودة محلية";

  return (
    <div>
      <SectionHeader
        title="صندوق الوارد"
        description="تحديث لحظي كل 5 ثوانٍ مع تجميع محادثات كل عميل في مسار واحد، ومعاينة الوسائط، وإعادة إرسال الرسائل المتعثرة بضغطة زر."
        action={
          <>
            <div className="flex rounded-xl border border-line bg-white p-1 text-[11px] font-semibold">
              <button
                onClick={() => setViewMode("unified")}
                className={`rounded-lg px-3 py-1.5 transition ${
                  viewMode === "unified" ? "bg-forest text-white" : "text-[#718076]"
                }`}
              >
                حسب العميل
              </button>
              <button
                onClick={() => setViewMode("threads")}
                className={`rounded-lg px-3 py-1.5 transition ${
                  viewMode === "threads" ? "bg-forest text-white" : "text-[#718076]"
                }`}
              >
                كل المحادثات
              </button>
            </div>
            <Button variant="secondary" size="sm" loading={metaSyncing} onClick={syncMetaConversations}>
              <RefreshCw size={14} className={metaSyncing ? "animate-spin" : ""} />
              مزامنة Meta
            </Button>
            <Button variant="secondary" size="sm" loading={syncing} onClick={manualSync}>
              <RefreshCw size={14} />
              تحديث
            </Button>
            <Button size="sm" onClick={() => openForm("conversations")}>
              <MessageSquarePlus size={15} />
              محادثة جديدة
            </Button>
          </>
        }
      />

      <div className="panel grid min-h-[650px] overflow-hidden lg:grid-cols-[310px_1fr] xl:grid-cols-[310px_1fr_250px]">
        {/* Sidebar List */}
        <aside className={`border-l border-line ${mobileView === "thread" ? "hidden lg:block" : "block"}`}>
          <div className="border-b border-line p-3">
            <div className="relative">
              <Search size={15} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted" />
              <input
                className="input pr-9"
                placeholder="بحث بالعميل أو الرقم أو الموضوع..."
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </div>
            <div className="no-scrollbar mt-2.5 flex gap-1 overflow-x-auto">
              {[
                ["all", "الكل"],
                ["unread", "غير مقروءة"],
                ["open", "مفتوحة"],
                ["pending", "بالانتظار"],
                ["resolved", "مغلقة"],
              ].map(([key, label]) => (
                <button
                  key={key}
                  onClick={() => setFilter(key)}
                  className={`whitespace-nowrap rounded-full px-2.5 py-1 text-[10px] font-semibold transition ${
                    filter === key ? "bg-forest text-white" : "bg-[var(--surface-subtle)] text-[#748178]"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="thin-scrollbar max-h-[560px] overflow-y-auto">
            {listItems.length ? (
              listItems.map((item) => {
                const c = data.clients.find((cl) => cl.id === item.clientId);
                const convIds = new Set(item.allConversations.map((cv) => cv.id));
                const lastMsg = data.messages.filter((m) => convIds.has(m.conversationId)).at(-1);
                const isSelected = activeItem?.key === item.key;
                return (
                  <button
                    key={item.key}
                    onClick={() => selectItem(item)}
                    className={`flex w-full gap-3 border-b border-line px-3.5 py-3.5 text-right transition ${
                      isSelected ? "bg-[#edf4e9]" : "hover:bg-[var(--surface-subtle)]"
                    }`}
                  >
                    <div className="relative">
                      <Avatar name={c?.companyName || "عميل"} />
                      <span className="absolute -bottom-1 -left-1 flex size-5 items-center justify-center rounded-full border-2 border-white bg-[var(--surface-subtle)] text-[#557361]">
                        <ChannelIcon channel={item.primaryConversation.channel} size={10} />
                      </span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-xs font-bold">{c?.companyName || "عميل"}</p>
                        <span className="shrink-0 text-[9px] text-[#98a199]">
                          {relativeTime(item.lastMessageAt)}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-[10px] font-medium text-[#5f6c63]">
                        {item.allConversations.length > 1
                          ? `${item.allConversations.length} محادثات موحّدة · ${item.primaryConversation.subject}`
                          : item.primaryConversation.subject}
                      </p>
                      <p className="mt-1 truncate text-[10px] text-muted">
                        {lastMsg?.body || "ابدأ المحادثة برسالة..."}
                      </p>
                      <div className="mt-1.5 flex items-center gap-2">
                        {item.unreadCount > 0 && (
                          <span className="flex size-4 items-center justify-center rounded-full bg-emerald text-[9px] font-bold text-white">
                            {item.unreadCount}
                          </span>
                        )}
                        {item.primaryConversation.priority !== "normal" && (
                          <StatusBadge status={item.primaryConversation.priority} />
                        )}
                      </div>
                    </div>
                  </button>
                );
              })
            ) : (
              <EmptyState
                icon={<MessageCircle />}
                title="لا محادثات هنا"
                description={
                  data.conversations.length
                    ? "غيّر التصفية أو البحث لعرض محادثات أخرى."
                    : "أنشئ محادثة واربطها بعميل لتبدأ توثيق التواصل."
                }
                action={
                  <Button size="sm" onClick={() => openForm("conversations")}>
                    محادثة جديدة
                  </Button>
                }
              />
            )}
          </div>
        </aside>

        {/* Active Conversation Thread */}
        <section className={`flex min-w-0 flex-col ${mobileView === "list" ? "hidden lg:flex" : "flex"}`}>
          {selected ? (
            <>
              <header className="flex items-center gap-3 border-b border-line px-4 py-3">
                <button
                  onClick={() => setMobileView("list")}
                  className="rounded-lg p-2 hover:bg-[var(--surface-subtle)] lg:hidden"
                  aria-label="العودة للمحادثات"
                >
                  <ArrowRight size={18} />
                </button>
                <Avatar name={client?.companyName || "عميل"} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold">{client?.companyName || "عميل"}</p>
                  <p className="mt-0.5 truncate text-[10px] text-muted">
                    {selected.subject} · {selected.assignee}
                  </p>
                </div>
                <StatusBadge status={selected.status} />
                <RecordActions resource="conversations" record={selected as unknown as AnyRecord} compact />
              </header>

              {client && !phoneValid && selected.channel === "whatsapp" && (
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#f1d3ca] bg-[#fff5f2] px-4 py-2 text-xs text-[#a54635]">
                  <span className="flex items-center gap-2">
                    <AlertTriangle size={14} />
                    رقم العميل (<span className="font-mono ltr">{client.phone}</span>) ليس بالصيغة الدولية لواتساب.
                  </span>
                  <button
                    onClick={() => openForm("clients", client as unknown as AnyRecord)}
                    className="font-bold underline hover:text-ink"
                  >
                    تعديل الرقم الآن
                  </button>
                </div>
              )}
              {selected.channel === "whatsapp" && tokenExpired && (
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#f1d3ca] bg-[#fff7f3] px-4 py-2 text-xs text-[#9b3d2d]">
                  <span className="flex items-center gap-2">
                    <AlertTriangle size={14} />
                    رمز واتساب منتهي الصلاحية — يمكنك الإرسال فوراً عبر <b>WhatsApp Web</b> أو تجديد الرمز.
                  </span>
                  <div className="flex items-center gap-3">
                    {waWebUrl && (
                      <button
                        type="button"
                        onClick={() => sendWithHandoff("wa_web")}
                        className="font-bold text-emerald underline"
                      >
                        فتح WhatsApp Web
                      </button>
                    )}
                    <Link href="/dashboard/settings" className="font-bold underline hover:text-ink">
                      تجديد الرمز
                    </Link>
                  </div>
                </div>
              )}

              <div className="thin-scrollbar max-h-[460px] flex-1 space-y-4 overflow-y-auto bg-[#f8faf7] p-4 sm:p-5">
                {loading && !thread.length ? (
                  <div className="space-y-4">
                    <Skeleton className="h-14 w-2/3" />
                    <Skeleton className="mr-auto h-16 w-2/3" />
                    <Skeleton className="h-14 w-1/2" />
                  </div>
                ) : thread.length ? (
                  thread.map((message) => (
                    <div
                      key={message.id}
                      className={`flex ${
                        message.direction === "outbound"
                          ? "flex-row-reverse justify-start"
                          : "justify-start"
                      }`}
                    >
                      <div
                        className={`max-w-[85%] sm:max-w-[74%] ${
                          message.direction === "outbound" ? "text-left" : ""
                        }`}
                      >
                        <div
                          className={`rounded-2xl px-4 py-2.5 text-[13px] leading-6 shadow-sm ${
                            message.direction === "outbound"
                              ? message.deliveryStatus === "failed"
                                ? "rounded-tl-sm border border-[#e6b7ad] bg-[#fff2ef] text-[#7c3224]"
                                : "rounded-tl-sm bg-forest text-white"
                              : "rounded-tr-sm border border-line bg-white text-ink"
                          }`}
                          dir="auto"
                        >
                          {message.mediaUrl && message.mediaType === "image" && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={message.mediaUrl}
                              alt={message.body}
                              className="mb-2 max-h-60 w-auto rounded-xl object-cover"
                            />
                          )}
                          {message.mediaUrl && message.mediaType === "video" && (
                            <video
                              controls
                              src={message.mediaUrl}
                              className="mb-2 max-h-60 rounded-xl"
                            />
                          )}
                          {message.mediaUrl && message.mediaType === "document" && (
                            <a
                              href={message.mediaUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="mb-2 inline-flex items-center gap-2 rounded-lg border border-line bg-[var(--surface-subtle)] px-3 py-1.5 text-xs font-semibold text-emerald hover:underline"
                            >
                              <FileDown size={14} />
                              {message.mediaFilename || "فتح المرفق"}
                            </a>
                          )}
                          {message.mediaId && message.mediaType === "image" && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={`/api/whatsapp/media/${message.mediaId}`}
                              alt={message.body}
                              className="mb-2 max-h-60 w-auto rounded-xl object-cover"
                            />
                          )}
                          {message.mediaId && message.mediaType === "sticker" && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={`/api/whatsapp/media/${message.mediaId}`}
                              alt="ملصق"
                              className="mb-1 h-28 w-28 object-contain"
                            />
                          )}
                          {message.mediaId && message.mediaType === "audio" && (
                            <audio
                              controls
                              src={`/api/whatsapp/media/${message.mediaId}`}
                              className="mb-2 w-56 max-w-full"
                            />
                          )}
                          {message.mediaId && message.mediaType === "video" && (
                            <video
                              controls
                              src={`/api/whatsapp/media/${message.mediaId}`}
                              className="mb-2 max-h-60 rounded-xl"
                            />
                          )}
                          {message.mediaId && message.mediaType === "document" && (
                            <a
                              href={`/api/whatsapp/media/${message.mediaId}`}
                              target="_blank"
                              rel="noreferrer"
                              className="mb-2 inline-flex items-center gap-2 rounded-lg border border-line bg-[var(--surface-subtle)] px-3 py-1.5 text-xs font-semibold text-emerald hover:underline"
                            >
                              <FileDown size={14} />
                              {message.mediaFilename || "تنزيل المستند"}
                            </a>
                          )}
                          <p className="whitespace-pre-wrap">{message.body}</p>
                        </div>

                        <div
                          className={`mt-1 flex flex-wrap items-center gap-1.5 text-[9px] text-muted ${
                            message.direction === "outbound" ? "justify-end" : ""
                          }`}
                        >
                          {uniqueChannelConvs.length > 1 && message.channel && (
                            <span className="inline-flex items-center gap-1 rounded bg-[var(--surface-subtle)] px-1.5 py-0.5 text-[#5b695f]">
                              <ChannelIcon channel={message.channel} size={9} />
                              {channelLabels[message.channel] || message.channel}
                            </span>
                          )}
                          {message.isAi && <Sparkles size={10} className="text-emerald" />}
                          <span>{message.senderName}</span>
                          <span>·</span>
                          <span>{relativeTime(message.createdAt)}</span>
                          {message.direction === "inbound" && message.body?.trim() && (
                            <button
                              type="button"
                              onClick={() => extractMessageAction(message)}
                              disabled={extractingId === message.id}
                              className="inline-flex items-center gap-1 rounded-md border border-emerald/25 bg-[var(--success-bg)] px-1.5 py-0.5 text-[9px] font-bold text-emerald transition hover:opacity-90 disabled:opacity-50"
                              title="تحويل الرسالة إلى مهمة أو طلب أو مسودة فاتورة"
                            >
                              <Sparkles size={9} />
                              {extractingId === message.id ? "جارٍ التحليل..." : "تحويل لإجراء"}
                            </button>
                          )}
                          {message.direction === "outbound" && (
                            <>
                              <CheckCheck size={12} />
                              <span
                                className={
                                  message.deliveryStatus === "failed"
                                    ? "font-bold text-[#b65340]"
                                    : message.deliveryStatus === "delivered"
                                      ? "text-emerald"
                                      : ""
                                }
                              >
                                {message.deliveryStatus === "delivered"
                                  ? "تم التسليم"
                                  : message.deliveryStatus === "failed"
                                    ? "فشل التسليم"
                                    : "محفوظ داخلياً"}
                              </span>
                            </>
                          )}
                        </div>

                        {message.deliveryStatus === "failed" && (
                          <div className="mt-1.5 flex flex-wrap items-center justify-end gap-2 rounded-xl border border-[#f2d0c8] bg-[#fff7f5] px-3 py-1.5 text-right text-[10px] text-[#a64534]">
                            <span className="flex items-center gap-1">
                              <AlertCircle size={12} className="shrink-0" />
                              {message.errorMessage || "تعذر الإرسال عبر واتساب"}
                            </span>
                            <button
                              onClick={() => retryMessage(message)}
                              disabled={retryingId === message.id}
                              className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#a64534] px-2 py-0.5 font-bold text-white hover:bg-[#8a3527] disabled:opacity-50"
                            >
                              <RotateCcw size={10} className={retryingId === message.id ? "animate-spin" : ""} />
                              إعادة الإرسال
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  ))
                ) : (
                  <EmptyState
                    icon={<Mail />}
                    title="لا رسائل بعد"
                    description="اكتب أول رسالة أو اطلب من المساعد تجهيز مسودة بناءً على ملف العميل."
                  />
                )}
              </div>

              <footer className="relative border-t border-line bg-white p-3 sm:p-4">
                {uniqueChannelConvs.length > 0 && (
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[10px]">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-muted">الإرسال عبر:</span>
                      {uniqueChannelConvs.map((conv) => {
                        const active = selected?.id === conv.id;
                        return (
                          <button
                            key={conv.id}
                            type="button"
                            onClick={() => setTargetConvOverride(conv.id)}
                            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 font-semibold transition ${
                              active
                                ? conv.channel === "whatsapp"
                                  ? "border-emerald bg-[#e8f5ed] text-emerald"
                                  : conv.channel === "messenger"
                                    ? "border-[#0866ff] bg-[#eef4ff] text-[#0866ff]"
                                    : conv.channel === "instagram"
                                      ? "border-[#b53d73] bg-[#fdf0f5] text-[#9c3262]"
                                      : conv.channel === "email"
                                        ? "border-[#3a689d] bg-[#edf3fb] text-[#2b5485]"
                                        : "border-forest bg-forest text-white"
                                : "border-line bg-[#f7f9f5] text-[#6d7a71] hover:border-[#b7c6ba]"
                            }`}
                          >
                            <ChannelIcon channel={conv.channel} size={11} />
                            {channelLabels[conv.channel] || conv.channel}
                          </button>
                        );
                      })}
                      {client &&
                        (["whatsapp", "email", "instagram"] as const)
                          .filter((ch) => !uniqueChannelConvs.some((c) => c.channel === ch))
                          .map((ch) => (
                            <button
                              key={`new-${ch}`}
                              type="button"
                              onClick={() =>
                                openForm("conversations", undefined, {
                                  clientId: client.id,
                                  channel: ch,
                                  subject: `تواصل ${channelLabels[ch]} مع ${client.companyName}`,
                                })
                              }
                              className="inline-flex items-center gap-1 rounded-full border border-dashed border-[#c7d1c6] px-2 py-1 text-[#7d8a81] hover:border-emerald hover:text-emerald"
                            >
                              + {channelLabels[ch]}
                            </button>
                          ))}
                    </div>

                    {/* Smooth Channel Contact Bar */}
                    {client && selected?.channel === "email" && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {client.email ? (
                          <>
                            <span className="rounded-md bg-[#edf3fb] px-2 py-0.5 font-mono text-[10px] text-[#2b5485] ltr">
                              {client.email}
                            </span>
                            <button
                              type="button"
                              onClick={() => copyContact(client.email, "البريد الإلكتروني")}
                              className="rounded p-1 text-[#6b7870] hover:bg-[var(--surface-subtle)]"
                              title="نسخ البريد"
                            >
                              <Copy size={11} />
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openForm("clients", client as unknown as AnyRecord)}
                            className="font-bold text-[#a06824] underline"
                          >
                            + أضف بريد العميل
                          </button>
                        )}
                      </div>
                    )}
                    {client && selected?.channel === "instagram" && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {client.instagramHandle ? (
                          <>
                            <span className="rounded-md bg-[#fdf0f5] px-2 py-0.5 font-mono text-[10px] text-[#9c3262] ltr">
                              @{client.instagramHandle}
                            </span>
                            <button
                              type="button"
                              onClick={() => copyContact(`@${client.instagramHandle}`, "حساب إنستغرام")}
                              className="rounded p-1 text-[#6b7870] hover:bg-[var(--surface-subtle)]"
                              title="نسخ الحساب"
                            >
                              <Copy size={11} />
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openForm("clients", client as unknown as AnyRecord)}
                            className="font-bold text-[#9c3262] underline"
                          >
                            + أضف حساب إنستغرام
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    {data.company.autoReplies && (
                      <button
                        onClick={generateDraft}
                        disabled={drafting}
                        className="flex items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-semibold text-emerald transition hover:bg-[#edf4e9] disabled:opacity-50"
                      >
                        <Sparkles size={14} className={drafting ? "animate-spin" : ""} />
                        {drafting ? "يقرأ سياق المحادثة..." : "اقتراح رد ذكي"}
                      </button>
                    )}
                    {selected.channel === "whatsapp" && data.integrations.whatsapp && (
                      <div className="relative">
                        <button
                          onClick={openTemplates}
                          className="flex items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-semibold text-[#5f6f65] transition hover:bg-[#f1f4ef]"
                        >
                          <FileText size={13} />
                          قالب واتساب
                        </button>
                        {tplOpen && (
                          <div className="absolute bottom-9 right-0 z-30 w-64 rounded-xl border border-line bg-white p-2 shadow-xl">
                            <p className="px-2 py-1 text-[10px] font-bold text-[#7c8880]">
                              قوالب Meta المعتمدة (للتواصل خارج نافذة 24 ساعة)
                            </p>
                            {tplLoading ? (
                              <p className="p-2 text-[11px] text-muted">جارٍ التحميل...</p>
                            ) : (
                              <div className="max-h-48 space-y-1 overflow-y-auto">
                                {templates.map((tpl) => (
                                  <button
                                    key={`${tpl.name}-${tpl.language}`}
                                    onClick={() => sendTemplate(tpl)}
                                    className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-right text-xs hover:bg-[#f0f4ed]"
                                  >
                                    <span className="font-semibold ltr">{tpl.name}</span>
                                    <span className="text-[9px] text-muted">{tpl.language}</span>
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                  {draftEngine && (
                    <Badge tone="green">
                      <Bot size={11} />
                      {engineLabel(draftEngine)} · راجع قبل الإرسال
                    </Badge>
                  )}
                </div>
                <div className="no-scrollbar mb-2 flex items-center gap-1.5 overflow-x-auto pb-0.5">
                  <span className="shrink-0 text-[10px] text-[#8f9991]">ردود سريعة:</span>
                  {QUICK_REPLIES.map((qr) => (
                    <button
                      key={qr.label}
                      type="button"
                      onClick={() => {
                        setDraft(qr.text);
                        setDraftEngine("");
                      }}
                      className="shrink-0 rounded-full border border-line bg-[#f7f9f5] px-2.5 py-0.5 text-[10px] font-medium text-[#55645a] transition hover:border-emerald hover:bg-[#edf5ea] hover:text-emerald"
                    >
                      {qr.label}
                    </button>
                  ))}
                </div>
                <textarea
                  className="input min-h-16 resize-none"
                  dir="auto"
                  placeholder="اكتب رداً واضحاً للعميل..."
                  value={draft}
                  onChange={(event) => {
                    setDraft(event.target.value);
                    setDraftEngine("");
                  }}
                  onKeyDown={(event) => {
                    if ((event.metaKey || event.ctrlKey) && event.key === "Enter") send();
                  }}
                />
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <span className="hidden text-[10px] text-[#98a199] sm:block">
                    Ctrl + Enter للإرسال
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    {selected.channel === "whatsapp" && waWebUrl && (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        loading={sending}
                        onClick={() => sendWithHandoff("wa_web")}
                      >
                        <ExternalLink size={13} />
                        WhatsApp Web
                      </Button>
                    )}
                    {selected.channel === "email" && (
                      <>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          loading={sending}
                          onClick={() => sendWithHandoff("mailto")}
                        >
                          <Mail size={13} />
                          تطبيق البريد
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          loading={sending}
                          onClick={() => sendWithHandoff("gmail")}
                          className="bg-[#2b5485] hover:bg-[#21426b]"
                        >
                          <ExternalLink size={13} />
                          {draft.trim() ? "حفظ وفتح Gmail" : "فتح Gmail"}
                        </Button>
                      </>
                    )}
                    {selected.channel === "instagram" && (
                      <Button
                        type="button"
                        size="sm"
                        loading={sending}
                        onClick={() => sendWithHandoff("instagram")}
                        className="bg-[#a23266] hover:bg-[#852753]"
                      >
                        <Camera size={13} />
                        {draft.trim() ? "نسخ وفتح Instagram DM" : "فتح Instagram DM"}
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant={
                        (selected.channel === "instagram" && !client?.instagramId) ||
                        (selected.channel === "email" && !data.integrations.emailDirect)
                          ? "secondary"
                          : "primary"
                      }
                      loading={sending}
                      disabled={!draft.trim()}
                      onClick={send}
                    >
                      <Send size={14} />
                      {selected.channel === "whatsapp" && data.integrations.whatsapp
                        ? "إرسال عبر واتساب"
                        : selected.channel === "messenger" && client?.messengerPsid
                          ? "إرسال عبر ماسنجر"
                          : selected.channel === "instagram" && client?.instagramId
                            ? "إرسال إنستغرام مباشر"
                            : selected.channel === "email" && data.integrations.emailDirect
                              ? "إرسال بريد مباشر"
                              : "حفظ في السجل"}
                    </Button>
                  </div>
                </div>
              </footer>
            </>
          ) : (
            <EmptyState
              icon={<MessageCircle />}
              title="اختر محادثة"
              description="اختر محادثة من القائمة لعرض الرسائل والرد عليها."
            />
          )}
        </section>

        {/* Client Quick Context Panel (xl+) */}
        <aside className="hidden border-r border-line bg-[#fcfdfb] p-4 xl:block">
          {client ? (
            <div className="space-y-4">
              <div className="text-center">
                <Avatar name={client.companyName} className="mx-auto size-12 text-sm" />
                <p className="mt-2.5 text-sm font-bold">{client.companyName}</p>
                <p className="mt-0.5 text-[11px] text-[#808b83]">{client.name}</p>
                <div className="mt-2 flex justify-center gap-1.5">
                  <StatusBadge status={client.status} />
                </div>
              </div>

              <div className="space-y-2.5 rounded-xl border border-line bg-white p-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="shrink-0 text-muted"><Phone size={12} className="inline" /> الهاتف</span>
                  {client.phone ? (
                    <a
                      href={waWebUrl || `tel:${client.phone}`}
                      target="_blank"
                      rel="noreferrer"
                      className={`truncate font-mono text-[11px] hover:underline ltr ${phoneValid ? "text-emerald" : "font-bold text-[#b54b3b]"}`}
                    >
                      {client.phone}
                    </a>
                  ) : (
                    <span className="text-[#a6afa8]">—</span>
                  )}
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="shrink-0 text-muted"><Mail size={12} className="inline" /> البريد</span>
                  {client.email ? (
                    <a
                      href={clientGmailUrl || clientMailtoUrl || "#"}
                      target="_blank"
                      rel="noreferrer"
                      className="truncate text-[11px] text-[#2b5485] hover:underline ltr"
                    >
                      {client.email}
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() => openForm("clients", client as unknown as AnyRecord)}
                      className="text-[10px] font-semibold text-emerald hover:underline"
                    >
                      + إضافة
                    </button>
                  )}
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="shrink-0 text-muted"><Camera size={12} className="inline" /> إنستغرام</span>
                  {client.instagramHandle ? (
                    <a
                      href={igDmUrl || "#"}
                      target="_blank"
                      rel="noreferrer"
                      className="truncate text-[11px] font-medium text-[#9c3262] hover:underline ltr"
                    >
                      @{client.instagramHandle}
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() => openForm("clients", client as unknown as AnyRecord)}
                      className="text-[10px] font-semibold text-[#9c3262] hover:underline"
                    >
                      + إضافة
                    </button>
                  )}
                </div>
                <div className="flex items-center justify-between gap-2 border-t border-line pt-2">
                  <span className="text-muted">المستحق</span>
                  <span className="font-bold">{formatMoney(clientOutstanding, data.company.currency)}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted">الطلبات</span>
                  <span className="font-bold">{clientOrders.length}</span>
                </div>
              </div>

              <div className="space-y-2">
                <Link href={`/dashboard/clients/${client.id}`} className="block">
                  <Button variant="secondary" size="sm" className="w-full">
                    <UserRound size={13} />
                    ملف العميل الشامل
                    <ExternalLink size={11} className="mr-auto" />
                  </Button>
                </Link>
                <Button
                  variant="ghost"
                  size="sm"
                  className="w-full"
                  onClick={() => openForm("orders", undefined, { clientId: client.id })}
                >
                  + طلب جديد
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="w-full"
                  onClick={() => openForm("invoices", undefined, { clientId: client.id })}
                >
                  + فاتورة جديدة
                </Button>
              </div>
            </div>
          ) : (
            <p className="py-10 text-center text-xs text-muted">اختر محادثة لعرض ملخص العميل</p>
          )}
        </aside>
      </div>

      <p className="mt-3 flex items-center gap-2 text-[11px] leading-5 text-muted">
        <MoreHorizontal size={14} />
        {data.integrations.whatsapp
          ? "واتساب Cloud API مفعّل: التحديث التلقائي يعمل كل 5 ثوانٍ، وتُعرض أسباب الفشل مع إمكانية إعادة الإرسال فوراً."
          : "الردود تُحفظ في سجل التطبيق. اربط واتساب من صفحة الإعدادات لتفعيل الإرسال والاستقبال المباشر."}
      </p>

      {actionDraft && (
        <Modal
          open
          onClose={() => setActionDraft(null)}
          title="تحويل رسالة العميل إلى إجراء"
          description="راجع الاقتراح الذكي ثم اختر السجل الذي ترغب بإنشائه (لا يتم الحفظ إلا بموافقتك)."
        >
          <div className="space-y-4 p-5 sm:p-6">
            <div className="rounded-xl border border-line bg-[var(--surface-subtle)] p-3.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-ink">{actionDraft.suggestion.title}</span>
                <Badge tone="green">
                  ثقة {Math.round(actionDraft.suggestion.confidence * 100)}% ·{" "}
                  {actionDraft.suggestion.engine === "local" ? "تحليل فوري" : actionDraft.suggestion.engine.toUpperCase()}
                </Badge>
              </div>
              <p className="mt-2 leading-6 text-muted">{actionDraft.suggestion.summary}</p>
              <div className="mt-2.5 flex flex-wrap gap-3 text-[11px] text-ink">
                {actionDraft.suggestion.amount > 0 && (
                  <span>
                    المبلغ المقترح: <b>{formatMoney(actionDraft.suggestion.amount, data.company.currency)}</b>
                  </span>
                )}
                <span>
                  الموعد: خلال <b>{actionDraft.suggestion.dueDays}</b> أيام
                </span>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <Button
                variant={actionDraft.suggestion.kind === "task" ? "primary" : "secondary"}
                loading={actionSaving}
                onClick={() => commitExtractedAction("task")}
              >
                إنشاء مهمة
              </Button>
              <Button
                variant={actionDraft.suggestion.kind === "order" ? "primary" : "secondary"}
                loading={actionSaving}
                onClick={() => commitExtractedAction("order")}
              >
                إنشاء طلب
              </Button>
              <Button
                variant={actionDraft.suggestion.kind === "invoice" ? "lime" : "secondary"}
                loading={actionSaving}
                onClick={() => commitExtractedAction("invoice")}
              >
                مسودة فاتورة
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
