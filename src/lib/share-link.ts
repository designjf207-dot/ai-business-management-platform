import crypto from "node:crypto";

export interface ShareTokenPayload {
  id: string;
  co: string;
  exp: number;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function getSigningKey(): Buffer {
  const raw =
    process.env.SHARE_LINK_SECRET ||
    process.env.SESSION_SECRET ||
    process.env.AUTH_SECRET ||
    process.env.DATABASE_URL ||
    "";
  if (!raw.trim()) {
    throw new Error("SHARE_LINK_SECRET_UNAVAILABLE");
  }
  return crypto.createHash("sha256").update(`mudeer-doc-share:v1:${raw}`).digest();
}

export function createDocumentShareToken(
  invoiceId: string,
  companyId: string,
  ttlDays = 30,
  now = Date.now(),
): { token: string; expiresAt: string } {
  const exp = now + Math.max(1, Math.min(365, ttlDays)) * 86_400_000;
  const payload: ShareTokenPayload = { id: invoiceId, co: companyId, exp };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", getSigningKey())
    .update(encoded)
    .digest("base64url");
  return {
    token: `${encoded}.${sig}`,
    expiresAt: new Date(exp).toISOString(),
  };
}

export function verifyDocumentShareToken(
  token: string,
  now = Date.now(),
): ShareTokenPayload | null {
  try {
    const trimmed = token.trim();
    const dot = trimmed.indexOf(".");
    if (dot <= 0 || dot !== trimmed.lastIndexOf(".")) return null;
    const encoded = trimmed.slice(0, dot);
    const sig = trimmed.slice(dot + 1);
    if (!encoded || !sig) return null;

    const expectedSig = crypto
      .createHmac("sha256", getSigningKey())
      .update(encoded)
      .digest();
    const providedSig = Buffer.from(sig, "base64url");
    if (expectedSig.length !== providedSig.length) return null;
    if (!crypto.timingSafeEqual(expectedSig, providedSig)) return null;

    const decoded = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8"),
    ) as Partial<ShareTokenPayload>;

    if (
      typeof decoded.id !== "string" ||
      typeof decoded.co !== "string" ||
      typeof decoded.exp !== "number"
    ) {
      return null;
    }
    if (!UUID_REGEX.test(decoded.id) || !UUID_REGEX.test(decoded.co)) return null;
    if (decoded.exp < now) return null;

    return { id: decoded.id, co: decoded.co, exp: decoded.exp };
  } catch {
    return null;
  }
}
