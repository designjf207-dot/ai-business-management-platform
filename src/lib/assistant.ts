import { and, asc, desc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  appointments,
  assistantActions,
  assistantLogs,
  clients,
  companies,
  conversations,
  expenses,
  invoices,
  memoryItems,
  messages,
  opportunities,
  orders,
  payments,
  tasks,
} from "@/db/schema";
import { buildBiDigest } from "@/lib/bi-engine";
import { formatDate, formatMoney } from "@/lib/utils";

const isArabic = (value: string) => /[\u0600-\u06FF]/.test(value);
function detectLanguage(value: string) {
  if (isArabic(value)) return "ar";
  const normalized = value.toLowerCase();
  if (/\b(le|la|les|des|une|bonjour|merci|facture|ventes|demain|rappelle)\b|[àâçéèêëîïôûùüÿœ]/i.test(normalized)) return "fr";
  if (/\b(el|los|las|hola|gracias|factura|ventas|mañana|recuérdame)\b|[áíóúñ¿¡]/i.test(normalized)) return "es";
  if (/\b(der|die|das|und|hallo|danke|rechnung|verkäufe|morgen|erinnere)\b|[äöüß]/i.test(normalized)) return "de";
  return "en";
}
const includesAny = (value: string, words: string[]) => words.some((word) => value.includes(word));

