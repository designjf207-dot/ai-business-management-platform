import { createHmac, timingSafeEqual } from "node:crypto";
import type { Company } from "@/db/schema";

export const WHATSAPP_GRAPH_VERSION =
  process.env.WHATSAPP_GRAPH_VERSION?.trim() || "v27.0";

export type WhatsAppCredentials = {
  phoneNumberId: string;
  accessToken: string;
  appId?: string;
  appSecret?: string;
  source: "company" | "platform" | "env" | "none";
};

export type PlatformWhatsAppConfig = {
  phoneNumberId: string;
  accessToken: string;
  appId?: string;
  appSecret?: string;
  tokenType?: string;
  tokenExpiresAt?: Date | null;
  sharedEnabled?: boolean;
} | null;

export function resolveWhatsAppCredentials(
  company?: Partial<
    Pick<
      Company,
      | "id"
      | "whatsappPhoneNumberId"
      | "whatsappAccessToken"
      | "whatsappAppId"
      | "whatsappAppSecret"
    >
  > | null,
  platform?: PlatformWhatsAppConfig,
): WhatsAppCredentials {
  const companyPhoneId = company?.whatsappPhoneNumberId?.trim() || "";
  const companyToken = company?.whatsappAccessToken?.trim() || "";
  const companyAppId = company?.whatsappAppId?.trim() || "";
  const companySecret = company?.whatsappAppSecret?.trim() || "";

  const platActive = Boolean(platform && platform.sharedEnabled !== false);
  const platPhoneId = platActive ? platform?.phoneNumberId?.trim() || "" : "";
  const platToken = platActive ? platform?.accessToken?.trim() || "" : "";
  const platAppId = platActive ? platform?.appId?.trim() || "" : "";
  const platSecret = platActive ? platform?.appSecret?.trim() || "" : "";

  const envPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim() || "";
  const envToken = process.env.WHATSAPP_ACCESS_TOKEN?.trim() || "";
  const envAppId = process.env.WHATSAPP_APP_ID?.trim() || "";
  const envSecret = process.env.WHATSAPP_APP_SECRET?.trim() || "";

  const appId = companyAppId || platAppId || envAppId || undefined;
  const appSecret = companySecret || platSecret || envSecret || undefined;

  // 1) Company-specific complete override
  if (companyPhoneId && companyToken) {
    return { phoneNumberId: companyPhoneId, accessToken: companyToken, appId, appSecret, source: "company" };
  }

  // 2) Platform-wide shared token (works for ALL existing & newly registered companies!)
  if ((companyPhoneId || platPhoneId) && platToken) {
    return {
      phoneNumberId: companyPhoneId || platPhoneId,
      accessToken: platToken,
      appId,
      appSecret,
      source: companyPhoneId ? "company" : "platform",
    };
  }

  // 3) Company token paired with platform/env phoneNumberId
  if (companyToken && (platPhoneId || envPhoneId)) {
    return {
      phoneNumberId: platPhoneId || envPhoneId,
      accessToken: companyToken,
      appId,
      appSecret,
      source: "company",
    };
  }

  // 4) Platform-wide env fallback (shared across all companies!)
  if (envPhoneId && envToken) {
    return {
      phoneNumberId: companyPhoneId || envPhoneId,
      accessToken: envToken,
      appId,
      appSecret,
      source: "env",
    };
  }

  return { phoneNumberId: "", accessToken: "", appId, appSecret, source: "none" };
}

export function isWhatsAppConfigured(
  company?: Partial<
    Pick<Company, "id" | "whatsappPhoneNumberId" | "whatsappAccessToken">
  > | null,
): boolean {
  const creds = resolveWhatsAppCredentials(company);
  return Boolean(creds.phoneNumberId && creds.accessToken);
}

export function toAsciiDigits(input: string): string {
  return input
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06F0));
}

export function normalizeWhatsAppPhone(input: string): string {
  const digits = toAsciiDigits(input).replace(/[^\d]/g, "");
  if (digits.startsWith("00")) return digits.slice(2);
  return digits;
}

