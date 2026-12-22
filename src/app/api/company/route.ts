import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { companies } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { safeCompany } from "@/lib/workspace";

export async function PATCH(request: Request) {
  try {
    const auth = await requireAuth();
    const body = await request.json();

    const taxRateNum =
      body.taxRate !== undefined ? Number(body.taxRate) : undefined;
    const clampedTaxRate =
      taxRateNum !== undefined && Number.isFinite(taxRateNum)
        ? String(Math.min(100, Math.max(0, taxRateNum)))
        : undefined;

    const patch: Partial<typeof companies.$inferInsert> = {
      ...(body.name !== undefined
        ? { name: String(body.name).trim() || auth.company.name }
        : {}),
      ...(body.legalName !== undefined
        ? { legalName: String(body.legalName).trim() || auth.company.legalName }
        : {}),
      ...(body.industry !== undefined ? { industry: String(body.industry) } : {}),
      ...(body.currency !== undefined ? { currency: String(body.currency) } : {}),
      ...(body.language !== undefined ? { language: String(body.language) } : {}),
      ...(body.timezone !== undefined ? { timezone: String(body.timezone) } : {}),
      ...(body.autoReminders !== undefined
        ? { autoReminders: Boolean(body.autoReminders) }
        : {}),
      ...(body.autoReplies !== undefined
        ? { autoReplies: Boolean(body.autoReplies) }
        : {}),
      ...(body.reminderTone !== undefined
        ? { reminderTone: String(body.reminderTone) }
        : {}),
      ...(clampedTaxRate !== undefined ? { taxRate: clampedTaxRate } : {}),
      ...(body.onboardingCompleted !== undefined
        ? { onboardingCompleted: Boolean(body.onboardingCompleted) }
        : {}),
      ...(body.whatsappPhoneNumberId !== undefined
        ? { whatsappPhoneNumberId: String(body.whatsappPhoneNumberId).trim() }
        : {}),
      ...(body.whatsappAutoReminders !== undefined
        ? { whatsappAutoReminders: Boolean(body.whatsappAutoReminders) }
        : {}),
    };

    // Only overwrite secrets if a non-empty value was explicitly provided
    if (typeof body.whatsappAccessToken === "string" && body.whatsappAccessToken.trim()) {
      patch.whatsappAccessToken = body.whatsappAccessToken.trim();
    } else if (body.clearWhatsappAccessToken === true) {
      patch.whatsappAccessToken = "";
    }

    if (typeof body.whatsappAppSecret === "string" && body.whatsappAppSecret.trim()) {
      patch.whatsappAppSecret = body.whatsappAppSecret.trim();
    } else if (body.clearWhatsappAppSecret === true) {
      patch.whatsappAppSecret = "";
    }

    const [record] = await db
      .update(companies)
      .set(patch)
      .where(eq(companies.id, auth.user.companyId))
      .returning();

    return NextResponse.json({ record: safeCompany(record) });
  } catch {
    return NextResponse.json({ error: "تعذر حفظ الإعدادات" }, { status: 500 });
  }
}
