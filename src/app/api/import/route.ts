import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { clients } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { writeAuditLog } from "@/lib/audit";
import { assertPermission } from "@/lib/permissions";
import { normalizeInstagramHandle } from "@/lib/utils";
import { toAsciiDigits } from "@/lib/whatsapp";

export async function POST(request: Request) {
  try {
    const auth = await requireAuth();
    assertPermission(auth.user.role, "clients:write");
    const cid = auth.user.companyId;
    const body = (await request.json()) as {
      rows?: Array<{
        name?: string;
        companyName?: string;
        phone?: string;
        email?: string;
        instagramHandle?: string;
        notes?: string;
      }>;
      skipDuplicates?: boolean;
    };

    const rows = Array.isArray(body.rows) ? body.rows.slice(0, 200) : [];
    if (!rows.length) return NextResponse.json({ error: "لا توجد صفوف للاستيراد" }, { status: 400 });

    const existing = await db
      .select({ phone: clients.phone, email: clients.email, companyName: clients.companyName })
      .from(clients)
      .where(eq(clients.companyId, cid));

    const existingPhones = new Set(existing.map((c) => c.phone.replace(/[^\d]/g, "").slice(-9)).filter((x) => x.length >= 7));
    const existingEmails = new Set(existing.map((c) => c.email.trim().toLowerCase()).filter(Boolean));

    const toInsert: Array<typeof clients.$inferInsert> = [];
    let skipped = 0;

    for (const r of rows) {
      const name = String(r.name || r.companyName || "").trim();
      const companyName = String(r.companyName || r.name || "").trim();
      if (!name || !companyName) {
        skipped += 1;
        continue;
      }
      const rawPhone = toAsciiDigits(String(r.phone || "")).replace(/[^\d+]/g, "");
      const phoneKey = rawPhone.replace(/[^\d]/g, "").slice(-9);
      const email = String(r.email || "").trim().toLowerCase();

      if (body.skipDuplicates !== false) {
        if ((phoneKey.length >= 7 && existingPhones.has(phoneKey)) || (email && existingEmails.has(email))) {
          skipped += 1;
          continue;
        }
      }
      if (phoneKey.length >= 7) existingPhones.add(phoneKey);
      if (email) existingEmails.add(email);

      toInsert.push({
        companyId: cid,
        name,
        companyName,
        phone: rawPhone ? (rawPhone.startsWith("+") ? rawPhone : `+${rawPhone}`) : "",
        email,
        instagramHandle: normalizeInstagramHandle(String(r.instagramHandle || "")),
        source: "import",
        status: "lead",
        segment: "standard",
        notes: String(r.notes || "").trim(),
      });
    }

    if (toInsert.length > 0) {
      await db.insert(clients).values(toInsert);
      await writeAuditLog({
        companyId: cid,
        actorUserId: auth.user.id,
        actorName: auth.user.name,
        entityType: "client_import",
        entityId: `${toInsert.length}`,
        action: "create",
        after: { imported: toInsert.length, skipped },
      });
    }

    return NextResponse.json({ ok: true, imported: toInsert.length, skipped });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "تعذر الاستيراد" }, { status: 400 });
  }
}
