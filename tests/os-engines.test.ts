import { describe, expect, it } from "vitest";
import { buildBiDigest, runDigitalTwinSimulation } from "../src/lib/bi-engine";
import { findDuplicateClients, findDuplicateInvoices } from "../src/lib/duplicates";
import { renderTemplate } from "../src/lib/default-templates";
import type { Client, Invoice } from "../src/lib/types";

describe("Mudeer OS — BI Engine & Digital Twin Simulator", () => {
  it("computes baseline metrics accurately and keeps 0%-change simulation identical", () => {
    const now = Date.parse("2026-12-30T12:00:00Z");
    const clients: Client[] = [
      {
        id: "c1",
        companyId: "co1",
        name: "Ahmed",
        companyName: "Al Noor",
        email: "a@noor.com",
        phone: "+201001112222",
        instagramHandle: "alnoor",
        instagramId: "",
        messengerPsid: "",
        source: "whatsapp",
        tags: [],
        segment: "vip",
        status: "active",
        lifetimeValue: "10000",
        lastContactAt: new Date(now - 20 * 86400000),
        notes: "",
        createdAt: new Date(now - 60 * 86400000),
        updatedAt: new Date(now - 20 * 86400000),
      },
    ];
    const invoices: Invoice[] = [
      {
        id: "i1",
        companyId: "co1",
        clientId: "c1",
        orderId: null,
        documentNumber: "INV-1",
        kind: "invoice",
        status: "paid",
        subtotal: "1000",
        tax: "0",
        total: "1000",
        paidAmount: "1000",
        issueDate: new Date(now - 5 * 86400000),
        dueDate: new Date(now + 10 * 86400000),
        paymentMethod: "تحويل بنكي",
        notes: "",
        items: [],
        reminderStage: 0,
        lastReminderAt: null,
        createdAt: new Date(now - 5 * 86400000),
        updatedAt: new Date(now - 5 * 86400000),
      },
    ];

    const digest = buildBiDigest({
      period: "monthly",
      currency: "SAR",
      clients,
      orders: [],
      invoices,
      payments: [],
      expenses: [
        {
          id: "e1",
          companyId: "co1",
          category: "operations",
          vendor: "Host",
          description: "Server",
          amount: "200",
          taxAmount: "0",
          currency: "SAR",
          paymentMethod: "card",
          status: "paid",
          incurredAt: new Date(now - 3 * 86400000),
          notes: "",
          createdAt: new Date(now - 3 * 86400000),
        },
      ],
      opportunities: [],
      conversations: [],
      appointments: [],
      tasks: [],
      now,
    });

    expect(digest.kpis.revenue).toBe(1000);
    expect(digest.kpis.expenses).toBe(200);
    expect(digest.kpis.netProfit).toBe(800);
    expect(digest.radar.some((r) => r.kind === "churn_risk")).toBe(true);

    const neutral = runDigitalTwinSimulation(digest, {
      priceChangePct: 0,
      expenseChangePct: 0,
      loseTopClient: false,
      newHireMonthlyCost: 0,
      paymentDelayExtraDays: 0,
      churnPct: 0,
    });
    expect(neutral.simulated.monthlyNet).toBe(neutral.baseline.monthlyNet);
    expect(neutral.delta.annualNetDelta).toBe(0);

    const shocked = runDigitalTwinSimulation(digest, {
      priceChangePct: 0,
      expenseChangePct: 0,
      loseTopClient: true,
      newHireMonthlyCost: 500,
      paymentDelayExtraDays: 30,
      churnPct: 0,
    });
    expect(shocked.delta.riskLevel).toBe("high");
    expect(shocked.simulated.monthlyNet).toBeLessThan(0);
  });
});

describe("Mudeer OS — Duplicates & Templates", () => {
  it("detects duplicate clients by phone and duplicate invoices by client+amount+day", () => {
    const now = new Date("2026-12-30T10:00:00Z");
    const c1: Client = {
      id: "1", companyId: "co", name: "Sara", companyName: "Ofuq", email: "s@ofuq.sa",
      phone: "+966551234567", instagramHandle: "", instagramId: "", messengerPsid: "",
      source: "web", tags: [], segment: "standard", status: "lead", lifetimeValue: "0",
      lastContactAt: now, notes: "", createdAt: now, updatedAt: now,
    };
    const c2: Client = { ...c1, id: "2", companyName: "Ofuq Store", email: "other@ofuq.sa" };
    const dupGroups = findDuplicateClients([c1, c2]);
    expect(dupGroups.length).toBeGreaterThanOrEqual(1);

    const inv1: Invoice = {
      id: "i1", companyId: "co", clientId: "1", orderId: null, documentNumber: "INV-1",
      kind: "invoice", status: "sent", subtotal: "500", tax: "0", total: "500", paidAmount: "0",
      issueDate: now, dueDate: now, paymentMethod: "cash", notes: "", items: [],
      reminderStage: 0, lastReminderAt: null, createdAt: now, updatedAt: now,
    };
    const inv2: Invoice = { ...inv1, id: "i2", documentNumber: "INV-2" };
    expect(findDuplicateInvoices([inv1, inv2]).length).toBe(1);
  });

  it("renders Arabic template variables cleanly", () => {
    const out = renderTemplate("أهلاً {{client_name}}، فاتورتك {{invoice_number}}", {
      client_name: "أحمد",
      invoice_number: "INV-10",
    });
    expect(out).toBe("أهلاً أحمد، فاتورتك INV-10");
  });
});
