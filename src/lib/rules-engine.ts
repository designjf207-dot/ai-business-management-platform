import { and, eq, ne } from "drizzle-orm";
import { db } from "@/db";
import {
  assistantActions,
  automationRules,
  automationRuns,
  clients,
  conversations,
  invoices,
  notifications,
  opportunities,
  orders,
  tasks,
} from "@/db/schema";

export const AI_AGENTS = [
  {
    key: "sales",
    name: "وكيل المبيعات",
    role: "يراقب الصفقات المتوقفة ويقترح الخطوة التالية وعروض الأسعار.",
    triggers: ["deal_stalled"],
  },
  {
    key: "support",
    name: "وكيل خدمة العملاء",
    role: "يرصد المحادثات غير المجاب عنها ويصعّد الحالات العاجلة.",
    triggers: ["conversation_unanswered"],
  },
  {
    key: "finance",
    name: "وكيل المالية والتحصيل",
    role: "يتابع الفواتير المتأخرة ويجهّز مهام وتذكيرات التحصيل.",
    triggers: ["invoice_overdue"],
  },
  {
    key: "followup",
    name: "وكيل المتابعة",
    role: "يكتشف العملاء الصامتين ويمنع انقطاع الحسابات المهمة.",
    triggers: ["client_stale"],
  },
  {
    key: "operations",
    name: "وكيل العمليات والتسليم",
    role: "ينبّه لتأخر الطلبات قبل تجاوز موعد التسليم.",
    triggers: ["order_due"],
  },
  {
    key: "reporting",
    name: "وكيل التقارير",
    role: "يجهّز ملخصات الأداء الأسبوعية والتوصيات التنفيذية.",
    triggers: ["weekly_digest"],
  },
] as const;

export const DEFAULT_RULES = [
  {
    name: "عند تأخر فاتورة ← أنشئ مهمة تحصيل وإشعار عاجل",
    agentKey: "finance",
    triggerEvent: "invoice_overdue",
    conditionsJson: { daysOverdueMin: 1 },
    actionsJson: [{ type: "create_task", priority: "urgent" }, { type: "notify", kind: "urgent" }],
    enabled: true,
    approvalRequired: false,
  },
  {
    name: "عند توقف التواصل مع عميل 14 يوماً ← أنشئ متابعة",
    agentKey: "followup",
    triggerEvent: "client_stale",
    conditionsJson: { daysSilentMin: 14 },
    actionsJson: [{ type: "create_task", priority: "high" }, { type: "notify", kind: "reminder" }],
    enabled: true,
    approvalRequired: false,
  },
  {
    name: "عند عدم الرد على محادثة > 4 ساعات ← صعّد الأولوية",
    agentKey: "support",
    triggerEvent: "conversation_unanswered",
    conditionsJson: { hoursWaitingMin: 4 },
    actionsJson: [{ type: "notify", kind: "important" }],
    enabled: true,
    approvalRequired: false,
  },
  {
    name: "عند توقف صفقة لأكثر من 7 أيام ← اقترح متابعة بموافقة",
    agentKey: "sales",
    triggerEvent: "deal_stalled",
    conditionsJson: { daysStalledMin: 7 },
    actionsJson: [{ type: "queue_approval", toolName: "create_task" }],
    enabled: true,
    approvalRequired: true,
  },
];

