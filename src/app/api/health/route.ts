import { db } from "@/db";
import { sql } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET() {
  const startedAt = Date.now();
  try {
    await db.execute(sql`select 1`);
    const latencyMs = Date.now() - startedAt;
    return Response.json(
      {
        ok: true,
        status: "healthy",
        db: "connected",
        latencyMs,
        version: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) || "local",
        timestamp: new Date().toISOString(),
      },
      {
        status: 200,
        headers: { "Cache-Control": "no-store, max-age=0" },
      },
    );
  } catch {
    return Response.json(
      {
        ok: false,
        status: "degraded",
        db: "unreachable",
        latencyMs: Date.now() - startedAt,
        timestamp: new Date().toISOString(),
      },
      {
        status: 503,
        headers: { "Cache-Control": "no-store, max-age=0" },
      },
    );
  }
}
