"use client";

import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { useRef, useState } from "react";
import { AudioLines, Bot, CheckCircle2, Languages, Mic, MicOff, Send, Sparkles, Volume2, X } from "lucide-react";
import { useWorkspace } from "./workspace-context";
import { Badge, Button } from "@/components/ui";

 type ChatItem = { id: string; role: "user" | "assistant"; text: string; engine?: string; intent?: string };
 type RecognitionResult = { results: { 0: { 0: { transcript: string } } } };
 type Recognition = { lang: string; continuous: boolean; interimResults: boolean; start: () => void; stop: () => void; onresult: ((event: RecognitionResult) => void) | null; onerror: (() => void) | null; onend: (() => void) | null };
 type RecognitionConstructor = new () => Recognition;

export function AssistantPanel() {
  const { data, setData, assistantOpen, setAssistantOpen, refresh, notify } = useWorkspace();
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [voiceLanguage, setVoiceLanguage] = useState("ar-SA");
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef<Recognition | null>(null);
  const [items, setItems] = useState<ChatItem[]>(() => {
    const welcome: ChatItem = { id: "welcome", role: "assistant", text: `أهلاً ${data.user.name.split(" ")[0]}، أنا مُدير. أقرأ بيانات مساحة العمل الحالية ويمكنني تلخيصها أو إنشاء مهمة حقيقية من أمرك.`, engine: "local", intent: "welcome" };
    const history = [...data.assistantLogs].slice(0, 4).reverse().flatMap((log): ChatItem[] => [{ id: `${log.id}-q`, role: "user", text: log.command }, { id: `${log.id}-a`, role: "assistant", text: log.response, engine: log.engine, intent: log.intent }]);
    return [welcome, ...history];
  });

  async function ask(command?: string) {
    const text = (command || input).trim();
    if (!text || loading) return;
    setInput("");
    setItems((current) => [...current, { id: `q-${Date.now()}`, role: "user", text }]);
    setLoading(true);
    try {
      const response = await fetch("/api/assistant", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ command: text }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      setItems((current) => [...current, { id: `a-${Date.now()}`, role: "assistant", text: result.response, engine: result.engine, intent: result.intent }]);
      setData((current) => ({ ...current, company: { ...current.company, aiCredits: Math.max(0, current.company.aiCredits - 1) } }));
      if (result.createdTaskId) await refresh("tasks");
    } catch (error) {
      const message = error instanceof Error ? error.message : "تعذر تنفيذ الأمر";
      setItems((current) => [...current, { id: `e-${Date.now()}`, role: "assistant", text: message, intent: "error" }]);
    } finally { setLoading(false); }
  }

  function toggleVoice() {
    if (listening) { recognitionRef.current?.stop(); setListening(false); return; }
    const speechWindow = window as unknown as { SpeechRecognition?: RecognitionConstructor; webkitSpeechRecognition?: RecognitionConstructor };
    const Constructor = speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition;
    if (!Constructor) { notify("الإملاء الصوتي غير مدعوم في هذا المتصفح. يمكنك الكتابة أو استخدام Chrome.", "error"); return; }
    const recognition = new Constructor();
    recognition.lang = voiceLanguage;
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.onresult = (event) => { const transcript = event.results[0][0].transcript; setInput(transcript); };
    recognition.onerror = () => { setListening(false); notify("لم أتمكن من سماعك. تحقق من إذن الميكروفون وحاول مجدداً.", "error"); };
    recognition.onend = () => setListening(false);
    recognitionRef.current = recognition;
    setListening(true);
    recognition.start();
  }

  function speak(text: string) {
    if (!("speechSynthesis" in window)) { notify("نطق الردود غير مدعوم في هذا المتصفح", "error"); return; }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = /[\u0600-\u06FF]/.test(text) ? "ar-SA" : voiceLanguage;
    window.speechSynthesis.speak(utterance);
  }

  const sampleClient = data.clients[0]?.companyName || "أهم عميل";
  const suggestions = ["ما الذي يحتاج انتباهي اليوم؟", "من لم يدفع حتى الآن؟", "لخص أداء المبيعات", `ذكّرني بمتابعة ${sampleClient} غداً`];
  return <AnimatePresence>
    {assistantOpen && <>
      <motion.div className="fixed inset-0 z-[69] bg-[#10251e]/30 backdrop-blur-[2px] lg:bg-transparent lg:backdrop-blur-none" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setAssistantOpen(false)} />
      <motion.aside className="fixed bottom-0 left-0 top-0 z-[70] flex w-full max-w-[440px] flex-col bg-white shadow-2xl" initial={{ x: "-100%" }} animate={{ x: 0 }} exit={{ x: "-100%" }} transition={{ type: "spring", stiffness: 360, damping: 36 }} aria-label="المساعد الذكي">
        <header className="relative overflow-hidden bg-forest px-5 py-5 text-white"><div className="subtle-grid absolute inset-0 opacity-40" /><div className="relative flex items-center gap-3"><div className="animate-pulse-dot flex size-11 items-center justify-center rounded-2xl bg-lime text-forest"><Bot size={23} /></div><div className="flex-1"><h2 className="font-bold">مُدير الذكي</h2><p className="mt-1 flex items-center gap-1.5 text-[11px] text-white/55"><span className="size-1.5 rounded-full bg-lime" />متصل ببيانات شركتك</p></div><button onClick={() => setAssistantOpen(false)} className="rounded-full p-2 text-white/60 hover:bg-white/10 hover:text-white" aria-label="إغلاق"><X size={19} /></button></div></header>
        <div className="border-b border-line bg-[#fafbf9] px-4 py-2.5"><div className="flex items-center justify-between"><span className="text-[10px] text-[#859087]">{data.integrations.aiProvider === "gemini" ? "محرك محلي + Google Gemini نشط" : data.integrations.aiProvider === "openrouter" ? "محرك محلي + OpenRouter نشط" : data.integrations.aiProvider === "openai" ? "محرك محلي + OpenAI نشط" : "محرك أوامر محلي · بدون مزود AI خارجي"}</span><Badge tone="green">خصوصية الشركة</Badge></div></div>
        <div className="thin-scrollbar flex-1 space-y-4 overflow-y-auto p-4">
          {items.map((item) => <div key={item.id} className={item.role === "user" ? "mr-8" : "ml-2"}><div className={`rounded-2xl px-4 py-3 text-[13px] leading-7 ${item.role === "user" ? "rounded-tl-sm bg-[#eaf0e7] text-ink" : "rounded-tr-sm border border-line bg-white text-[#435249]"}`} dir="auto">{item.text}</div>{item.role === "assistant" && item.intent !== "welcome" && <div className="mt-1.5 flex items-center gap-2 px-1"><button onClick={() => speak(item.text)} className="flex items-center gap-1 text-[9px] text-[#8a958d] hover:text-emerald"><Volume2 size={11} />استماع</button>{item.engine && <span className="text-[9px] text-[#a0a9a1]">{item.engine === "gemini" ? "Gemini" : item.engine === "openrouter" ? "OpenRouter" : item.engine === "openai" ? "OpenAI" : "محرك محلي"}</span>}{item.intent && ["collections", "revenue", "schedule", "create_task", "attention"].includes(item.intent) && <Link onClick={() => setAssistantOpen(false)} href={item.intent === "collections" ? "/dashboard/billing" : item.intent === "schedule" ? "/dashboard/calendar" : item.intent === "create_task" || item.intent === "attention" ? "/dashboard/tasks" : "/dashboard/reports"} className="text-[9px] font-semibold text-emerald">فتح التفاصيل ←</Link>}</div>}</div>)}
          {loading && <div className="ml-2 flex items-center gap-2 rounded-2xl border border-line px-4 py-3 text-xs text-[#7f8a82]"><Sparkles size={14} className="animate-spin text-emerald" />أقرأ السجلات وأنفذ الأمر...</div>}
          {items.length <= 2 && <div className="pt-2"><p className="mb-2 text-[11px] font-semibold text-[#7f8b82]">جرّب أمراً عملياً</p><div className="space-y-2">{suggestions.map((suggestion) => <button key={suggestion} onClick={() => ask(suggestion)} className="w-full rounded-xl border border-line bg-[#fafbf9] px-3 py-2.5 text-right text-xs text-[#5e6d63] transition hover:border-[#b8cdb8] hover:bg-[#f0f5eb]">{suggestion}</button>)}</div></div>}
        </div>
        <footer className="border-t border-line bg-white p-4"><div className="mb-2 flex items-center justify-between"><label className="flex items-center gap-1.5 text-[10px] text-[#849087]"><Languages size={12} />لغة الميكروفون<select value={voiceLanguage} onChange={(event) => setVoiceLanguage(event.target.value)} className="rounded-md border border-line bg-white px-1.5 py-1 text-[10px]"><option value="ar-SA">العربية</option><option value="en-US">English</option><option value="fr-FR">Français</option><option value="es-ES">Español</option><option value="de-DE">Deutsch</option></select></label><span className="text-[9px] text-[#a0a8a2]">الصوت يعمل حسب دعم المتصفح</span></div><div className={`rounded-2xl border p-2 transition ${listening ? "border-[#b85d49] bg-[#fff6f2]" : "border-line bg-[#fafbf9] focus-within:border-emerald"}`}><textarea value={input} onChange={(event) => setInput(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); ask(); } }} className="max-h-28 min-h-14 w-full resize-none bg-transparent px-2 py-1 text-sm outline-none" dir="auto" placeholder={listening ? "أستمع إليك الآن..." : "اكتب بالعربية أو English..."} /><div className="flex items-center justify-between"><button onClick={toggleVoice} className={`flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition ${listening ? "bg-[#ffe6df] text-[#ad4f3c]" : "text-[#748178] hover:bg-[#edf1eb]"}`}><span className="relative">{listening ? <MicOff size={17} /> : <Mic size={17} />}{listening && <AudioLines size={11} className="absolute -left-3 -top-1 animate-pulse" />}</span>{listening ? "إيقاف" : "صوت"}</button><Button size="sm" onClick={() => ask()} loading={loading} disabled={!input.trim()}><Send size={14} />تنفيذ</Button></div></div><p className="mt-2 flex items-center justify-center gap-1 text-[9px] text-[#9ca59e]"><CheckCircle2 size={10} />لا ينفذ المساعد حذفاً أو دفعاً؛ أوامر الإنشاء تظهر في سجلك.</p></footer>
      </motion.aside>
    </>}
  </AnimatePresence>;
}