export async function executeCompanyRules(companyId: string) {
  const rules = await db
    .select()
    .from(automationRules)
    .where(and(eq(automationRules.companyId, companyId), eq(automationRules.enabled, true)));

  if (!rules.length) return { executed: 0, matched: 0, runs: [] as Array<{ rule: string; summary: string }> };

  const [invRows, clientRows, convRows, orderRows, oppRows, openTasks] = await Promise.all([
    db.select().from(invoices).where(and(eq(invoices.companyId, companyId), eq(invoices.kind, "invoice"), ne(invoices.status, "paid"), ne(invoices.status, "draft"), ne(invoices.status, "cancelled"))),
    db.select().from(clients).where(eq(clients.companyId, companyId)),
    db.select().from(conversations).where(and(eq(conversations.companyId, companyId), eq(conversations.status, "open"))),
    db.select().from(orders).where(eq(orders.companyId, companyId)),
    db.select().from(opportunities).where(eq(opportunities.companyId, companyId)),
    db.select({ relatedType: tasks.relatedType, relatedId: tasks.relatedId }).from(tasks).where(and(eq(tasks.companyId, companyId), ne(tasks.status, "done"))),
  ]);

  const now = Date.now();
  const hasOpen = (type: string, id: string) =>
    openTasks.some((t) => t.relatedType === type && t.relatedId === id);

  let matchedTotal = 0;
  const runs: Array<{ rule: string; summary: string }> = [];

  for (const rule of rules) {
    const cond = (rule.conditionsJson || {}) as Record<string, number>;
    let hits = 0;
    const sampleTitles: string[] = [];

    if (rule.triggerEvent === "invoice_overdue") {
      const minDays = Number(cond.daysOverdueMin ?? 1);
      for (const inv of invRows) {
        const lateDays = Math.floor((now - new Date(inv.dueDate).getTime()) / 86400000);
        if (lateDays < minDays || hasOpen("invoice", inv.id)) continue;
        hits += 1;
        sampleTitles.push(inv.documentNumber);
        if (rule.approvalRequired) {
          await db.insert(assistantActions).values({
            companyId,
            toolName: "create_task",
            title: `موافقة: مهمة تحصيل ${inv.documentNumber}`,
            summary: `اقترح وكيل المالية إنشاء مهمة تحصيل للفاتورة المتأخرة منذ ${lateDays} يوماً.`,
            payloadJson: { title: `تحصيل ${inv.documentNumber}`, category: "collections", priority: "urgent", relatedType: "invoice", relatedId: inv.id },
            status: "pending",
          });
        } else {
          await db.insert(tasks).values({
            companyId,
            title: `تحصيل الفاتورة المتأخرة ${inv.documentNumber}`,
            description: `أنشئت تلقائياً بواسطة قاعدة «${rule.name}». متأخرة ${lateDays} يوماً.`,
            category: "collections",
            priority: "urgent",
            dueAt: new Date(now + 4 * 3600000),
            relatedType: "invoice",
            relatedId: inv.id,
            assignedTo: "المحاسبة",
            source: "rule_engine",
          });
          await db.insert(notifications).values({
            companyId,
            kind: "urgent",
            title: `فاتورة متأخرة: ${inv.documentNumber}`,
            body: `تجاوزت الاستحقاق بـ ${lateDays} يوماً.`,
            href: "/dashboard/billing",
            dedupeKey: `rule-inv-${inv.id}-${new Date(now).toISOString().slice(0, 10)}`,
          });
        }
      }
    } else if (rule.triggerEvent === "client_stale") {
      const minDays = Number(cond.daysSilentMin ?? 14);
      for (const c of clientRows) {
        const days = Math.floor((now - new Date(c.lastContactAt).getTime()) / 86400000);
        if (days < minDays || hasOpen("client", c.id)) continue;
        hits += 1;
        sampleTitles.push(c.companyName);
        if (!rule.approvalRequired) {
          await db.insert(tasks).values({
            companyId,
            title: `متابعة العميل ${c.companyName} (${days} يوم دون تواصل)`,
            description: `أنشئت بواسطة قاعدة «${rule.name}».`,
            category: "sales",
            priority: "high",
            dueAt: new Date(now + 24 * 3600000),
            relatedType: "client",
            relatedId: c.id,
            assignedTo: "المبيعات",
            source: "rule_engine",
          });
        }
      }
    } else if (rule.triggerEvent === "conversation_unanswered") {
      const minHours = Number(cond.hoursWaitingMin ?? 4);
      for (const conv of convRows) {
        const hrs = (now - new Date(conv.lastMessageAt).getTime()) / 3600000;
        if (conv.unreadCount <= 0 || hrs < minHours) continue;
        hits += 1;
        sampleTitles.push(conv.subject);
        await db.insert(notifications).values({
          companyId,
          kind: "important",
          title: `محادثة تنتظر الرد: ${conv.subject}`,
          body: `${conv.unreadCount} رسائل غير مقروءة منذ ${Math.round(hrs)} ساعة.`,
          href: conv.clientId ? `/dashboard/inbox?client=${conv.clientId}` : "/dashboard/inbox",
          dedupeKey: `rule-conv-${conv.id}-${new Date(now).toISOString().slice(0, 10)}`,
        });
      }
    } else if (rule.triggerEvent === "order_due") {
      for (const o of orderRows) {
        if (!["new", "confirmed", "in_progress"].includes(o.status) || !o.dueDate || hasOpen("order", o.id)) continue;
        const hrs = (new Date(o.dueDate).getTime() - now) / 3600000;
        if (hrs > 24) continue;
        hits += 1;
        sampleTitles.push(o.orderNumber);
        await db.insert(notifications).values({
          companyId,
          kind: hrs < 0 ? "urgent" : "reminder",
          title: `تسليم طلب: ${o.orderNumber}`,
          body: `${o.title} — ${hrs < 0 ? "تجاوز موعد التسليم" : "يستحق خلال 24 ساعة"}.`,
          href: "/dashboard/orders",
          dedupeKey: `rule-ord-${o.id}-${new Date(now).toISOString().slice(0, 10)}`,
        });
      }
    } else if (rule.triggerEvent === "deal_stalled") {
      const minDays = Number(cond.daysStalledMin ?? 7);
      for (const opp of oppRows) {
        if (["won", "lost"].includes(opp.stage)) continue;
        const days = Math.floor((now - new Date(opp.updatedAt).getTime()) / 86400000);
        if (days < minDays) continue;
        hits += 1;
        sampleTitles.push(opp.title);
        if (rule.approvalRequired) {
          await db.insert(assistantActions).values({
            companyId,
            toolName: "create_task",
            title: `متابعة صفقة متوقفة: ${opp.title}`,
            summary: `الصفقة متوقفة منذ ${days} يوماً في مرحلة «${opp.stage}». هل أُنشئ مهمة متابعة؟`,
            payloadJson: { title: `تحريك الصفقة: ${opp.title}`, category: "sales", priority: "high" },
            status: "pending",
          });
        }
      }
    }

    const summary =
      hits > 0
        ? `تم رصد ${hits} حالة (${sampleTitles.slice(0, 3).join("، ")})${rule.approvalRequired ? " وتحويلها لقائمة الموافقات." : "."}`
        : "لا توجد حالات مطابقة حالياً.";

    await db
      .update(automationRules)
      .set({ lastRunAt: new Date(), runCount: (rule.runCount || 0) + 1, updatedAt: new Date() })
      .where(eq(automationRules.id, rule.id));

    await db.insert(automationRuns).values({
      companyId,
      ruleId: rule.id,
      agentKey: rule.agentKey,
      status: hits > 0 ? (rule.approvalRequired ? "pending_approval" : "ok") : "skipped",
      summary,
      resultJson: { hits, samples: sampleTitles.slice(0, 5) },
    });

    matchedTotal += hits;
    runs.push({ rule: rule.name, summary });
  }

  return { executed: rules.length, matched: matchedTotal, runs };
}
