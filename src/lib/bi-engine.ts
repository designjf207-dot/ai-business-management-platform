import type {
  Expense,
  Opportunity,
  Payment,
} from "@/db/schema";
import type {
  Appointment,
  Client,
  Conversation,
  Invoice,
  Order,
  Task,
} from "@/lib/types";

export type ConfidenceLevel = "high" | "medium" | "estimated";

export type BiFinding = {
  id: string;
  title: string;
  metric: string;
  explanation: string;
  sourceLabel: string;
  sourceHref: string;
  confidence: ConfidenceLevel;
  tone: "good" | "warn" | "danger" | "info";
};

export type RadarAlert = {
  id: string;
  kind:
    | "churn_risk"
    | "payment_delay"
    | "delivery_risk"
    | "revenue_drop"
    | "expense_spike"
    | "workload_pressure"
    | "opportunity";
  title: string;
  evidence: string;
  probability: number; // 0-100
  impactValue: number;
  impactLabel: string;
  suggestedAction: string;
  href: string;
  confidence: ConfidenceLevel;
};

export type BiDigest = {
  period: "daily" | "weekly" | "monthly";
  generatedAt: string;
  currency: string;
  headline: string;
  kpis: {
    revenue: number;
    previousRevenue: number;
    revenueDeltaPct: number;
    expenses: number;
    netProfit: number;
    profitMarginPct: number;
    outstanding: number;
    overdueTotal: number;
    overdueCount: number;
    collectionRatePct: number;
    pipelineWeighted: number;
    activeOrdersCount: number;
    unreadMessages: number;
    atRiskClientsCount: number;
  };
  aging: Array<{ label: string; amount: number; count: number }>;
  cashflowForecast: Array<{ window: string; expectedIn: number; expectedOut: number; net: number }>;
  topClients: Array<{ id: string; name: string; revenue: number; outstanding: number; sharePct: number }>;
  findings: BiFinding[];
  radar: RadarAlert[];
  priorities: Array<{ title: string; reason: string; href: string; impact: "high" | "medium" }>;
};

