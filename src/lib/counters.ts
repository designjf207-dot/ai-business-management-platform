import { sql } from "drizzle-orm";
import { db } from "@/db";

export type CounterScope = "ORD" | "INV" | "QUO";

/**
 * Atomically allocates the next sequential document number per company & scope.
 * Uses PostgreSQL INSERT ... ON CONFLICT DO UPDATE RETURNING so concurrent requests
 * never collide on duplicate numbers.
 */
export async function nextAtomicDocumentNumber(
  companyId: string,
  scope: CounterScope,
  fallbackMax = 0,
): Promise<string> {
  const seed = Math.max(0, Math.floor(fallbackMax));
  const result = await db.execute(sql`
    INSERT INTO company_counters (company_id, scope, last_value, updated_at)
    VALUES (${companyId}::uuid, ${scope}, ${seed + 1}, NOW())
    ON CONFLICT (company_id, scope)
    DO UPDATE SET
      last_value = GREATEST(company_counters.last_value, ${seed}) + 1,
      updated_at = NOW()
    RETURNING last_value
  `);
  const row = (result as unknown as { rows?: Array<{ last_value?: number | string }> }).rows?.[0];
  const next = Number(row?.last_value || seed + 1);
  return `${scope}-${next}`;
}
