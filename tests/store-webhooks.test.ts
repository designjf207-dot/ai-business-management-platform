import { describe, expect, it } from "vitest";
import { normalizeStoreWebhook } from "../src/lib/store-webhooks";

describe("Store order webhook normalizer (Salla / Zid)", () => {
  it("normalizes a Salla order.created webhook cleanly", () => {
    const order = normalizeStoreWebhook({
      event: "order.created",
      merchant: 123456,
      data: {
        id: 987654,
        reference_id: "SAL-2027-01",
        status: { slug: "under_review" },
        customer: {
          first_name: "أحمد",
          last_name: "العلي",
          email: "ahmed@example.com",
          mobile_code: "+966",
          mobile: "551234567",
        },
        amounts: {
          total: { amount: 460, currency: "SAR" },
        },
        items: [
          {
            name: "تصميم هوية بصرية",
            quantity: 1,
            amounts: { price_without_tax: { amount: 400 } },
          },
        ],
      },
    });

    expect(order).not.toBeNull();
    expect(order?.provider).toBe("salla");
    expect(order?.externalOrderId).toBe("SAL-2027-01");
    expect(order?.customerName).toBe("أحمد العلي");
    expect(order?.customerPhone).toBe("+966551234567");
    expect(order?.amount).toBe(460);
    expect(order?.status).toBe("confirmed");
    expect(order?.items).toHaveLength(1);
    expect(order?.items[0].unitPrice).toBe(400);
  });

  it("normalizes a Zid order payload cleanly", () => {
    const order = normalizeStoreWebhook({
      event: "order.status.update",
      store_id: "zid-77",
      data: {
        code: "ZID-555",
        order_total: "299.50",
        currency_code: "AED",
        order_status: "delivered",
        customer: {
          name: "سارة خالد",
          phone: "+971501112233",
          email: "sara@example.ae",
        },
        products: [{ name: "باقة شهرية", quantity: 2, price: 149.75 }],
      },
    });

    expect(order).not.toBeNull();
    expect(order?.provider).toBe("zid");
    expect(order?.externalOrderId).toBe("ZID-555");
    expect(order?.amount).toBe(299.5);
    expect(order?.currency).toBe("AED");
    expect(order?.status).toBe("delivered");
  });

  it("returns null when no order identifier is present", () => {
    expect(normalizeStoreWebhook({ event: "ping", data: {} })).toBeNull();
  });
});
