import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { companies } from "@/db/schema";
import { requireAuth } from "@/lib/auth";

export async function PATCH(request: Request) {
  try {
    const auth = await requireAuth();
    const body = await request.json();
    const [record] = await db.update(companies).set({
      ...(body.name !== undefined ? { name: String(body.name).trim() || auth.company.name } : {}),
      ...(body.legalName !== undefined ? { legalName: String(body.legalName).trim() || auth.company.legalName } : {}),
      ...(body.industry !== undefined ? { industry: String(body.industry) } : {}),
      ...(body.currency !== undefined ? { currency: String(body.currency) } : {}),
      ...(body.language !== undefined ? { language: String(body.language) } : {}),
      ...(body.timezone !== undefined ? { timezone: String(body.timezone) } : {}),
      ...(body.autoReminders !== undefined ? { autoReminders: Boolean(body.autoReminders) } : {}),
      ...(body.autoReplies !== undefined ? { autoReplies: Boolean(body.autoReplies) } : {}),
      ...(body.reminderTone !== undefined ? { reminderTone: String(body.reminderTone) } : {}),
    }).where(eq(companies.id, auth.user.companyId)).returning();
    return NextResponse.json({ record });
  } catch {
    return NextResponse.json({ error: "تعذر حفظ الإعدادات" }, { status: 500 });
  }
}
