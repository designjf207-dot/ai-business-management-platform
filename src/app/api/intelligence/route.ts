import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import {
  appointments,
  clients,
  conversations,
  expenses,
  invoices,
  opportunities,
  orders,
  payments,
  tasks,
} from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { callAiChat } from "@/lib/ai-client";
import { buildBiDigest, runDigitalTwinSimulation, type SimulationInput } from "@/lib/bi-engine";

export const dynamic = "force-dynamic";

async function loadDigest(companyId: string, currency: string, period: "daily" | "weekly" | "monthly") {
  const [clientRows, orderRows, invoiceRows, paymentRows, expenseRows, oppRows, convRows, aptRows, taskRows] =
    await Promise.all([
      db.select().from(clients).where(eq(clients.companyId, companyId)),
      db.select().from(orders).where(eq(orders.companyId, companyId)),
      db.select().from(invoices).where(eq(invoices.companyId, companyId)),
      db.select().from(payments).where(eq(payments.companyId, companyId)),
      db.select().from(expenses).where(eq(expenses.companyId, companyId)),
      db.select().from(opportunities).where(eq(opportunities.companyId, companyId)),
      db.select().from(conversations).where(eq(conversations.companyId, companyId)),
      db.select().from(appointments).where(eq(appointments.companyId, companyId)),
      db.select().from(tasks).where(eq(tasks.companyId, companyId)),
    ]);

  return buildBiDigest({
    period,
    currency,
    clients: clientRows,
    orders: orderRows,
    invoices: invoiceRows,
    payments: paymentRows,
    expenses: expenseRows,
    opportunities: oppRows,
    conversations: convRows,
    appointments: aptRows,
    tasks: taskRows,
  });
}

export async function GET(request: Request) {
  try {
    const auth = await requireAuth();
    const { searchParams } = new URL(request.url);
    const rawPeriod = searchParams.get("period") || "monthly";
    const period = rawPeriod === "daily" || rawPeriod === "weekly" ? rawPeriod : "monthly";
    const withAi = searchParams.get("narrative") === "true";

    const digest = await loadDigest(auth.user.companyId, auth.company.currency || "SAR", period);
    let narrative = "";
    let narrativeEngine = "deterministic";

    if (withAi) {
      const ai = await callAiChat({
        system:
          "أنت مستشار تنفيذي لشركة عربية. صغ ملخصاً تنفيذياً موجزاً (4 نقاط واضحة) بالعربية الفصحى استناداً فقط إلى الأرقام المرفقة. يُمنع اختراع أي رقم أو توقع غير موجود في البيانات.",
        user: JSON.stringify({
          company: auth.company.name,
          period,
          currency: digest.currency,
          kpis: digest.kpis,
          findings: digest.findings.map((f) => ({ title: f.title, metric: f.metric, explanation: f.explanation })),
          priorities: digest.priorities,
        }),
        temperature: 0.2,
      });
      if (ai) {
        narrative = ai.text;
        narrativeEngine = ai.engine;
      }
    }

    return NextResponse.json({ digest, narrative, narrativeEngine });
  } catch {
    return NextResponse.json({ error: "تعذر تحميل التحليلات" }, { status: 401 });
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuth();
    const body = (await request.json()) as Partial<SimulationInput>;
    const digest = await loadDigest(auth.user.companyId, auth.company.currency || "SAR", "monthly");
    const result = runDigitalTwinSimulation(digest, {
      priceChangePct: Number(body.priceChangePct ?? 0),
      expenseChangePct: Number(body.expenseChangePct ?? 0),
      loseTopClient: Boolean(body.loseTopClient),
      newHireMonthlyCost: Number(body.newHireMonthlyCost ?? 0),
      paymentDelayExtraDays: Number(body.paymentDelayExtraDays ?? 0),
      churnPct: Number(body.churnPct ?? 0),
    });
    return NextResponse.json({ currency: digest.currency, result });
  } catch {
    return NextResponse.json({ error: "تعذر تشغيل المحاكاة" }, { status: 400 });
  }
}