export function phonesMatch(a?: string | null, b?: string | null): boolean {
  if (!a || !b) return false;
  const na = normalizeWhatsAppPhone(a);
  const nb = normalizeWhatsAppPhone(b);
  if (!na || !nb) return false;
  if (na === nb) return true;
  if (na.length >= 9 && nb.length >= 9 && na.slice(-9) === nb.slice(-9)) return true;
  return false;
}

export function validateWhatsAppPhone(
  toPhone: string,
): { ok: true; to: string } | { ok: false; error: string } {
  const to = normalizeWhatsAppPhone(toPhone);
  if (!to || to.length < 7) {
    return {
      ok: false,
      error:
        "رقم هاتف العميل غير صالح لواتساب (أدخله بالصيغة الدولية مثل +2011... أو +9665...)",
    };
  }
  if (to.startsWith("0")) {
    return {
      ok: false,
      error:
        "رقم الهاتف يبدأ بصفر بدون رمز الدولة. عدّله للصيغة الدولية (مثال: +2011... لمصر أو +9665... للسعودية)",
    };
  }
  return { ok: true, to };
}

export function verifyMetaSignature(
  rawBody: string,
  signatureHeader: string | null,
  extraSecret?: string | null,
): boolean {
  const secrets = [extraSecret?.trim(), process.env.WHATSAPP_APP_SECRET?.trim()].filter(
    (s): s is string => Boolean(s),
  );
  if (!secrets.length) return true;
  if (!signatureHeader || !signatureHeader.startsWith("sha256=")) return false;
  const receivedHex = signatureHeader.slice("sha256=".length).trim();
  if (!/^[0-9a-fA-F]{64}$/.test(receivedHex)) return false;
  const received = Buffer.from(receivedHex, "hex");
  return secrets.some((secret) => {
    const expected = createHmac("sha256", secret).update(rawBody).digest();
    return expected.length === received.length && timingSafeEqual(expected, received);
  });
}

export function verifyTokenMatches(candidate: string | null): boolean {
  const expected = process.env.WHATSAPP_VERIFY_TOKEN;
  if (!expected || !candidate) return false;
  const a = Buffer.from(candidate, "utf8");
  const b = Buffer.from(expected, "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}

export function translateMetaError(message: string, code?: number): string {
  if (code === 190 || /authentication error|error validating access token|session has expired/i.test(message)) {
    return "انتهت صلاحية رمز وصول واتساب (Access Token). جدّده من Meta أو أنشئ Permanent System User Token.";
  }
  if (code === 131047 || /re-engagement|24 hour/i.test(message)) {
    return "مضى أكثر من 24 ساعة على آخر رسالة من العميل. استخدم قالب واتساب معتمد لبدء المحادثة.";
  }
  if (code === 131030 || /recipient phone number not in allowed list/i.test(message)) {
    return "هذا الرقم غير مضاف في قائمة المستلمين المسموح بهم (To) داخل رقم الاختبار في Meta.";
  }
  if (code === 131026 || /message undeliverable/i.test(message)) {
    return "تعذر تسليم الرسالة: قد لا يكون الرقم مسجّلاً على واتساب أو تم حظر استقبال الرسائل.";
  }
  if (code === 100 && /param|phone/i.test(message)) {
    return `معرّف رقم الهاتف أو رقم المستلم غير صحيح: ${message}`;
  }
  return message;
}

export async function sendWhatsAppText(
  toPhone: string,
  body: string,
  creds?: WhatsAppCredentials,
): Promise<
  | { ok: true; messageId: string | null }
  | { ok: false; error: string; errorCode?: number }
> {
  const resolved = creds ?? resolveWhatsAppCredentials(null);
  if (!resolved.accessToken || !resolved.phoneNumberId) {
    return { ok: false, error: "بيانات ربط WhatsApp Cloud API غير مكتملة." };
  }

  const check = validateWhatsAppPhone(toPhone);
  if (!check.ok) return check;

  try {
    const response = await fetch(
      `https://graph.facebook.com/${WHATSAPP_GRAPH_VERSION}/${resolved.phoneNumberId}/messages`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${resolved.accessToken}`,
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          recipient_type: "individual",
          to: check.to,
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
      error?: { message?: string; code?: number };
    };

    if (!response.ok) {
      const raw = payload.error?.message || `Meta Graph API HTTP ${response.status}`;
      return {
        ok: false,
        error: translateMetaError(raw, payload.error?.code),
        errorCode: payload.error?.code,
      };
    }

    return { ok: true, messageId: payload.messages?.[0]?.id || null };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : "خطأ شبكة أثناء إرسال رسالة واتساب",
    };
  }
}

export async function sendWhatsAppTemplate(
  toPhone: string,
  templateName: string,
  languageCode = "en_US",
  bodyParams: string[] = [],
  creds?: WhatsAppCredentials,
): Promise<
  | { ok: true; messageId: string | null }
  | { ok: false; error: string; errorCode?: number }
> {
  const resolved = creds ?? resolveWhatsAppCredentials(null);
  if (!resolved.accessToken || !resolved.phoneNumberId) {
    return { ok: false, error: "بيانات ربط WhatsApp Cloud API غير مكتملة." };
  }

  const check = validateWhatsAppPhone(toPhone);
  if (!check.ok) return check;

  const components =
    bodyParams.length > 0
      ? [
          {
            type: "body",
            parameters: bodyParams.map((text) => ({ type: "text", text })),
          },
        ]
      : undefined;

  try {
    const response = await fetch(
      `https://graph.facebook.com/${WHATSAPP_GRAPH_VERSION}/${resolved.phoneNumberId}/messages`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${resolved.accessToken}`,
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          recipient_type: "individual",
          to: check.to,
          type: "template",
          template: {
            name: templateName,
            language: { code: languageCode },
            ...(components ? { components } : {}),
          },
        }),
        signal: AbortSignal.timeout(15000),
      },
    );

    const payload = (await response.json().catch(() => ({}))) as {
      messages?: Array<{ id?: string }>;
      error?: { message?: string; code?: number };
    };

    if (!response.ok) {
      const raw = payload.error?.message || `Meta Graph API HTTP ${response.status}`;
      return {
        ok: false,
        error: translateMetaError(raw, payload.error?.code),
        errorCode: payload.error?.code,
      };
    }

    return { ok: true, messageId: payload.messages?.[0]?.id || null };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : "خطأ شبكة أثناء إرسال قالب واتساب",
    };
  }
}

