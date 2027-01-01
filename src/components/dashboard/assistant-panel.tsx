"use client";

import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { useRef, useState } from "react";
import {
  ArrowLeft,
  AudioLines,
  Bot,
  CheckCircle2,
  Languages,
  ListChecks,
  Mic,
  MicOff,
  Send,
  Sparkles,
  Volume2,
  X,
} from "lucide-react";
import { useWorkspace } from "./workspace-context";
import { Badge, Button } from "@/components/ui";

type PendingAction = {
  id: string;
  toolName: string;
  title: string;
  summary: string;
  decided?: "approved" | "rejected";
};

type ChatItem = {
  id: string;
  role: "user" | "assistant";
  text: string;
  engine?: string;
  intent?: string;
  createdTaskId?: string;
  pendingAction?: PendingAction;
};
type RecognitionResult = { results: { 0: { 0: { transcript: string } } } };
type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((event: RecognitionResult) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
};
type RecognitionConstructor = new () => Recognition;

export function AssistantPanel() {
  const { data, setData, assistantOpen, setAssistantOpen, refresh, notify } = useWorkspace();
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [voiceLanguage, setVoiceLanguage] = useState("ar-SA");
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef<Recognition | null>(null);
  const [items, setItems] = useState<ChatItem[]>(() => {
    const welcome: ChatItem = {
      id: "welcome",
      role: "assistant",
      text: `أهلاً ${data.user.name.split(" ")[0]}، أنا مُدير الذكي. أقرأ بيانات شركتك مباشرة ويمكنني تلخيص الأداء، رصد المتأخرات، أو إنشاء مهمة حقيقية من أمرك النصي أو الصوتي.`,
      engine: "local",
      intent: "welcome",
    };
    const history = [...data.assistantLogs]
      .slice(0, 4)
      .reverse()
      .flatMap((log): ChatItem[] => [
        { id: `${log.id}-q`, role: "user", text: log.command },
        { id: `${log.id}-a`, role: "assistant", text: log.response, engine: log.engine, intent: log.intent },
      ]);
    return [welcome, ...history];
  });

  async function ask(command?: string) {
    const text = (command || input).trim();
    if (!text || loading) return;
    setInput("");
    setItems((current) => [...current, { id: `q-${Date.now()}`, role: "user", text }]);
    setLoading(true);
    try {
      const response = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ command: text }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      setItems((current) => [
        ...current,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          text: result.response,
          engine: result.engine,
          intent: result.intent,
          createdTaskId: result.createdTaskId,
          pendingAction: result.pendingAction,
        },
      ]);
      setData((current) => ({
        ...current,
        company: { ...current.company, aiCredits: Math.max(0, current.company.aiCredits - 1) },
      }));
      if (result.createdTaskId) await refresh("tasks");
    } catch (error) {
      const message = error instanceof Error ? error.message : "تعذر تنفيذ الأمر";
      setItems((current) => [...current, { id: `e-${Date.now()}`, role: "assistant", text: message, intent: "error" }]);
    } finally {
      setLoading(false);
    }
  }

  function toggleVoice() {
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }
    const speechWindow = window as unknown as {
      SpeechRecognition?: RecognitionConstructor;
      webkitSpeechRecognition?: RecognitionConstructor;
    };
    const Constructor = speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition;
    if (!Constructor) {
      notify("الإملاء الصوتي غير مدعوم في هذا المتصفح. يمكنك الكتابة أو استخدام Chrome.", "error");
      return;
    }
    const recognition = new Constructor();
    recognition.lang = voiceLanguage;
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.onresult = (event) => {
      const transcript = event.results[0][0].transcript;
      setInput(transcript);
    };
    recognition.onerror = () => {
      setListening(false);
      notify("لم أتمكن من سماعك. تحقق من إذن الميكروفون وحاول مجدداً.", "error");
    };
    recognition.onend = () => setListening(false);
    recognitionRef.current = recognition;
    setListening(true);
    recognition.start();
  }

  function speak(text: string) {
    if (!("speechSynthesis" in window)) {
      notify("نطق الردود غير مدعوم في هذا المتصفح", "error");
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = /[\u0600-\u06FF]/.test(text) ? "ar-SA" : voiceLanguage;
    window.speechSynthesis.speak(utterance);
  }

  const sampleClient = data.clients[0]?.companyName || "أهم عميل";
  const suggestions = [
    "ما الذي يحتاج انتباهي اليوم؟",
    "من لم يدفع حتى الآن؟",
    "لخص أداء المبيعات",
    `ذكّرني بمتابعة ${sampleClient} غداً`,
  ];

  const engineLabel =
    data.integrations.aiProvider === "gemini"
      ? "Google Gemini نشط"
      : data.integrations.aiProvider === "openrouter"
        ? "OpenRouter نشط"
        : data.integrations.aiProvider === "openai"
          ? "OpenAI نشط"
          : "محرك أوامر محلي";

  return (
    <AnimatePresence>
      {assistantOpen && (
        <>
          <motion.div
            className="fixed inset-0 z-[69] bg-[#0A1E1A]/40 backdrop-blur-[2px] lg:bg-[#0A1E1A]/15"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setAssistantOpen(false)}
          />
          <motion.aside
            className="fixed bottom-0 left-0 top-0 z-[70] flex w-full max-w-[448px] flex-col border-r border-line bg-surface shadow-[var(--shadow-lg)]"
            initial={{ x: "-100%" }}
            animate={{ x: 0 }}
            exit={{ x: "-100%" }}
            transition={{ type: "spring", stiffness: 360, damping: 36 }}
            aria-label="المساعد الذكي"
          >
            {/* Distinct Intelligence Lime + Deep Emerald AI Header */}
            <header className="relative overflow-hidden bg-forest px-5 py-5 text-white">
              <div className="subtle-grid absolute inset-0 opacity-40" />
              <div className="pointer-events-none absolute -left-10 -top-10 size-36 rounded-full bg-[#C8F169]/20 blur-2xl" />
              <div className="relative flex items-center gap-3">
                <div className="flex size-11 items-center justify-center rounded-2xl bg-lime text-[#103C35] shadow-[0_0_24px_rgba(200,241,105,0.35)]">
                  <Bot size={23} />
                </div>
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-bold">مُدير الذكي</h2>
                    <span className="rounded-md bg-lime px-1.5 py-0.5 text-[9px] font-bold text-[#103C35]">
                      AI
                    </span>
                  </div>
                  <p className="mt-1 flex items-center gap-1.5 text-[11px] text-white/65">
                    <span className="animate-pulse-dot size-1.5 rounded-full bg-lime" />
                    متصل ببيانات شركتك · {engineLabel}
                  </p>
                </div>
                <button
                  onClick={() => setAssistantOpen(false)}
                  className="rounded-xl p-2 text-white/65 transition hover:bg-white/10 hover:text-white"
                  aria-label="إغلاق"
                >
                  <X size={19} />
                </button>
              </div>
            </header>

            <div className="flex items-center justify-between border-b border-line bg-[var(--surface-subtle)] px-4 py-2.5">
              <span className="flex items-center gap-1.5 text-[10px] font-medium text-muted">
                <Sparkles size={12} className="text-emerald" />
                الرصيد المتبقي: <b className="text-ink">{data.company.aiCredits}</b> عملية
              </span>
              <Badge tone="green">خصوصية الشركة</Badge>
            </div>

            <div className="thin-scrollbar flex-1 space-y-4 overflow-y-auto bg-canvas/40 p-4">
              {items.map((item) => (
                <div key={item.id} className={item.role === "user" ? "mr-8" : "ml-2"}>
                  <div
                    className={`rounded-2xl px-4 py-3 text-[13px] leading-7 ${
                      item.role === "user"
                        ? "rounded-tl-sm bg-forest text-white"
                        : item.intent === "error"
                          ? "rounded-tr-sm border border-[var(--danger-border)] bg-[var(--danger-bg)] text-[var(--danger)]"
                          : "rounded-tr-sm border border-line bg-surface text-ink shadow-[var(--shadow-xs)]"
                    }`}
                    dir="auto"
                  >
                    {item.role === "assistant" && item.intent !== "error" && (
                      <div className="mb-1.5 flex items-center gap-1.5 text-[10px] font-bold text-emerald">
                        <span className="inline-block size-1.5 rounded-full bg-lime ring-2 ring-[#103C35]/20" />
                        مُدير الذكي
                      </div>
                    )}
                    {item.text}

                    {item.role === "assistant" && item.pendingAction && (
                      <div className="mt-3 rounded-xl border border-[var(--warning-border)] bg-[var(--warning-bg)] p-3 text-[11px] text-ink">
                        <p className="font-bold">{item.pendingAction.title}</p>
                        <p className="mt-1 text-muted">{item.pendingAction.summary}</p>
                        {item.pendingAction.decided ? (
                          <p className="mt-2 font-bold text-emerald">
                            {item.pendingAction.decided === "approved" ? "✓ تم الاعتماد والتنفيذ بنجاح" : "تم رفض الإجراء"}
                          </p>
                        ) : (
                          <div className="mt-2.5 flex gap-2">
                            <Button
                              size="sm"
                              onClick={async () => {
                                const actionId = item.pendingAction!.id;
                                const res = await fetch(`/api/assistant/actions/${actionId}`, {
                                  method: "POST",
                                  headers: { "Content-Type": "application/json" },
                                  body: JSON.stringify({ decision: "approve" }),
                                });
                                if (res.ok) {
                                  setItems((curr) =>
                                    curr.map((it) =>
                                      it.id === item.id && it.pendingAction
                                        ? { ...it, pendingAction: { ...it.pendingAction, decided: "approved" } }
                                        : it,
                                    ),
                                  );
                                  notify("تم اعتماد وتنفيذ الإجراء");
                                  await refresh("invoices");
                                  await refresh("tasks");
                                }
                              }}
                            >
                              اعتماد وتنفيذ
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={async () => {
                                const actionId = item.pendingAction!.id;
                                await fetch(`/api/assistant/actions/${actionId}`, {
                                  method: "POST",
                                  headers: { "Content-Type": "application/json" },
                                  body: JSON.stringify({ decision: "reject" }),
                                });
                                setItems((curr) =>
                                  curr.map((it) =>
                                    it.id === item.id && it.pendingAction
                                      ? { ...it, pendingAction: { ...it.pendingAction, decided: "rejected" } }
                                      : it,
                                  ),
                                );
                              }}
                            >
                              رفض
                            </Button>
                          </div>
                        )}
                      </div>
                    )}

                    {item.role === "assistant" && item.intent === "create_task" && (
                      <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-[var(--success-border)] bg-[var(--success-bg)] px-3 py-2 text-[11px] font-semibold text-[var(--success)]">
                        <span className="flex items-center gap-1.5">
                          <ListChecks size={14} />
                          تم إنشاء المهمة وحفظها في سجلك
                        </span>
                        <Link
                          href="/dashboard/tasks"
                          onClick={() => setAssistantOpen(false)}
                          className="inline-flex items-center gap-1 underline"
                        >
                          عرض
                          <ArrowLeft size={11} />
                        </Link>
                      </div>
                    )}
                  </div>

                  {item.role === "assistant" && item.intent !== "welcome" && (
                    <div className="mt-1.5 flex flex-wrap items-center gap-3 px-1">
                      <button
                        onClick={() => speak(item.text)}
                        className="flex items-center gap-1 text-[10px] text-muted transition hover:text-emerald"
                      >
                        <Volume2 size={11} />
                        استماع
                      </button>
                      {item.engine && (
                        <span className="text-[10px] text-[var(--muted-soft)]">
                          {item.engine === "gemini"
                            ? "Gemini"
                            : item.engine === "openrouter"
                              ? "OpenRouter"
                              : item.engine === "openai"
                                ? "OpenAI"
                                : "محرك محلي"}
                        </span>
                      )}
                      {item.intent &&
                        ["collections", "revenue", "schedule", "create_task", "attention"].includes(item.intent) && (
                          <Link
                            onClick={() => setAssistantOpen(false)}
                            href={
                              item.intent === "collections"
                                ? "/dashboard/billing"
                                : item.intent === "schedule"
                                  ? "/dashboard/calendar"
                                  : item.intent === "create_task" || item.intent === "attention"
                                    ? "/dashboard/tasks"
                                    : "/dashboard/reports"
                            }
                            className="mr-auto flex items-center gap-1 text-[10px] font-semibold text-emerald hover:underline"
                          >
                            فتح التفاصيل
                            <ArrowLeft size={11} />
                          </Link>
                        )}
                    </div>
                  )}
                </div>
              ))}

              {loading && (
                <div className="ml-2 flex items-center gap-2.5 rounded-2xl border border-[#C8F169]/60 bg-surface px-4 py-3 text-xs font-medium text-ink shadow-[var(--shadow-xs)]">
                  <Sparkles size={15} className="animate-spin text-emerald" />
                  أقرأ سجلات شركتك وأنفّذ الأمر...
                </div>
              )}

              {items.length <= 2 && (
                <div className="pt-2">
                  <p className="mb-2.5 flex items-center gap-1.5 text-[11px] font-bold text-muted">
                    <Sparkles size={12} className="text-emerald" />
                    اقتراحات سريعة
                  </p>
                  <div className="grid gap-2">
                    {suggestions.map((suggestion) => (
                      <button
                        key={suggestion}
                        onClick={() => ask(suggestion)}
                        className="group flex items-center justify-between gap-2 rounded-xl border border-line bg-surface px-3.5 py-2.5 text-right text-xs font-medium text-ink transition hover:border-emerald/40 hover:bg-[var(--success-bg)]"
                      >
                        <span>{suggestion}</span>
                        <ArrowLeft size={13} className="shrink-0 text-muted transition group-hover:-translate-x-1 group-hover:text-emerald" />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <footer className="border-t border-line bg-surface p-4">
              <div className="mb-2.5 flex items-center justify-between">
                <label className="flex items-center gap-1.5 text-[10px] text-muted">
                  <Languages size={12} />
                  لغة الصوت
                  <select
                    value={voiceLanguage}
                    onChange={(event) => setVoiceLanguage(event.target.value)}
                    className="rounded-lg border border-line bg-surface px-2 py-1 text-[10px] text-ink outline-none focus:border-emerald"
                  >
                    <option value="ar-SA">العربية</option>
                    <option value="en-US">English</option>
                    <option value="fr-FR">Français</option>
                    <option value="es-ES">Español</option>
                    <option value="de-DE">Deutsch</option>
                  </select>
                </label>
                <span className="text-[9px] text-[var(--muted-soft)]">كتابة أو أمر صوتي</span>
              </div>

              <div
                className={`rounded-2xl border p-2 transition ${
                  listening
                    ? "border-[var(--danger)] bg-[var(--danger-bg)] ring-2 ring-[var(--danger)]/15"
                    : "border-line bg-[var(--surface-subtle)] focus-within:border-emerald focus-within:bg-surface focus-within:ring-2 focus-within:ring-emerald/15"
                }`}
              >
                <textarea
                  value={input}
                  onChange={(event) => setInput(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && !event.shiftKey) {
                      event.preventDefault();
                      ask();
                    }
                  }}
                  className="max-h-28 min-h-14 w-full resize-none bg-transparent px-2 py-1 text-sm text-ink outline-none placeholder:text-[var(--muted-soft)]"
                  dir="auto"
                  placeholder={listening ? "أستمع إليك الآن..." : "اكتب سؤالك أو أمرك بالعربية أو English..."}
                />
                <div className="flex items-center justify-between pt-1">
                  <button
                    onClick={toggleVoice}
                    className={`flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition ${
                      listening
                        ? "bg-[var(--danger)] text-white"
                        : "text-muted hover:bg-surface hover:text-ink"
                    }`}
                  >
                    <span className="relative flex items-center">
                      {listening ? <MicOff size={16} /> : <Mic size={16} />}
                      {listening && <AudioLines size={12} className="mr-1 animate-pulse" />}
                    </span>
                    {listening ? "إيقاف" : "أمر صوتي"}
                  </button>
                  <Button variant="lime" size="sm" onClick={() => ask()} loading={loading} disabled={!input.trim()}>
                    <Send size={14} />
                    تنفيذ
                  </Button>
                </div>
              </div>

              <p className="mt-2.5 flex items-center justify-center gap-1.5 text-[10px] text-[var(--muted-soft)]">
                <CheckCircle2 size={11} className="text-emerald" />
                تحكم بشري آمن: لا حذف أو دفع تلقائي أبداً.
              </p>
            </footer>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
