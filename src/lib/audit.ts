import { db } from "@/db";
import { auditLogs } from "@/db/schema";

const REDACTED_KEYS = new Set([
  "password",
  "passwordHash",
  "password_hash",
  "whatsappAccessToken",
  "whatsapp_access_token",
  "whatsappAppSecret",
  "whatsapp_app_secret",
  "token",
  "secret",
  "apiKey",
]);

export function sanitizeForAudit(value: unknown): unknown {
  if (value === null || value === undefined) return value ?? null;
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.slice(0, 50).map(sanitizeForAudit);
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (REDACTED_KEYS.has(k)) {
        out[k] = v ? "[REDACTED]" : "";
      } else {
        out[k] = sanitizeForAudit(v);
      }
    }
    return out;
  }
  return value;
}

export async function writeAuditLog(params: {
  companyId: string;
  actorUserId?: string | null;
  actorName?: string;
  entityType: string;
  entityId: string;
  action: "create" | "update" | "delete" | "settings_update";
  before?: unknown;
  after?: unknown;
}) {
  try {
    await db.insert(auditLogs).values({
      companyId: params.companyId,
      actorUserId: params.actorUserId ?? null,
      actorName: params.actorName || "النظام",
      entityType: params.entityType,
      entityId: params.entityId,
      action: params.action,
      beforeJson: params.before !== undefined ? sanitizeForAudit(params.before) : null,
      afterJson: params.after !== undefined ? sanitizeForAudit(params.after) : null,
    });
  } catch {
    // Non-blocking: never fail primary business write if audit table isn't migrated yet
  }
}