export function buildBiDigest(params: {
  period?: "daily" | "weekly" | "monthly";
  currency: string;
  clients: Client[];
  orders: Order[];
  invoices: Invoice[];
  payments: Payment[];
  expenses: Expense[];
  opportunities: Opportunity[];
  conversations: Conversation[];
  appointments: Appointment[];
  tasks: Task[];
  now?: number;
}): BiDigest {
  const period = params.period ?? "monthly";
  const now = params.now ?? Date.now();
  const windowDays = period === "daily" ? 1 : period === "weekly" ? 7 : 30;
  const periodMs = windowDays * 86400000;
  const curStart = now - periodMs;
  const prevStart = now - periodMs * 2;

  const onlyInvoices = params.invoices.filter((i) => i.kind === "invoice" && i.status !== "cancelled");
  const activeInvoices = onlyInvoices.filter((i) => i.status !== "draft");

  // Revenue from actual payments ledger if available, else invoice paidAmount
  const paymentRows = params.payments;
  const inWindow = (d: Date | string, from: number, to: number) => {
    const t = new Date(d).getTime();
    return t >= from && t <= to;
  };

  const revenue =
    paymentRows.length > 0
      ? paymentRows
          .filter((p) => inWindow(p.paidAt, curStart, now))
          .reduce((s, p) => s + Number(p.amount), 0)
      : activeInvoices
          .filter((i) => inWindow(i.issueDate, curStart, now))
          .reduce((s, i) => s + Number(i.paidAmount), 0);

  const previousRevenue =
    paymentRows.length > 0
      ? paymentRows
          .filter((p) => inWindow(p.paidAt, prevStart, curStart))
          .reduce((s, p) => s + Number(p.amount), 0)
      : activeInvoices
          .filter((i) => inWindow(i.issueDate, prevStart, curStart))
          .reduce((s, i) => s + Number(i.paidAmount), 0);

  const totalCollectedAll =
    paymentRows.length > 0
      ? paymentRows.reduce((s, p) => s + Number(p.amount), 0)
      : activeInvoices.reduce((s, i) => s + Number(i.paidAmount), 0);

  const totalBilledAll = activeInvoices.reduce((s, i) => s + Number(i.total), 0);
  const collectionRatePct = totalBilledAll > 0 ? Math.round((totalCollectedAll / totalBilledAll) * 100) : 0;

  const revenueDeltaPct =
    previousRevenue > 0
      ? Math.round(((revenue - previousRevenue) / previousRevenue) * 100)
      : revenue > 0
        ? 100
        : 0;

  const periodExpenses = params.expenses
    .filter((e) => inWindow(e.incurredAt, curStart, now))
    .reduce((s, e) => s + Number(e.amount) + Number(e.taxAmount || 0), 0);
  const prevExpenses = params.expenses
    .filter((e) => inWindow(e.incurredAt, prevStart, curStart))
    .reduce((s, e) => s + Number(e.amount) + Number(e.taxAmount || 0), 0);

  const netProfit = revenue - periodExpenses;
  const profitMarginPct = revenue > 0 ? Math.round((netProfit / revenue) * 100) : 0;

  const unpaidInvoices = activeInvoices.filter((i) => i.status !== "paid");
  const outstanding = unpaidInvoices.reduce(
    (s, i) => s + Math.max(0, Number(i.total) - Number(i.paidAmount)),
    0,
  );
  const overdueInvoices = unpaidInvoices.filter(
    (i) => i.status === "overdue" || new Date(i.dueDate).getTime() < now,
  );
  const overdueTotal = overdueInvoices.reduce(
    (s, i) => s + Math.max(0, Number(i.total) - Number(i.paidAmount)),
    0,
  );

  // Aging buckets
  const buckets = [
    { label: "غير مستحقة بعد", min: -99999, max: 0, amount: 0, count: 0 },
    { label: "1–14 يوم تأخير", min: 1, max: 14, amount: 0, count: 0 },
    { label: "15–30 يوم تأخير", min: 15, max: 30, amount: 0, count: 0 },
    { label: "أكثر من 30 يوماً", min: 31, max: 99999, amount: 0, count: 0 },
  ];
  for (const inv of unpaidInvoices) {
    const balance = Math.max(0, Number(inv.total) - Number(inv.paidAmount));
    if (balance <= 0) continue;
    const daysLate = Math.floor((now - new Date(inv.dueDate).getTime()) / 86400000);
    const bucket = buckets.find((b) => daysLate >= b.min && daysLate <= b.max) || buckets[0];
    bucket.amount += balance;
    bucket.count += 1;
  }

  // Cashflow forecast (30 / 60 / 90 days)
  const monthlyExpenseRunRate =
    params.expenses.length > 0
      ? params.expenses
          .filter((e) => inWindow(e.incurredAt, now - 30 * 86400000, now))
          .reduce((s, e) => s + Number(e.amount) + Number(e.taxAmount || 0), 0)
      : 0;
  const openOpps = params.opportunities.filter((o) => !["won", "lost"].includes(o.stage));
  const pipelineWeighted = openOpps.reduce(
    (s, o) => s + Number(o.value) * (Math.min(100, Math.max(0, o.probability)) / 100),
    0,
  );

  const dueIn = (fromDays: number, toDays: number) =>
    unpaidInvoices
      .filter((i) => {
        const days = Math.floor((new Date(i.dueDate).getTime() - now) / 86400000);
        return days >= fromDays && days < toDays;
      })
      .reduce((s, i) => s + Math.max(0, Number(i.total) - Number(i.paidAmount)), 0);

  const cashflowForecast = [
    {
      window: "خلال 30 يوماً",
      expectedIn: Math.round(dueIn(-9999, 30) * 0.8 + pipelineWeighted * 0.25),
      expectedOut: Math.round(monthlyExpenseRunRate),
    },
    {
      window: "31–60 يوماً",
      expectedIn: Math.round(dueIn(30, 60) * 0.85 + pipelineWeighted * 0.35),
      expectedOut: Math.round(monthlyExpenseRunRate),
    },
    {
      window: "61–90 يوماً",
      expectedIn: Math.round(dueIn(60, 90) * 0.85 + pipelineWeighted * 0.4),
      expectedOut: Math.round(monthlyExpenseRunRate),
    },
  ].map((row) => ({ ...row, net: row.expectedIn - row.expectedOut }));

  // Top clients by billed/paid value
  const clientMap = new Map<string, { id: string; name: string; revenue: number; outstanding: number }>();
  for (const c of params.clients) {
    clientMap.set(c.id, { id: c.id, name: c.companyName, revenue: 0, outstanding: 0 });
  }
  for (const inv of activeInvoices) {
    if (!inv.clientId) continue;
    const entry = clientMap.get(inv.clientId);
    if (!entry) continue;
    entry.revenue += Number(inv.paidAmount);
    if (inv.status !== "paid") {
      entry.outstanding += Math.max(0, Number(inv.total) - Number(inv.paidAmount));
    }
  }
  const topClients = [...clientMap.values()]
    .filter((c) => c.revenue > 0 || c.outstanding > 0)
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 5)
    .map((c) => ({
      ...c,
      sharePct: totalCollectedAll > 0 ? Math.round((c.revenue / totalCollectedAll) * 100) : 0,
    }));

  const activeOrders = params.orders.filter((o) => ["new", "confirmed", "in_progress"].includes(o.status));
  const lateOrders = activeOrders.filter((o) => o.dueDate && new Date(o.dueDate).getTime() < now);
  const unreadMessages = params.conversations.reduce((s, c) => s + c.unreadCount, 0);
  const silentClients = params.clients.filter(
    (c) => (now - new Date(c.lastContactAt).getTime()) / 86400000 >= 14,
  );
  const openTasks = params.tasks.filter((t) => t.status !== "done");
  const overdueTasks = openTasks.filter((t) => new Date(t.dueAt).getTime() < now);

  // BI Findings (always tied to real source + confidence)
  const findings: BiFinding[] = [];
  if (previousRevenue > 0 || revenue > 0) {
    findings.push({
      id: "rev-trend",
      title: revenueDeltaPct >= 0 ? "اتجاه التحصيل إيجابي" : "تراجع التحصيل مقارنة بالفترة السابقة",
      metric: `${revenueDeltaPct >= 0 ? "+" : ""}${revenueDeltaPct}%`,
      explanation: `تحصيل الفترة الحالية ${Math.round(revenue).toLocaleString("en-US")} مقابل ${Math.round(previousRevenue).toLocaleString("en-US")} ${params.currency} في الفترة المماثلة.`,
      sourceLabel: paymentRows.length > 0 ? "دفتر المدفوعات الفعلي" : "الفواتير المدفوعة",
      sourceHref: "/dashboard/finance",
      confidence: paymentRows.length > 0 ? "high" : "medium",
      tone: revenueDeltaPct >= 0 ? "good" : "warn",
    });
  }
  if (topClients[0] && topClients[0].sharePct >= 35) {
    findings.push({
      id: "concentration",
      title: "تركّز إيراد مرتفع لدى عميل واحد",
      metric: `${topClients[0].sharePct}%`,
      explanation: `العميل «${topClients[0].name}» يمثّل ${topClients[0].sharePct}% من إجمالي التحصيل. يُنصح بتنويع محفظة العملاء وتوثيق علاقته.`,
      sourceLabel: `ملف ${topClients[0].name}`,
      sourceHref: `/dashboard/clients/${topClients[0].id}`,
      confidence: "high",
      tone: "warn",
    });
  }
  if (overdueInvoices.length > 0) {
    findings.push({
      id: "overdue",
      title: "مبالغ متأخرة تؤثر على السيولة",
      metric: `${Math.round(overdueTotal).toLocaleString("en-US")} ${params.currency}`,
      explanation: `توجد ${overdueInvoices.length} فواتير تجاوزت تاريخ الاستحقاق من أصل ${unpaidInvoices.length} فواتير غير مدفوعة.`,
      sourceLabel: "الفواتير والعروض",
      sourceHref: "/dashboard/billing",
      confidence: "high",
      tone: "danger",
    });
  }
  if (params.expenses.length > 0) {
    findings.push({
      id: "margin",
      title: netProfit >= 0 ? "هامش صافي الربح للفترة" : "المصروفات تفوق التحصيل في هذه الفترة",
      metric: `${profitMarginPct}%`,
      explanation: `صافي الربح ${Math.round(netProfit).toLocaleString("en-US")} ${params.currency} بعد خصم مصروفات بقيمة ${Math.round(periodExpenses).toLocaleString("en-US")}.`,
      sourceLabel: "دفتر المدفوعات والمصروفات",
      sourceHref: "/dashboard/finance",
      confidence: "high",
      tone: netProfit >= 0 ? "good" : "danger",
    });
  }

  // Predictive Business Radar
  const radar: RadarAlert[] = [];
  if (overdueInvoices.length > 0) {
    radar.push({
      id: "radar-payment-delay",
      kind: "payment_delay",
      title: `خطر تأخر سيولة (${overdueInvoices.length} فواتير)`,
      evidence: `تراكم مستحقات متأخرة بقيمة ${Math.round(overdueTotal).toLocaleString("en-US")} ${params.currency}، منها ${buckets[3].count} متأخرة لأكثر من 30 يوماً.`,
      probability: Math.min(95, 55 + overdueInvoices.length * 10),
      impactValue: Math.round(overdueTotal),
      impactLabel: `${Math.round(overdueTotal).toLocaleString("en-US")} ${params.currency}`,
      suggestedAction: "ابدأ بأعلى 3 فواتير وأرسل تذكيراً لطيفاً عبر واتساب أو البريد.",
      href: "/dashboard/billing",
      confidence: "high",
    });
  }
  if (silentClients.length > 0) {
    radar.push({
      id: "radar-churn",
      kind: "churn_risk",
      title: `${silentClients.length} عملاء معرّضون للانقطاع`,
      evidence: `لم يُسجَّل تواصل معهم منذ أكثر من 14 يوماً (أبرزهم: ${silentClients[0].companyName}).`,
      probability: Math.min(88, 45 + silentClients.length * 6),
      impactValue: silentClients.reduce((s, c) => s + Number(c.lifetimeValue || 0), 0),
      impactLabel: `${silentClients.length} حسابات`,
      suggestedAction: "افتح ملف العميل وأرسل متابعة سريعة أو عرض إعادة تنشيط.",
      href: `/dashboard/clients/${silentClients[0].id}`,
      confidence: "medium",
    });
  }
  if (lateOrders.length > 0) {
    radar.push({
      id: "radar-delivery",
      kind: "delivery_risk",
      title: `تأخر تسليم ${lateOrders.length} طلبات نشطة`,
      evidence: `الطلب «${lateOrders[0].title}» (${lateOrders[0].orderNumber}) تجاوز موعد تسليمه.`,
      probability: 85,
      impactValue: Math.round(lateOrders.reduce((s, o) => s + Number(o.amount), 0)),
      impactLabel: `${Math.round(lateOrders.reduce((s, o) => s + Number(o.amount), 0)).toLocaleString("en-US")} ${params.currency}`,
      suggestedAction: "حدّث موعد التسليم وتواصل مع العميل استباقياً قبل التصعيد.",
      href: "/dashboard/orders",
      confidence: "high",
    });
  }
  if (prevExpenses > 0 && periodExpenses > prevExpenses * 1.25) {
    radar.push({
      id: "radar-expense",
      kind: "expense_spike",
      title: "ارتفاع ملحوظ في المصروفات",
      evidence: `زادت المصروفات بنسبة ${Math.round(((periodExpenses - prevExpenses) / prevExpenses) * 100)}% مقارنة بالفترة السابقة.`,
      probability: 78,
      impactValue: Math.round(periodExpenses - prevExpenses),
      impactLabel: `+${Math.round(periodExpenses - prevExpenses).toLocaleString("en-US")} ${params.currency}`,
      suggestedAction: "راجع أكبر بنود المصروفات وقرّر البنود غير الضرورية.",
      href: "/dashboard/finance",
      confidence: "high",
    });
  }
  if (overdueTasks.length >= 3) {
    radar.push({
      id: "radar-workload",
      kind: "workload_pressure",
      title: `ضغط عمل متراكم (${overdueTasks.length} مهام متأخرة)`,
      evidence: `تراكم ${overdueTasks.length} مهام متجاوزة للموعد من إجمالي ${openTasks.length} مهام مفتوحة.`,
      probability: 74,
      impactValue: overdueTasks.length,
      impactLabel: `${overdueTasks.length} مهام`,
      suggestedAction: "أعد جدولة المهام منخفضة الأثر أو وزّعها على الفريق.",
      href: "/dashboard/my-day",
      confidence: "high",
    });
  }
  if (pipelineWeighted > 0) {
    radar.push({
      id: "radar-opportunity",
      kind: "opportunity",
      title: `فرص بيع نشطة بقيمة مرجّحة`,
      evidence: `لديك ${openOpps.length} فرص في مسار المبيعات بقيمة مرجّحة حسب احتمالية الإغلاق.`,
      probability: 65,
      impactValue: Math.round(pipelineWeighted),
      impactLabel: `${Math.round(pipelineWeighted).toLocaleString("en-US")} ${params.currency}`,
      suggestedAction: "ركّز هذا الأسبوع على الصفقات في مرحلتي العرض والتفاوض.",
      href: "/dashboard/pipeline",
      confidence: "estimated",
    });
  }

  const priorities: BiDigest["priorities"] = [];
  if (overdueInvoices.length) {
    priorities.push({
      title: `تحصيل ${overdueInvoices.length} فواتير متأخرة`,
      reason: `قيمة ${Math.round(overdueTotal).toLocaleString("en-US")} ${params.currency} تؤثر مباشرة على السيولة`,
      href: "/dashboard/billing",
      impact: "high",
    });
  }
  if (unreadMessages > 0) {
    priorities.push({
      title: `الرد على ${unreadMessages} رسائل عملاء غير مقروءة`,
      reason: "سرعة الرد ترفع معدل التحويل وتحافظ على رضا العميل",
      href: "/dashboard/inbox",
      impact: "high",
    });
  }
  if (silentClients.length > 0) {
    priorities.push({
      title: `متابعة ${silentClients.length} عملاء صامتين منذ 14+ يوماً`,
      reason: "تقليل خطر انقطاع الحسابات القائمة",
      href: `/dashboard/clients/${silentClients[0].id}`,
      impact: "medium",
    });
  }

  const headline =
    overdueInvoices.length > 0
      ? `لديك ${overdueInvoices.length} فواتير متأخرة و${unreadMessages} رسائل بانتظار الرد — نسبة التحصيل الحالية ${collectionRatePct}%.`
      : unreadMessages > 0
        ? `التدفق المالي مستقر (${collectionRatePct}% تحصيل)؛ ركّز اليوم على الرد على ${unreadMessages} رسائل.`
        : `الأداء متوازن ومستقر بنسبة تحصيل ${collectionRatePct}% ولا توجد اختناقات مالية عاجلة.`;

  return {
    period,
    generatedAt: new Date(now).toISOString(),
    currency: params.currency,
    headline,
    kpis: {
      revenue: Math.round(revenue),
      previousRevenue: Math.round(previousRevenue),
      revenueDeltaPct,
      expenses: Math.round(periodExpenses),
      netProfit: Math.round(netProfit),
      profitMarginPct,
      outstanding: Math.round(outstanding),
      overdueTotal: Math.round(overdueTotal),
      overdueCount: overdueInvoices.length,
      collectionRatePct,
      pipelineWeighted: Math.round(pipelineWeighted),
      activeOrdersCount: activeOrders.length,
      unreadMessages,
      atRiskClientsCount: silentClients.length,
    },
    aging: buckets.map(({ label, amount, count }) => ({
      label,
      amount: Math.round(amount),
      count,
    })),
    cashflowForecast,
    topClients,
    findings,
    radar,
    priorities: priorities.slice(0, 3),
  };
}

