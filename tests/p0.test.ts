import { describe, expect, it } from "vitest";
import {
  assertPermission,
  canManagePlatformSettings,
  hasPermission,
  normalizeRole,
  resourcePermission,
} from "../src/lib/permissions";
import { sanitizeForAudit } from "../src/lib/audit";
import { extractIdempotencyKey } from "../src/lib/idempotency";
import { computeClientHealth } from "../src/lib/client-intelligence";
import type { Client, Invoice } from "../src/lib/types";

describe("P0 Permissions & RBAC", () => {
  it("normalizes unknown roles safely to least-privileged viewer", () => {
    expect(normalizeRole("owner")).toBe("owner");
    expect(normalizeRole("SUPPORT")).toBe("support");
    expect(normalizeRole("unknown-role")).toBe("viewer");
  });

  it("enforces role boundaries accurately", () => {
    expect(hasPermission("owner", "company:manage")).toBe(true);
    expect(hasPermission("manager", "company:manage")).toBe(false);
    expect(hasPermission("support", resourcePermission("invoices", "write"))).toBe(false);
    expect(hasPermission("support", resourcePermission("conversations", "write"))).toBe(true);
    expect(hasPermission("finance", resourcePermission("invoices", "write"))).toBe(true);
    expect(hasPermission("finance", resourcePermission("clients", "delete"))).toBe(false);
    expect(hasPermission("viewer", resourcePermission("clients", "read"))).toBe(true);
    expect(hasPermission("viewer", resourcePermission("clients", "write"))).toBe(false);
  });

  it("throws FORBIDDEN when asserting missing permission", () => {
    expect(() => assertPermission("viewer", "company:manage")).toThrow("FORBIDDEN");
    expect(() => assertPermission("owner", "company:manage")).not.toThrow();
  });

  it("blocks demo account and non-owner roles from platform-wide settings", () => {
    expect(canManagePlatformSettings({ email: "demo@mudir.ai", role: "owner" })).toBe(false);
    expect(canManagePlatformSettings({ email: "staff@company.com", role: "support" })).toBe(false);
    expect(canManagePlatformSettings({ email: "owner@company.com", role: "owner" })).toBe(true);
  });
});

describe("P0 Audit Sanitization", () => {
  it("redacts sensitive credentials recursively without mutating non-secret fields", () => {
    const out = sanitizeForAudit({
      name: "jf",
      passwordHash: "secret-hash",
      whatsappAccessToken: "EAA123456",
      nested: {
        whatsappAppSecret: "app-sec",
        taxRate: "14",
      },
    }) as Record<string, unknown>;

    expect(out.name).toBe("jf");
    expect(out.passwordHash).toBe("[REDACTED]");
    expect(out.whatsappAccessToken).toBe("[REDACTED]");
    expect((out.nested as Record<string, unknown>).whatsappAppSecret).toBe("[REDACTED]");
    expect((out.nested as Record<string, unknown>).taxRate).toBe("14");
  });
});

describe("P0 Idempotency Key Extraction", () => {
  it("accepts safe keys and rejects malformed or empty ones", () => {
    const okReq = new Request("http://localhost/api/resources/invoices", {
      headers: { "Idempotency-Key": "invoices-abc_123.test:1" },
    });
    expect(extractIdempotencyKey(okReq)).toBe("invoices-abc_123.test:1");

    const badReq = new Request("http://localhost/api/resources/invoices", {
      headers: { "Idempotency-Key": "bad key with spaces; DROP TABLE" },
    });
    expect(extractIdempotencyKey(badReq)).toBe("");
  });
});

describe("P0 Client Health Intelligence", () => {
  it("computes high score for active paying client and lower score for overdue silent client", () => {
    const now = Date.parse("2026-12-30T12:00:00Z");
    const baseClient: Client = {
      id: "c1",
      companyId: "co1",
      name: "Ali",
      companyName: "Al Noor",
      email: "ali@alnoor.com",
      phone: "+201001234567",
      instagramHandle: "@alnoor",
      instagramId: "",
      messengerPsid: "",
      source: "whatsapp",
      tags: [],
      segment: "vip",
      status: "active",
      lifetimeValue: "5000",
      lastContactAt: new Date(now - 86400000),
      notes: "",
      createdAt: new Date(now - 30 * 86400000),
      updatedAt: new Date(now - 86400000),
    };

    const paidInvoice: Invoice = {
      id: "i1",
      companyId: "co1",
      clientId: "c1",
      orderId: null,
      documentNumber: "INV-1",
      kind: "invoice",
      status: "paid",
      subtotal: "1000",
      tax: "150",
      total: "1150",
      paidAmount: "1150",
      issueDate: new Date(now - 10 * 86400000),
      dueDate: new Date(now + 5 * 86400000),
      paymentMethod: "تحويل بنكي",
      notes: "",
      items: [],
      reminderStage: 0,
      lastReminderAt: null,
      createdAt: new Date(now - 10 * 86400000),
      updatedAt: new Date(now - 10 * 86400000),
    };

    const healthy = computeClientHealth({
      client: baseClient,
      orders: [],
      invoices: [paidInvoice],
      conversations: [],
      appointments: [],
      tasks: [],
      now,
    });

    const overdueClient: Client = {
      ...baseClient,
      segment: "standard",
      lastContactAt: new Date(now - 35 * 86400000),
    };
    const overdueInvoice: Invoice = {
      ...paidInvoice,
      id: "i2",
      status: "overdue",
      paidAmount: "0",
      dueDate: new Date(now - 15 * 86400000),
    };

    const risky = computeClientHealth({
      client: overdueClient,
      orders: [],
      invoices: [overdueInvoice],
      conversations: [],
      appointments: [],
      tasks: [],
      now,
    });

    expect(healthy.score).toBeGreaterThan(75);
    expect(healthy.tone).toBe("green");
    expect(risky.score).toBeLessThan(healthy.score);
    expect(risky.overdueCount).toBe(1);
    expect(risky.tone).toBe("red");
  });
});
