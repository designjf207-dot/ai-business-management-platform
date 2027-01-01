import { describe, expect, it } from "vitest";
import { createDocumentShareToken, verifyDocumentShareToken } from "../src/lib/share-link";
import { extractActionDeterministic } from "../src/lib/message-to-action";

describe("Signed public document share links", () => {
  it("creates and verifies HMAC-signed tokens and rejects tampering or expiry", () => {
    process.env.SHARE_LINK_SECRET = "test-share-secret-value-for-vitest-only";
    const invId = "11111111-1111-4111-8111-111111111111";
    const coId = "22222222-2222-4222-8222-222222222222";
    const now = Date.parse("2027-01-01T00:00:00Z");

    const { token } = createDocumentShareToken(invId, coId, 30, now);
    const verified = verifyDocumentShareToken(token, now + 1000);
    expect(verified?.id).toBe(invId);
    expect(verified?.co).toBe(coId);

    // Expired token rejected
    expect(verifyDocumentShareToken(token, now + 31 * 86_400_000)).toBeNull();

    // Tampered token rejected
    const tampered = `${token.slice(0, -1)}${token.endsWith("a") ? "b" : "a"}`;
    expect(verifyDocumentShareToken(tampered, now + 1000)).toBeNull();
  });
});

describe("Inbox message-to-action deterministic extractor", () => {
  it("detects invoice intent and Arabic/Latin amounts cleanly", () => {
    const res = extractActionDeterministic("أرسل لي فاتورة تصميم الهوية بمبلغ ١٥٠٠ ريال عاجل اليوم");
    expect(res.kind).toBe("invoice");
    expect(res.amount).toBe(1500);
    expect(res.priority).toBe("urgent");
    expect(res.dueDays).toBe(0);
  });

  it("detects order intent with amount", () => {
    const res = extractActionDeterministic("أريد طلب باقة شهرية بسعر 450 SAR");
    expect(res.kind).toBe("order");
    expect(res.amount).toBe(450);
  });

  it("defaults generic follow-ups to task", () => {
    const res = extractActionDeterministic("تواصل معي غداً بعد الظهر لمناقشة التفاصيل");
    expect(res.kind).toBe("task");
    expect(res.dueDays).toBe(1);
  });
});