async function openAIText(prompt: string, context: string, language: string): Promise<{ text: string; engine: "gemini" | "openrouter" | "openai" } | null> {
  const geminiKey = process.env.GEMINI_API_KEY;
  const openRouterKey = process.env.OPENROUTER_API_KEY;
  const openAIKey = process.env.OPENAI_API_KEY;

  const provider: { engine: "gemini" | "openrouter" | "openai"; apiKey: string; endpoint: string; model: string; extraHeaders?: Record<string, string> } | null = geminiKey
    ? {
        engine: "gemini",
        apiKey: geminiKey,
        endpoint: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
        model: process.env.GEMINI_MODEL || "gemini-3.5-flash-lite",
      }
    : openRouterKey
      ? {
          engine: "openrouter",
          apiKey: openRouterKey,
          endpoint: "https://openrouter.ai/api/v1/chat/completions",
          model: process.env.OPENROUTER_MODEL || process.env.OPENAI_MODEL || "openai/gpt-4o-mini",
          extraHeaders: {
            "HTTP-Referer": "https://ai-business-management-platform-navy.vercel.app",
            "X-Title": "Mudir AI Business Manager",
          },
        }
      : openAIKey
        ? {
            engine: "openai",
            apiKey: openAIKey,
            endpoint: "https://api.openai.com/v1/chat/completions",
            model: process.env.OPENAI_MODEL || "gpt-4o-mini",
          }
        : null;

  if (!provider) return null;

  try {
    const response = await fetch(provider.endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${provider.apiKey}`,
        ...(provider.extraHeaders || {}),
      },
      body: JSON.stringify({
        model: provider.model,
        temperature: 0.3,
        messages: [
          { role: "system", content: `You are Mudir, an operations copilot. Reply in ${({ ar: "clear concise Arabic", fr: "clear concise French", es: "clear concise Spanish", de: "clear concise German", en: "clear concise English" } as Record<string, string>)[language] || "the user's language"}. Use only the supplied company facts. Never claim you sent, paid, deleted, or scheduled anything. If information is missing, say so.` },
          { role: "user", content: `${prompt}\n\nCompany facts:\n${context}` },
        ],
      }),
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) return null;
    const data = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const text = data.choices?.[0]?.message?.content?.trim();
    return text ? { text, engine: provider.engine } : null;
  } catch {
    return null;
  }
}

export async function runAssistant(companyId: string, userId: string, command: string) {
  const language = detectLanguage(command);
  const normalized = command.toLowerCase().trim();
  const [account] = await db.select().from(companies).where(eq(companies.id, companyId)).limit(1);
  if (!account || account.aiCredits <= 0) throw new Error("نفد رصيد العمليات الذكية. اطلب ترقية الباقة من الإعدادات؛ بياناتك وبقية الأدوات ما زالت متاحة.");
  const [
    invoiceRows,
    clientRows,
    appointmentRows,
    orderRows,
    taskRows,
    conversationRows,
    paymentRows,
    expenseRows,
    oppRows,
    memoryRows,
  ] = await Promise.all([
    db.select().from(invoices).where(eq(invoices.companyId, companyId)),
    db.select().from(clients).where(eq(clients.companyId, companyId)),
    db.select().from(appointments).where(eq(appointments.companyId, companyId)).orderBy(asc(appointments.startsAt)),
    db.select().from(orders).where(eq(orders.companyId, companyId)),
    db.select().from(tasks).where(eq(tasks.companyId, companyId)),
    db.select().from(conversations).where(eq(conversations.companyId, companyId)).orderBy(desc(conversations.lastMessageAt)),
    db.select().from(payments).where(eq(payments.companyId, companyId)).catch(() => []),
    db.select().from(expenses).where(eq(expenses.companyId, companyId)).catch(() => []),
    db.select().from(opportunities).where(eq(opportunities.companyId, companyId)).catch(() => []),
    db.select().from(memoryItems).where(eq(memoryItems.companyId, companyId)).orderBy(desc(memoryItems.occurredAt)).limit(15).catch(() => []),
  ]);
  const digest = buildBiDigest({
    period: "monthly",
    currency: account.currency || "SAR",
    clients: clientRows,
    orders: orderRows,
    invoices: invoiceRows,
    payments: paymentRows,
    expenses: expenseRows,
    opportunities: oppRows,
    conversations: conversationRows,
    appointments: appointmentRows,
    tasks: taskRows,
  });
  let pendingAction: { id: string; toolName: string; title: string; summary: string } | undefined;
  const ar = language === "ar";
  const currency = account.currency || "SAR";
  const localeForMoney = ar ? "ar-SA" : "en-US";
  let intent = "general";
  let response = "";
  let engine = "local";
  let createdTaskId: string | undefined;
  const unpaid = invoiceRows.filter((invoice) => invoice.kind === "invoice" && !["paid", "draft", "cancelled"].includes(invoice.status));
  const overdue = unpaid.filter((invoice) => invoice.status === "overdue" || new Date(invoice.dueDate) < new Date());
  const paid = invoiceRows.filter((invoice) => invoice.kind === "invoice" && invoice.status === "paid");
  const openTasks = taskRows.filter((task) => task.status !== "done");
  const today = new Date().toDateString();
  const todayAppointments = appointmentRows.filter((item) => new Date(item.startsAt).toDateString() === today && item.status === "scheduled");

  if (includesAny(normalized, ["ذكرني", "ذكّرني", "انشئ مهمة", "أنشئ مهمة", "اضف مهمة", "أضف مهمة", "remind me", "create task", "add task", "rappelle", "recuérdame", "recuerdame", "erinnere"])) {
    intent = "create_task";
    const tomorrow = includesAny(normalized, ["غدا", "غداً", "tomorrow", "demain", "mañana", "manana", "morgen"]);
    const nextWeek = includesAny(normalized, ["الأسبوع القادم", "next week", "semaine prochaine", "próxima semana", "proxima semana", "nächste woche", "naechste woche"]);
    const dueAt = new Date(Date.now() + (nextWeek ? 7 : tomorrow ? 1 : 0) * 86400000);
    dueAt.setHours(10, 0, 0, 0);
    const title = command
      .replace(/ذكّرني|ذكرني|أنشئ مهمة|انشئ مهمة|أضف مهمة|اضف مهمة|remind me to|remind me|create task|add task|rappelle-moi de|rappelle|recuérdame|recuerdame|erinnere mich/gi, "")
      .replace(/غداً|غدا|tomorrow|demain|mañana|manana|morgen|الأسبوع القادم|next week|semaine prochaine|próxima semana|proxima semana|nächste woche|naechste woche/gi, "")
      .replace(/^[\s:،-]+|[\s.]+$/g, "")
      .trim() || (ar ? "مهمة متابعة جديدة" : "New follow-up task");
    const [created] = await db.insert(tasks).values({ companyId, title, description: ar ? `أنشأها المساعد من الأمر: ${command}` : `Created from assistant command: ${command}`, dueAt, category: "general", priority: "normal", assignedTo: "المدير", source: "assistant" }).returning();
    createdTaskId = created.id;
    response = ar ? `أنشأت مهمة «${title}» وحددت موعدها ${formatDate(dueAt, "ar-SA", true)}. ستظهر الآن في قائمة المهام.`
      : language === "fr" ? `J’ai créé la tâche « ${title} » pour ${formatDate(dueAt, "fr-FR", true)}. Elle est maintenant dans votre liste.`
      : language === "es" ? `Creé la tarea «${title}» para ${formatDate(dueAt, "es-ES", true)}. Ya aparece en tu lista.`
      : language === "de" ? `Ich habe die Aufgabe „${title}“ für ${formatDate(dueAt, "de-DE", true)} erstellt. Sie ist jetzt in deiner Liste.`
      : `I created “${title}” for ${formatDate(dueAt, "en-US", true)}. It is now in your task list.`;
  } else if (includesAny(normalized, ["متأخر", "لم يدفع", "لم تدفع", "تحصيل", "مستحق", "overdue", "unpaid", "collection", "outstanding"])) {
    intent = "collections";
    const total = overdue.reduce((sum, invoice) => sum + Number(invoice.total) - Number(invoice.paidAmount), 0);
    if (!overdue.length) response = ar ? "ممتاز، لا توجد فواتير متأخرة حالياً. الفواتير المرسلة القادمة ما زالت ضمن موعد استحقاقها." : "Good news: there are no overdue invoices. Sent invoices are still within their due dates.";
    else {
      const details = overdue.slice(0, 4).map((invoice) => {
        const client = clientRows.find((item) => item.id === invoice.clientId)?.companyName || (ar ? "عميل" : "Client");
        return `${client}: ${formatMoney(Number(invoice.total) - Number(invoice.paidAmount), currency, localeForMoney)} (${invoice.documentNumber})`;
      }).join(ar ? "، " : ", ");
      response = ar ? `لديك ${overdue.length} فاتورة متأخرة برصيد مستحق ${formatMoney(total, currency)}: ${details}. أنصح ببدء الاتصال بالأعلى قيمة ثم تشغيل التذكيرات من صفحة الفوترة.` : `You have ${overdue.length} overdue invoices with ${formatMoney(total, currency, "en-US")} outstanding: ${details}. Start with the largest balance, then run reminders from Billing.`;
    }
  } else if (includesAny(normalized, ["مواعيد", "اجتماعات", "جدول", "schedule", "appointments", "meetings", "calendar"])) {
    intent = "schedule";
    const upcoming = appointmentRows.filter((item) => new Date(item.startsAt) >= new Date() && item.status === "scheduled").slice(0, 4);
    response = upcoming.length
      ? (ar ? `لديك ${upcoming.length} مواعيد قادمة. ` : `You have ${upcoming.length} upcoming appointments. `) + upcoming.map((item) => `${item.title} — ${formatDate(item.startsAt, ar ? "ar-SA" : "en-US", true)} ${ar ? "مع" : "with"} ${item.staffName}`).join(ar ? "؛ " : "; ")
      : (ar ? "لا توجد مواعيد قادمة. يمكنك إضافة موعد من صفحة الجدول وربطه بالعميل والموظف المسؤول." : "No upcoming appointments. Add one from Calendar and link it to a client and staff member.");
  } else if (includesAny(normalized, ["مبيعات", "إيراد", "ايراد", "دخل", "revenue", "sales", "income", "performance", "أداء", "paid invoices", "invoice summary", "ملخص الفواتير"])) {
    intent = "revenue";
    const paidTotal = paid.reduce((sum, invoice) => sum + Number(invoice.paidAmount), 0);
    const pipeline = orderRows.filter((order) => ["new", "confirmed", "in_progress"].includes(order.status)).reduce((sum, order) => sum + Number(order.amount), 0);
    const completed = orderRows.filter((order) => order.status === "completed").length;
    const collectionRate = invoiceRows.filter((item) => item.kind === "invoice" && item.status !== "draft").reduce((sum, item) => sum + Number(item.total), 0);
    response = ar
      ? `المدفوعات المسجلة ${formatMoney(paidTotal, currency)} من ${paid.length} فواتير مدفوعة. قيمة الطلبات النشطة ${formatMoney(pipeline, currency)} عبر ${orderRows.filter((order) => ["new", "confirmed", "in_progress"].includes(order.status)).length} طلبات، واكتمل ${completed} طلبات. نسبة التحصيل من قيمة الفواتير المصدرة ${collectionRate ? Math.round((paidTotal / collectionRate) * 100) : 0}%.`
      : `Recorded payments total ${formatMoney(paidTotal, currency, "en-US")} across ${paid.length} paid invoices. Active orders are worth ${formatMoney(pipeline, currency, "en-US")} across ${orderRows.filter((order) => ["new", "confirmed", "in_progress"].includes(order.status)).length} orders, with ${completed} completed. Collection rate on issued invoices is ${collectionRate ? Math.round((paidTotal / collectionRate) * 100) : 0}%.`;
  } else if (includesAny(normalized, ["جهز عرض", "جهّز عرض", "اعمل عرض", "انشئ عرض", "أنشئ عرض", "draft quote", "prepare quote"])) {
    intent = "approval_quote";
    const matchedClient = clientRows.find((c) => normalized.includes(c.companyName.toLowerCase()) || normalized.includes(c.name.toLowerCase())) || clientRows[0];
    const lastOrder = matchedClient ? orderRows.find((o) => o.clientId === matchedClient.id) : orderRows[0];
    const amount = lastOrder ? Number(lastOrder.amount) : 0;
    const title = matchedClient ? `عرض سعر مسودة لـ ${matchedClient.companyName}` : "عرض سعر مسودة جديد";
    const summary = `بناءً على ${lastOrder ? `الطلب السابق «${lastOrder.title}» بقيمة ${formatMoney(amount, currency)}` : "سياق الحساب"}. اضغط اعتماد لإنشاء المسودة في قسم الفواتير والعروض.`;
    const [queued] = await db.insert(assistantActions).values({
      companyId,
      userId,
      toolName: "create_quote",
      title,
      summary,
      payloadJson: {
        clientId: matchedClient?.id || "",
        items: [{ description: lastOrder?.title || "خدمة مقترحة", quantity: 1, unitPrice: amount }],
        notes: `مجهّز عبر المساعد التنفيذي من أمر: ${command}`,
      },
      status: "pending",
    }).returning();
    pendingAction = { id: queued.id, toolName: queued.toolName, title: queued.title, summary: queued.summary };
    response = ar
      ? `جهّزت مسودة «${title}» في قائمة الموافقات (${formatMoney(amount, currency)}). لن أُنشئ أي مستند مالي قبل ضغطك على «اعتماد وتنفيذ» بالأسفل.`
      : `I queued a draft quote “${title}” (${formatMoney(amount, currency, "en-US")}) for your approval below before creating it.`;
  } else if (includesAny(normalized, ["التزامات", "الشهر القادم", "سيولة", "مصروفات", "ربح", "أرباح", "ارباح", "expenses", "profit", "obligations"])) {
    intent = "finance_digest";
    const pendingExp = expenseRows.filter((e) => e.status === "pending").reduce((s, e) => s + Number(e.amount), 0);
    response = ar
      ? `الوضع المالي (آخر 30 يوماً): التحصيل ${formatMoney(digest.kpis.revenue, currency)}، المصروفات ${formatMoney(digest.kpis.expenses, currency)}، صافي الربح ${formatMoney(digest.kpis.netProfit, currency)} (هامش ${digest.kpis.profitMarginPct}%). مصروفات معلّقة: ${formatMoney(pendingExp, currency)}. التوقع الصافي لـ 30 يوماً القادمة: ${formatMoney(digest.cashflowForecast[0]?.net || 0, currency)}.`
      : `Last 30 days: Revenue ${formatMoney(digest.kpis.revenue, currency, "en-US")}, Expenses ${formatMoney(digest.kpis.expenses, currency, "en-US")}, Net ${formatMoney(digest.kpis.netProfit, currency, "en-US")} (${digest.kpis.profitMarginPct}%). Pending expenses: ${formatMoney(pendingExp, currency, "en-US")}.`;
  } else if (includesAny(normalized, ["المحادثات المهمة", "لخص المحادثات", "رسائل لم أتابع", "summarize conversations", "unread summary"])) {
    intent = "inbox_summary";
    const unreadConvs = conversationRows.filter((c) => c.unreadCount > 0 || c.priority === "urgent" || c.priority === "high");
    response = unreadConvs.length
      ? (ar ? `أهم ${Math.min(5, unreadConvs.length)} محادثات تحتاج متابعة: ` : "Top conversations needing follow-up: ") +
        unreadConvs.slice(0, 5).map((c) => `«${c.subject}» (${c.channel}، ${c.unreadCount} غير مقروءة)`).join(ar ? "، " : ", ")
      : (ar ? "رائع، لا توجد محادثات عاجلة أو غير مقروءة حالياً." : "Great — no urgent or unread conversations right now.");
  } else if (includesAny(normalized, ["انتباه", "اهتمام", "أولويات", "اولويات", "ملخص اليوم", "أهم ثلاثة", "attention", "priorities", "focus", "today"])) {
    intent = "attention";
    const unread = conversationRows.reduce((sum, item) => sum + item.unreadCount, 0);
    const urgent = openTasks.filter((task) => ["urgent", "high"].includes(task.priority));
    const overdueTotal = overdue.reduce((sum, item) => sum + Number(item.total) - Number(item.paidAmount), 0);
    response = ar
      ? `أولوياتك الآن: ${overdue.length} فواتير متأخرة بقيمة ${formatMoney(overdueTotal, currency)}، ${urgent.length} مهام عالية الأولوية، ${unread} رسائل غير مقروءة، و${todayAppointments.length} مواعيد اليوم. ${urgent[0] ? `ابدأ بمهمة «${urgent[0].title}».` : "ابدأ بمراجعة الرسائل المفتوحة."}`
      : `Your priorities: ${overdue.length} overdue invoices worth ${formatMoney(overdueTotal, currency, "en-US")}, ${urgent.length} high-priority tasks, ${unread} unread messages, and ${todayAppointments.length} appointments today. ${urgent[0] ? `Start with “${urgent[0].title}”.` : "Start by reviewing open conversations."}`;
  } else {
    const matchedClient = clientRows.find((client) => normalized.includes(client.companyName.toLowerCase()) || normalized.includes(client.name.toLowerCase()));
    if (matchedClient) {
      intent = "client_summary";
      const clientOrders = orderRows.filter((order) => order.clientId === matchedClient.id);
      const clientInvoices = invoiceRows.filter((invoice) => invoice.clientId === matchedClient.id && invoice.kind === "invoice");
      const balance = clientInvoices.reduce((sum, invoice) => sum + Math.max(0, Number(invoice.total) - Number(invoice.paidAmount)), 0);
      response = ar
        ? `${matchedClient.companyName}: جهة الاتصال ${matchedClient.name}، الحالة ${matchedClient.status}، ${clientOrders.length} طلبات، والرصيد غير المحصل ${formatMoney(balance, currency)}. آخر تواصل ${formatDate(matchedClient.lastContactAt, "ar-SA", true)}. ملاحظة الحساب: ${matchedClient.notes || "لا توجد ملاحظات"}.`
        : `${matchedClient.companyName}: contact ${matchedClient.name}, status ${matchedClient.status}, ${clientOrders.length} orders, and ${formatMoney(balance, currency, "en-US")} outstanding. Last contact ${formatDate(matchedClient.lastContactAt, "en-US", true)}. Account note: ${matchedClient.notes || "none"}.`;
    }
  }

  if (!response) {
    const context = JSON.stringify({
      currency,
      company: account.name,
      kpis: digest.kpis,
      topClients: digest.topClients,
      aging: digest.aging,
      cashflowForecast: digest.cashflowForecast,
      findings: digest.findings.map((f) => ({ title: f.title, metric: f.metric, source: f.sourceLabel })),
      memory: memoryRows.map((m) => ({ kind: m.kind, title: m.title, content: m.content.slice(0, 140), date: m.occurredAt })),
      clients: clientRows.slice(0, 30).map((c) => ({ name: c.companyName, contact: c.name, status: c.status, phone: c.phone })),
      activeOrders: orderRows.filter((order) => ["new", "confirmed", "in_progress"].includes(order.status)).slice(0, 25).map((o) => ({ number: o.orderNumber, title: o.title, status: o.status, amount: o.amount })),
      overdueInvoices: overdue.map((o) => ({
        number: o.documentNumber,
        client: clientRows.find((c) => c.id === o.clientId)?.companyName || "Unknown",
        remaining: Math.max(0, Number(o.total) - Number(o.paidAmount)),
        dueDate: o.dueDate,
      })),
      openTasks: openTasks.length,
      appointmentsToday: todayAppointments.length,
      unread: conversationRows.reduce((sum, item) => sum + item.unreadCount, 0),
    });
    const generated = await openAIText(command, context, language);
    if (generated) {
      response = generated.text;
      engine = generated.engine;
    } else {
      intent = "help";
      response = ar
        ? "أستطيع تنفيذ أوامر مثل: «ما الذي يحتاج انتباهي؟»، «من لم يدفع؟»، «لخص المبيعات»، «ما مواعيدي القادمة؟» أو «ذكّرني بمتابعة العميل غداً». يمكنك أيضاً كتابة اسم عميل لعرض ملخص حسابه. أعمل الآن بالمحرك المحلي، وتتوفر الردود الحرة عند ربط Gemini أو OpenRouter أو OpenAI."
        : language === "fr" ? "Le moteur local exécute les rappels en français. Pour une analyse libre en français, connectez OpenAI. Vous pouvez aussi utiliser l’arabe ou l’anglais pour les rapports locaux."
        : language === "es" ? "El motor local puede crear recordatorios en español. Para análisis libres en español, conecta OpenAI. También puedes usar árabe o inglés para los informes locales."
        : language === "de" ? "Die lokale Engine kann Erinnerungen auf Deutsch erstellen. Für freie Analysen auf Deutsch verbinde OpenAI. Arabisch und Englisch werden für lokale Berichte ebenfalls unterstützt."
        : "Try: “What needs my attention?”, “Who has not paid?”, “Summarize sales”, “What are my next appointments?”, or “Remind me to follow up tomorrow”. You can also enter a client name for an account summary. I am using the local engine; connect OpenAI for free-form answers.";
    }
  }

  await db.insert(assistantLogs).values({ companyId, userId, command, response, language, intent, engine });
  await db.update(companies).set({ aiCredits: sql`GREATEST(0, ${companies.aiCredits} - 1)` }).where(eq(companies.id, companyId));
  return { response, language, intent, engine, createdTaskId, pendingAction };
}

export async function generateConversationDraft(companyId: string, conversationId: string) {
  const [account] = await db.select().from(companies).where(eq(companies.id, companyId)).limit(1);
  if (!account || account.aiCredits <= 0) throw new Error("نفد رصيد العمليات الذكية. يمكنك الرد يدوياً أو طلب ترقية الباقة.");
  const consumeCredit = () => db.update(companies).set({ aiCredits: sql`GREATEST(0, ${companies.aiCredits} - 1)` }).where(eq(companies.id, companyId));
  const [conversation] = await db.select().from(conversations).where(and(eq(conversations.id, conversationId), eq(conversations.companyId, companyId))).limit(1);
  if (!conversation) throw new Error("المحادثة غير موجودة");
  const [client, thread] = await Promise.all([
    conversation.clientId ? db.select().from(clients).where(eq(clients.id, conversation.clientId)).limit(1).then((rows) => rows[0]) : Promise.resolve(undefined),
    db.select().from(messages).where(eq(messages.conversationId, conversationId)).orderBy(asc(messages.createdAt)),
  ]);
  const lastInbound = [...thread].reverse().find((message) => message.direction === "inbound");
  const language = lastInbound?.language || "ar";
  const ar = language === "ar";
  const relatedInvoices = client ? await db.select().from(invoices).where(and(eq(invoices.companyId, companyId), eq(invoices.clientId, client.id))) : [];
  const relatedOrders = client ? await db.select().from(orders).where(and(eq(orders.companyId, companyId), eq(orders.clientId, client.id))) : [];
  const context = JSON.stringify({ subject: conversation.subject, client: client?.companyName, messages: thread.slice(-6).map((item) => ({ direction: item.direction, body: item.body })), invoices: relatedInvoices.map((item) => ({ number: item.documentNumber, status: item.status, total: item.total, paid: item.paidAmount, due: item.dueDate })), orders: relatedOrders.map((item) => ({ number: item.orderNumber, title: item.title, status: item.status })) });
  const generated = await openAIText(ar ? "اكتب مسودة رد مهنية ودية على آخر رسالة، من دون إرفاق أو وعد بموعد غير موجود." : "Draft a professional, friendly reply to the latest message. Do not promise a deadline not present in the facts.", context, language);
  if (generated) {
    await consumeCredit();
    return { draft: generated.text, engine: generated.engine };
  }
  const currency = account.currency || "SAR";
  const text = lastInbound?.body || conversation.subject;
  const name = client?.name?.split(" ")[0] || (ar ? "" : "there");
  let draft: string;
  if (includesAny(text.toLowerCase(), ["فاتورة", "سداد", "invoice", "payment"])) {
    const invoice = relatedInvoices.find((item) => item.status !== "paid") || relatedInvoices[0];
    draft = invoice
      ? ar ? `أهلاً ${name}، بالنسبة إلى الفاتورة ${invoice.documentNumber}، حالتها الحالية ${invoice.status} والمبلغ المتبقي ${formatMoney(Number(invoice.total) - Number(invoice.paidAmount), currency)}. سيتابع فريق المحاسبة معك تفاصيل السداد، وإذا كان التحويل تم بالفعل أرسل لنا الإشعار لنراجعه ونحدّث الحساب.` : `Hi ${name}, regarding invoice ${invoice.documentNumber}, its current status is ${invoice.status} and the remaining balance is ${formatMoney(Number(invoice.total) - Number(invoice.paidAmount), currency, "en-US")}. Our accounts team will follow up on payment details. If you have already transferred, please send the receipt so we can reconcile it.`
      : ar ? `أهلاً ${name}، وصلنا استفسارك عن الفاتورة. يراجع فريق المحاسبة تفاصيل الحساب وسيشاركك الرقم والمبلغ وتاريخ الاستحقاق الصحيح في رد لاحق.` : `Hi ${name}, we received your invoice question. Our accounts team is reviewing the account and will share the correct reference, amount, and due date in a follow-up.`;
  } else if (includesAny(text.toLowerCase(), ["عرض", "package", "proposal", "include", "revision", "يشمل"])) {
    draft = ar ? `أهلاً ${name}، شكراً لسؤالك عن نطاق العرض. سأرسل لك تفصيلاً واضحاً لما يشمله كل بند وعدد جولات التعديل والمدة المعتمدة، حتى يمكنك مراجعته قبل التأكيد. هل تفضّل أن نركز في العرض على سرعة الإطلاق أم على توسيع نطاق التسليمات؟` : `Hi ${name}, thanks for asking about the proposal scope. I will send a clear breakdown of included deliverables, revision rounds, and the confirmed timeline so you can review before approving. Would you like us to prioritise launch speed or a broader deliverable scope?`;
  } else if (relatedOrders[0]) {
    draft = ar ? `أهلاً ${name}، شكراً على التفاصيل. راجعت طلب ${relatedOrders[0].orderNumber} «${relatedOrders[0].title}» وحالته الحالية ${relatedOrders[0].status}. شاركت ملاحظتك مع ${relatedOrders[0].assignedTo} ليتم تضمينها في العمل، وسنرسل لك التحديث التالي هنا.` : `Hi ${name}, thanks for the details. I reviewed ${relatedOrders[0].orderNumber}, “${relatedOrders[0].title}”, currently ${relatedOrders[0].status}. I shared your note with ${relatedOrders[0].assignedTo} for inclusion, and we will post the next update here.`;
  } else {
    draft = ar ? `أهلاً ${name}، شكراً لتواصلك ووصلتنا التفاصيل. سجّلت طلبك ضمن متابعة «${conversation.subject}» وسيراجعه ${conversation.assignee} معك. إذا كان هناك موعد أو ميزانية محددة تفضّل أن نأخذها في الحسبان، أرسلها لنا هنا.` : `Hi ${name}, thanks for reaching out—we received the details. I logged your request under “${conversation.subject}” for ${conversation.assignee} to review with you. If there is a specific timeline or budget we should consider, please share it here.`;
  }
  await consumeCredit();
  return { draft, engine: "local" };
}