export type WhatsAppTokenType = "permanent" | "long_lived" | "temporary" | "unknown";

export type WhatsAppConnectionReport = {
  configured: boolean;
  source: "company" | "platform" | "env" | "none";
  phoneNumberId: string;
  appIdConfigured: boolean;
  appSecretConfigured: boolean;
  canAutoUpgrade: boolean;
  tokenValid: boolean;
  tokenType: WhatsAppTokenType;
  tokenExpiresAt: string | null;
  tokenIsPermanent: boolean;
  hoursRemaining: number | null;
  daysRemaining: number | null;
  displayPhoneNumber: string | null;
  verifiedName: string | null;
  qualityRating: string | null;
  error: string | null;
};

export async function exchangeLongLivedToken(
  shortToken: string,
  appId: string,
  appSecret: string,
): Promise<
  | { ok: true; accessToken: string; expiresIn: number | null }
  | { ok: false; error: string }
> {
  const token = shortToken.trim();
  const id = appId.trim();
  const secret = appSecret.trim();
  if (!token || !id || !secret) {
    return { ok: false, error: "مطلوب Access Token وApp ID وApp Secret للترقية." };
  }
  try {
    const params = new URLSearchParams({
      grant_type: "fb_exchange_token",
      client_id: id,
      client_secret: secret,
      fb_exchange_token: token,
    });
    const res = await fetch(
      `https://graph.facebook.com/${WHATSAPP_GRAPH_VERSION}/oauth/access_token?${params.toString()}`,
      { cache: "no-store", signal: AbortSignal.timeout(12000) },
    );
    const json = (await res.json().catch(() => ({}))) as {
      access_token?: string;
      expires_in?: number;
      error?: { message?: string; code?: number };
    };
    if (!res.ok || !json.access_token) {
      return {
        ok: false,
        error: translateMetaError(
          json.error?.message || `Meta oauth HTTP ${res.status}`,
          json.error?.code,
        ),
      };
    }
    return {
      ok: true,
      accessToken: json.access_token,
      expiresIn: typeof json.expires_in === "number" ? json.expires_in : null,
    };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "خطأ شبكة أثناء ترقية الرمز",
    };
  }
}

