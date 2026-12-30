import { and, eq, gt } from "drizzle-orm";
import { db } from "@/db";
import { idempotencyKeys } from "@/db/schema";

const DEFAULT_TTL_HOURS = 24;

export function extractIdempotencyKey(request: Request): string {
  const raw = request.headers.get("idempotency-key") || request.headers.get("x-idempotency-key") || "";
  const cleaned = raw.trim();
  if (!cleaned || cleaned.length > 128) return "";
  if (!/^[A-Za-z0-9_.:-]+$/.test(cleaned)) return "";
  return cleaned;
}

export async function getIdempotencyReplay(companyId: string, key: string, resource: string) {
  if (!key) return null;
  try {
    const [row] = await db
      .select()
      .from(idempotencyKeys)
      .where(
        and(
          eq(idempotencyKeys.companyId, companyId),
          eq(idempotencyKeys.key, key),
          eq(idempotencyKeys.resource, resource),
          gt(idempotencyKeys.expiresAt, new Date()),
        ),
      )
      .limit(1);
    return row ? { statusCode: row.statusCode, body: row.responseJson } : null;
  } catch {
    return null;
  }
}

export async function storeIdempotencyResult(params: {
  companyId: string;
  key: string;
  resource: string;
  statusCode: number;
  body: unknown;
  ttlHours?: number;
}) {
  if (!params.key) return;
  try {
    const expiresAt = new Date(Date.now() + (params.ttlHours ?? DEFAULT_TTL_HOURS) * 3600000);
    await db
      .insert(idempotencyKeys)
      .values({
        companyId: params.companyId,
        key: params.key,
        resource: params.resource,
        statusCode: params.statusCode,
        responseJson: params.body,
        expiresAt,
      })
      .onConflictDoNothing();
  } catch {
    // Non-blocking fallback if table is not yet migrated
  }
}
