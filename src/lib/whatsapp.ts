import { createHmac, timingSafeEqual } from "node:crypto";

export const WHATSAPP_GRAPH_VERSION =
  process.env.WHATSAPP_GRAPH_VERSION?.trim() || "v27.0";

export function isWhatsAppConfigured(): boolean {
  return Boolean(
    process.env.WHATSAPP_ACCESS_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID,
  );
}

export function normalizeWhatsAppPhone(input: string): string {
  const digits = input.replace(/[^\d]/g, "");
  if (digits.startsWith("00")) return digits.slice(2);
  return digits;
}

export function verifyMetaSignature(
  rawBody: string,
  signatureHeader: string | null,
): boolean {
  const appSecret = process.env.WHATSAPP_APP_SECRET;
  if (!appSecret) return true;
  if (!signatureHeader || !signatureHeader.startsWith("sha256=")) return false;
  const expected = createHmac("sha256", appSecret).update(rawBody).digest();
  const receivedHex = signatureHeader.slice("sha256=".length).trim();
  if (!/^[0-9a-fA-F]{64}$/.test(receivedHex)) return false;
  const received = Buffer.from(receivedHex, "hex");
  return expected.length === received.length && timingSafeEqual(expected, received);
}

export function verifyTokenMatches(candidate: string | null): boolean {
  const expected = process.env.WHATSAPP_VERIFY_TOKEN;
  if (!expected || !candidate) return false;
  const a = Buffer.from(candidate, "utf8");
  const b = Buffer.from(expected, "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function sendWhatsAppText(
  toPhone: string,
  body: string,
): Promise<{ ok: true; messageId: string | null } | { ok: false; error: string }> {
  const token = process.env.WHATSAPP_ACCESS_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  if (!token || !phoneNumberId) {
    return { ok: false, error: "WhatsApp Cloud API credentials are missing" };
  }

  const to = normalizeWhatsAppPhone(toPhone);
  if (!to || to.length < 7) {
    return { ok: false, error: "رقم هاتف العميل غير صالح لواتساب (أدخله بالصيغة الدولية مثل +9665... أو +201...)" };
  }
  if (to.startsWith("0")) {
    return {
      ok: false,
      error: "رقم الهاتف يبدأ بصفر بدون رمز الدولة. عدّله للصيغة الدولية (مثال: +2011... لمصر أو +9665... للسعودية)",
    };
  }

  try {
    const response = await fetch(
      `https://graph.facebook.com/${WHATSAPP_GRAPH_VERSION}/${phoneNumberId}/messages`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          recipient_type: "individual",
          to,
          type: "text",
          text: {
            preview_url: false,
            body: body.slice(0, 4096),
          },
        }),
        signal: AbortSignal.timeout(15000),
      },
    );

    const payload = (await response.json().catch(() => ({}))) as {
      messages?: Array<{ id?: string }>;
      error?: { message?: string };
    };

    if (!response.ok) {
      return {
        ok: false,
        error: payload.error?.message || `Meta Graph API HTTP ${response.status}`,
      };
    }

    return { ok: true, messageId: payload.messages?.[0]?.id || null };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Network error sending WhatsApp message",
    };
  }
}