export async function inspectWhatsAppConnection(
  creds: WhatsAppCredentials,
): Promise<WhatsAppConnectionReport> {
  const base: WhatsAppConnectionReport = {
    configured: Boolean(creds.phoneNumberId && creds.accessToken),
    source: creds.source,
    phoneNumberId: creds.phoneNumberId
      ? `••••${creds.phoneNumberId.slice(-4)}`
      : "",
    appIdConfigured: Boolean(creds.appId),
    appSecretConfigured: Boolean(creds.appSecret),
    canAutoUpgrade: Boolean(creds.appId && creds.appSecret),
    tokenValid: false,
    tokenType: "unknown",
    tokenExpiresAt: null,
    tokenIsPermanent: false,
    hoursRemaining: null,
    daysRemaining: null,
    displayPhoneNumber: null,
    verifiedName: null,
    qualityRating: null,
    error: null,
  };

  if (!base.configured) return base;

  const debugAuthUrl =
    creds.appId && creds.appSecret
      ? `https://graph.facebook.com/${WHATSAPP_GRAPH_VERSION}/debug_token?input_token=${encodeURIComponent(creds.accessToken)}&access_token=${encodeURIComponent(`${creds.appId}|${creds.appSecret}`)}`
      : `https://graph.facebook.com/${WHATSAPP_GRAPH_VERSION}/debug_token?input_token=${encodeURIComponent(creds.accessToken)}`;

  try {
    const [phoneRes, debugRes] = await Promise.all([
      fetch(
        `https://graph.facebook.com/${WHATSAPP_GRAPH_VERSION}/${creds.phoneNumberId}?fields=display_phone_number,verified_name,quality_rating`,
        {
          headers: { Authorization: `Bearer ${creds.accessToken}` },
          cache: "no-store",
          signal: AbortSignal.timeout(10000),
        },
      ),
      fetch(debugAuthUrl, {
        headers:
          creds.appId && creds.appSecret
            ? undefined
            : { Authorization: `Bearer ${creds.accessToken}` },
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
      }).catch(() => null),
    ]);

    const phoneJson = (await phoneRes.json().catch(() => ({}))) as {
      display_phone_number?: string;
      verified_name?: string;
      quality_rating?: string;
      error?: { message?: string; code?: number };
    };

    if (phoneRes.ok) {
      base.tokenValid = true;
      base.displayPhoneNumber = phoneJson.display_phone_number || null;
      base.verifiedName = phoneJson.verified_name || null;
      base.qualityRating = phoneJson.quality_rating || null;
    } else {
      base.error = translateMetaError(
        phoneJson.error?.message || `HTTP ${phoneRes.status}`,
        phoneJson.error?.code,
      );
    }

    if (debugRes && debugRes.ok) {
      const debugJson = (await debugRes.json().catch(() => ({}))) as {
        data?: { is_valid?: boolean; expires_at?: number; type?: string };
      };
      if (debugJson.data) {
        base.tokenValid = Boolean(debugJson.data.is_valid);
        const exp = debugJson.data.expires_at ?? 0;
        const metaType = (debugJson.data.type || "").toUpperCase();
        if (exp === 0 || metaType === "SYSTEM_USER") {
          base.tokenIsPermanent = true;
          base.tokenType = "permanent";
          base.tokenExpiresAt = null;
          base.hoursRemaining = null;
          base.daysRemaining = null;
        } else {
          base.tokenIsPermanent = false;
          base.tokenExpiresAt = new Date(exp * 1000).toISOString();
          const hours = Math.max(
            0,
            Math.round(((exp * 1000 - Date.now()) / 3600000) * 10) / 10,
          );
          base.hoursRemaining = hours;
          base.daysRemaining = Math.floor(hours / 24);
          base.tokenType = hours > 72 ? "long_lived" : "temporary";
        }
      }
    }
  } catch (error) {
    base.error =
      error instanceof Error
        ? error.message
        : "تعذر الاتصال بخوادم Meta للتحقق من الحالة";
  }

  return base;
}

