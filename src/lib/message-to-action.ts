import { callAiChat } from "@/lib/ai-client";

export type MessageActionSuggestion = {
  kind: "task" | "order" | "invoice";
  title: string;
  amount: number;
  dueDays: number;
  summary: string;
  priority: "low" | "normal" | "high" | "urgent";
  confidence: number;
  engine: "gemini" | "openrouter" | "openai" | "local";
};

function parseAmount(text: string): number {
  const normalized = text
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/,/g, "");
  const match = normalized.match(/(\d+(?:\.\d{1,2})?)\s*(?:ريال|ر\.س|sar|جنيه|ج\.م|egp|درهم|aed|دولار|usd|\$)?/i);
  if (!match) return 0;
  const val = Number.parseFloat(match[1]);
  return Number.isFinite(val) && val > 0 && val < 10_000_000 ? val : 0;
}

export function extractActionDeterministic(messageBody: string): MessageActionSuggestion {
  const clean = messageBody.trim().replace(/\s+/g, " ");
  const lower = clean.toLowerCase();
  const amount = parseAmount(clean);

  const invoiceHints = /فاتور|سداد|دفع|تحويل|عرض سعر|حساب|مبلغ|invoice|quote|pay|bill/i;
  const orderHints = /طلب|حجز|شراء|ابغي|أبغي|ابي|أبي|عايز|أريد|اريد|محتاج|باقة|كمية|order|buy|book/i;
  const urgentHints = /عاجل|مستعجل|ضروري|الآن|اليوم|فوراً|فورا|متأخر|urgent|asap|today/i;

  let kind: MessageActionSuggestion["kind"] = "task";
  if (invoiceHints.test(clean)) kind = "invoice";
  else if (orderHints.test(clean) || amount > 0) kind = "order";

  const priority: MessageActionSuggestion["priority"] = urgentHints.test(clean)
    ? "urgent"
    : kind === "invoice"
      ? "high"
      : "normal";

  const dueDays = urgentHints.test(clean) ? 0 : kind === "invoice" ? 7 : /غدا|غداً|بكره|بكرة|tomorrow/i.test(lower) ? 1 : 2;
  const title = clean.length > 72 ? `${clean.slice(0, 69)}...` : clean || "متابعة رسالة عميل";

  return {
    kind,
    title:
      kind === "invoice"
        ? `فاتورة متابعة: ${title}`
        : kind === "order"
          ? `طلب عميل: ${title}`
          : `متابعة: ${title}`,
    amount,
    dueDays,
    summary: clean.slice(0, 240),
    priority,
    confidence: amount > 0 || invoiceHints.test(clean) || orderHints.test(clean) ? 0.78 : 0.62,
    engine: "local",
  };
}

export async function extractActionFromMessage(
  messageBody: string,
  clientName = "",
): Promise<MessageActionSuggestion> {
  const fallback = extractActionDeterministic(messageBody);
  const ai = await callAiChat({
    system:
      "You extract one actionable business record from an Arabic or English customer message or transcribed voice note. Return ONLY valid JSON with keys: kind ('task'|'order'|'invoice'), title (concise Arabic string max 70 chars), amount (number >= 0), dueDays (integer 0..30), priority ('low'|'normal'|'high'|'urgent'), summary (short Arabic string), confidence (0..1).",
    user: `Client: ${clientName || "Customer"}\nMessage: ${messageBody.slice(0, 1500)}`,
    temperature: 0.15,
    jsonMode: true,
    timeoutMs: 12000,
  });

  if (!ai) return fallback;

  try {
    const parsed = JSON.parse(ai.text) as Partial<MessageActionSuggestion>;
    const kind =
      parsed.kind === "order" || parsed.kind === "invoice" || parsed.kind === "task"
        ? parsed.kind
        : fallback.kind;
    const priority =
      parsed.priority === "low" ||
      parsed.priority === "normal" ||
      parsed.priority === "high" ||
      parsed.priority === "urgent"
        ? parsed.priority
        : fallback.priority;
    const amount =
      typeof parsed.amount === "number" && Number.isFinite(parsed.amount) && parsed.amount >= 0
        ? parsed.amount
        : fallback.amount;
    const dueDays =
      typeof parsed.dueDays === "number" && Number.isFinite(parsed.dueDays)
        ? Math.max(0, Math.min(90, Math.round(parsed.dueDays)))
        : fallback.dueDays;
    return {
      kind,
      title: typeof parsed.title === "string" && parsed.title.trim() ? parsed.title.trim().slice(0, 80) : fallback.title,
      amount,
      dueDays,
      priority,
      summary: typeof parsed.summary === "string" && parsed.summary.trim() ? parsed.summary.trim().slice(0, 260) : fallback.summary,
      confidence:
        typeof parsed.confidence === "number" && Number.isFinite(parsed.confidence)
          ? Math.max(0.1, Math.min(1, parsed.confidence))
          : 0.85,
      engine: ai.engine,
    };
  } catch {
    return fallback;
  }
}