export type SimulationInput = {
  priceChangePct: number; // -30 to +50
  expenseChangePct: number; // -30 to +80
  loseTopClient: boolean;
  newHireMonthlyCost: number;
  paymentDelayExtraDays: number; // 0 to 90
  churnPct: number; // 0 to 50
};

export type SimulationResult = {
  baseline: {
    monthlyRevenue: number;
    monthlyExpenses: number;
    monthlyNet: number;
    annualNet: number;
    topClientName: string;
    topClientSharePct: number;
    cashBufferImpactDays: number;
  };
  simulated: {
    monthlyRevenue: number;
    monthlyExpenses: number;
    monthlyNet: number;
    annualNet: number;
    delayedCashExposure: number;
  };
  delta: {
    monthlyNetDelta: number;
    annualNetDelta: number;
    riskLevel: "low" | "moderate" | "high";
  };
  assumptions: string[];
};

export function runDigitalTwinSimulation(
  digest: BiDigest,
  input: SimulationInput,
): SimulationResult {
  const monthlyRevenue = digest.kpis.revenue;
  const monthlyExpenses = digest.kpis.expenses;
  const topClient = digest.topClients[0];
  const topShare = topClient ? topClient.sharePct / 100 : 0;

  let simRev = monthlyRevenue;
  if (input.loseTopClient && topClient) {
    simRev *= Math.max(0, 1 - topShare);
  }
  simRev *= 1 - Math.max(0, Math.min(50, input.churnPct)) / 100;
  simRev *= 1 + Math.max(-30, Math.min(50, input.priceChangePct)) / 100;

  const simExp =
    monthlyExpenses * (1 + Math.max(-30, Math.min(80, input.expenseChangePct)) / 100) +
    Math.max(0, input.newHireMonthlyCost || 0);

  const baselineNet = monthlyRevenue - monthlyExpenses;
  const simNet = simRev - simExp;
  const delayedCashExposure =
    monthlyRevenue * (Math.max(0, Math.min(90, input.paymentDelayExtraDays)) / 30);

  const annualNetDelta = Math.round((simNet - baselineNet) * 12);
  const riskLevel: SimulationResult["delta"]["riskLevel"] =
    simNet < 0 ? "high" : simNet < baselineNet * 0.7 ? "moderate" : "low";

  const assumptions: string[] = [
    "خط الأساس محسوب من إيرادات ومصروفات آخر فترة فعلية مسجلة في النظام.",
    "تعديل السعر يُفترض خطياً دون احتساب مرونة الطلب (انخفاض محتمل في عدد العملاء عند الرفع الكبير).",
  ];
  if (input.loseTopClient && topClient) {
    assumptions.push(`تم افتراض فقدان «${topClient.name}» (${topClient.sharePct}% من التحصيل).`);
  }
  if (input.paymentDelayExtraDays > 0) {
    assumptions.push(
      `تأخر التحصيل ${input.paymentDelayExtraDays} يوماً يُقدَّر أثره على السيولة المتاحة لحظياً فقط ولا يغيّر الإيراد الدفتري.`,
    );
  }
  if (input.newHireMonthlyCost > 0) {
    assumptions.push("تكلفة الموظف الجديد مضافة كمصروف شهري ثابت دون احتساب عائد المبيعات المستقبلي.");
  }

  return {
    baseline: {
      monthlyRevenue: Math.round(monthlyRevenue),
      monthlyExpenses: Math.round(monthlyExpenses),
      monthlyNet: Math.round(baselineNet),
      annualNet: Math.round(baselineNet * 12),
      topClientName: topClient?.name || "—",
      topClientSharePct: topClient?.sharePct || 0,
      cashBufferImpactDays: Math.max(0, input.paymentDelayExtraDays),
    },
    simulated: {
      monthlyRevenue: Math.round(simRev),
      monthlyExpenses: Math.round(simExp),
      monthlyNet: Math.round(simNet),
      annualNet: Math.round(simNet * 12),
      delayedCashExposure: Math.round(delayedCashExposure),
    },
    delta: {
      monthlyNetDelta: Math.round(simNet - baselineNet),
      annualNetDelta,
      riskLevel,
    },
    assumptions,
  };
}