export async function fetchWhatsAppMedia(
  mediaId: string,
  creds: WhatsAppCredentials,
): Promise<
  | { ok: true; data: ArrayBuffer; contentType: string }
  | { ok: false; error: string }
> {
  if (!creds.accessToken) {
    return { ok: false, error: "WhatsApp access token is missing" };
  }
  try {
    const metaRes = await fetch(
      `https://graph.facebook.com/${WHATSAPP_GRAPH_VERSION}/${encodeURIComponent(mediaId)}`,
      {
        headers: { Authorization: `Bearer ${creds.accessToken}` },
        cache: "no-store",
        signal: AbortSignal.timeout(12000),
      },
    );
    const metaJson = (await metaRes.json().catch(() => ({}))) as {
      url?: string;
      mime_type?: string;
      error?: { message?: string };
    };
    if (!metaRes.ok || !metaJson.url) {
      return {
        ok: false,
        error: metaJson.error?.message || `Meta media lookup HTTP ${metaRes.status}`,
      };
    }

    const fileRes = await fetch(metaJson.url, {
      headers: { Authorization: `Bearer ${creds.accessToken}` },
      cache: "no-store",
      signal: AbortSignal.timeout(20000),
    });
    if (!fileRes.ok) {
      return { ok: false, error: `Meta media download HTTP ${fileRes.status}` };
    }
    const data = await fileRes.arrayBuffer();
    return {
      ok: true,
      data,
      contentType:
        metaJson.mime_type ||
        fileRes.headers.get("content-type") ||
        "application/octet-stream",
    };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Failed to fetch media",
    };
  }
}

export async function fetchWhatsAppTemplates(
  creds: WhatsAppCredentials,
): Promise<Array<{ name: string; language: string; status: string; category: string }>> {
  const presets = [
    { name: "hello_world", language: "en_US", status: "APPROVED", category: "UTILITY" },
  ];
  if (!creds.accessToken || !creds.phoneNumberId) return presets;
  try {
    const wabaRes = await fetch(
      `https://graph.facebook.com/${WHATSAPP_GRAPH_VERSION}/${creds.phoneNumberId}?fields=whatsapp_business_account`,
      {
        headers: { Authorization: `Bearer ${creds.accessToken}` },
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
      },
    );
    if (!wabaRes.ok) return presets;
    const wabaData = (await wabaRes.json().catch(() => ({}))) as {
      whatsapp_business_account?: { id?: string };
    };
    const wabaId = wabaData.whatsapp_business_account?.id;
    if (!wabaId) return presets;

    const tplRes = await fetch(
      `https://graph.facebook.com/${WHATSAPP_GRAPH_VERSION}/${wabaId}/message_templates?fields=name,language,status,category&limit=25`,
      {
        headers: { Authorization: `Bearer ${creds.accessToken}` },
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
      },
    );
    if (!tplRes.ok) return presets;
    const tplJson = (await tplRes.json().catch(() => ({}))) as {
      data?: Array<{ name: string; language: string; status: string; category: string }>;
    };
    const approved = (tplJson.data ?? []).filter((t) => t.status === "APPROVED");
    return approved.length ? approved : presets;
  } catch {
    return presets;
  }
}

export async function transcribeAudioWithGemini(
  data: ArrayBuffer,
  mimeType: string,
): Promise<string | null> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || data.byteLength === 0 || data.byteLength > 8 * 1024 * 1024) {
    return null;
  }
  const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
  const base64 = Buffer.from(data).toString("base64");
  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                {
                  text: "Transcribe this voice note accurately in its spoken language (likely Arabic or English). Return only the transcript text with no extra commentary.",
                },
                {
                  inlineData: {
                    mimeType: mimeType.split(";")[0].trim() || "audio/ogg",
                    data: base64,
                  },
                },
              ],
            },
          ],
        }),
        signal: AbortSignal.timeout(20000),
      },
    );
    if (!response.ok) return null;
    const json = (await response.json().catch(() => ({}))) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    return json.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || null;
  } catch {
    return null;
  }
}
