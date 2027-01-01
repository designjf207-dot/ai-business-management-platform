import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { companies } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { writeAuditLog } from "@/lib/audit";
import { assertPermission, canManagePlatformSettings } from "@/lib/permissions";
import { DEMO_EMAIL, safeCompany } from "@/lib/workspace";
import {
  exchangeLongLivedToken,
  inspectWhatsAppConnection,
} from "@/lib/whatsapp";
import {
  resolveWhatsAppCredentialsForCompany,
  savePlatformWhatsAppConfig,
} from "@/lib/platform";

export async function PATCH(request: Request) {
  try {
    const auth = await requireAuth();
    assertPermission(auth.user.role, "company:manage");
    const body = await request.json();

    const taxRateNum =
      body.taxRate !== undefined ? Number(body.taxRate) : undefined;
    const clampedTaxRate =
      taxRateNum !== undefined && Number.isFinite(taxRateNum)
        ? String(Math.min(100, Math.max(0, taxRateNum)))
        : undefined;

    const incomingPrefs =
      body.preferences && typeof body.preferences === "object" && !Array.isArray(body.preferences)
        ? (body.preferences as Record<string, unknown>)
        : null;
    const currentPrefs =
      auth.company.preferences && typeof auth.company.preferences === "object"
        ? auth.company.preferences
        : {};
    const mergedPrefs: Record<string, unknown> | undefined =
      incomingPrefs || body.taxNumber !== undefined || body.showMudeerBranding !== undefined
        ? {
            ...currentPrefs,
            ...(incomingPrefs ?? {}),
            ...(body.taxNumber !== undefined
              ? { taxNumber: String(body.taxNumber).trim().slice(0, 30) }
              : {}),
            ...(body.showMudeerBranding !== undefined
              ? { showMudeerBranding: Boolean(body.showMudeerBranding) }
              : {}),
          }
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
      ...(mergedPrefs !== undefined ? { preferences: mergedPrefs } : {}),
      ...(body.autoReminders !== undefined
        ? { autoReminders: Boolean(body.autoReminders) }
        : {}),
      ...(body.autoReplies !== undefined
        ? { autoReplies: Boolean(body.autoReplies) }
        : {}),
      ...(body.autoFollowups !== undefined
        ? { autoFollowups: Boolean(body.autoFollowups) }
        : {}),
      ...(body.autoWhatsappAiReply !== undefined
        ? { autoWhatsappAiReply: Boolean(body.autoWhatsappAiReply) }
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
      ...(body.whatsappAppId !== undefined
        ? { whatsappAppId: String(body.whatsappAppId).trim() }
        : {}),
      ...(body.whatsappAutoReminders !== undefined
        ? { whatsappAutoReminders: Boolean(body.whatsappAutoReminders) }
        : {}),
    };

    // Only overwrite secrets if a non-empty value was explicitly provided
    let tokenChanged = false;
    if (typeof body.whatsappAccessToken === "string" && body.whatsappAccessToken.trim()) {
      patch.whatsappAccessToken = body.whatsappAccessToken.trim();
      tokenChanged = true;
    } else if (body.clearWhatsappAccessToken === true) {
      patch.whatsappAccessToken = "";
      patch.whatsappTokenType = "";
      patch.whatsappTokenExpiresAt = null;
    }

    let secretChanged = false;
    if (typeof body.whatsappAppSecret === "string" && body.whatsappAppSecret.trim()) {
      patch.whatsappAppSecret = body.whatsappAppSecret.trim();
      secretChanged = true;
    } else if (body.clearWhatsappAppSecret === true) {
      patch.whatsappAppSecret = "";
    }

    const appIdChanged = body.whatsappAppId !== undefined;
    let tokenUpgrade: { upgraded: boolean; message: string; tokenType?: string } | null = null;

    if (tokenChanged || secretChanged || appIdChanged) {
      const merged = {
        ...auth.company,
        whatsappPhoneNumberId:
          patch.whatsappPhoneNumberId ?? auth.company.whatsappPhoneNumberId,
        whatsappAccessToken:
          patch.whatsappAccessToken ?? auth.company.whatsappAccessToken,
        whatsappAppId: patch.whatsappAppId ?? auth.company.whatsappAppId,
        whatsappAppSecret:
          patch.whatsappAppSecret ?? auth.company.whatsappAppSecret,
      };
      const { creds } = await resolveWhatsAppCredentialsForCompany(merged);
      if (creds.accessToken && creds.phoneNumberId) {
        let report = await inspectWhatsAppConnection(creds);
        // Auto-upgrade short-lived tokens to 60-day long-lived when App ID + Secret exist!
        if (
          report.tokenValid &&
          !report.tokenIsPermanent &&
          report.tokenType !== "long_lived" &&
          creds.appId &&
          creds.appSecret
        ) {
          const exchanged = await exchangeLongLivedToken(
            creds.accessToken,
            creds.appId,
            creds.appSecret,
          );
          if (exchanged.ok) {
            patch.whatsappAccessToken = exchanged.accessToken;
            const upgradedCreds = { ...creds, accessToken: exchanged.accessToken };
            report = await inspectWhatsAppConnection(upgradedCreds);
            if (!report.tokenExpiresAt && exchanged.expiresIn) {
              report.tokenExpiresAt = new Date(
                Date.now() + exchanged.expiresIn * 1000,
              ).toISOString();
              report.tokenType = "long_lived";
              report.daysRemaining = Math.floor(exchanged.expiresIn / 86400);
            }
            tokenUpgrade = {
              upgraded: true,
              tokenType: "long_lived",
              message: `تمت ترقية رمز الوصول تلقائياً إلى رمز طويل الأمد صالح لـ ${report.daysRemaining ?? 60} يوماً`,
            };
          } else {
            tokenUpgrade = {
              upgraded: false,
              tokenType: report.tokenType,
              message: `حُفظ الرمز لكن تعذرت الترقية التلقائية: ${exchanged.error}`,
            };
          }
        } else if (report.tokenValid && report.tokenIsPermanent) {
          tokenUpgrade = {
            upgraded: false,
            tokenType: "permanent",
            message: "تم التحقق: رمز دائم (System User) لا ينتهي أبداً",
          };
        } else if (report.tokenValid && report.tokenType === "temporary" && !report.canAutoUpgrade) {
          tokenUpgrade = {
            upgraded: false,
            tokenType: "temporary",
            message:
              "تم حفظ رمز مؤقت. أضف App ID وApp Secret لتحويله تلقائياً إلى 60 يوماً، أو استخدم System User Token دائم.",
          };
        }

        patch.whatsappTokenType =
          report.tokenType === "unknown"
            ? report.tokenIsPermanent
              ? "permanent"
              : ""
            : report.tokenType;
        patch.whatsappTokenExpiresAt = report.tokenExpiresAt
          ? new Date(report.tokenExpiresAt)
          : null;
        patch.whatsappTokenLastCheckedAt = new Date();
      }
    }

    const applyToAll = body.applyToAllCompanies === true;
    const isDemo = auth.user.email.toLowerCase() === DEMO_EMAIL;
    const canApplyPlatform = canManagePlatformSettings(auth.user);
    let appliedPlatformWide = false;

    if (applyToAll && canApplyPlatform && (tokenChanged || secretChanged || appIdChanged || body.whatsappPhoneNumberId !== undefined)) {
      const effectivePhoneId =
        patch.whatsappPhoneNumberId ||
        auth.company.whatsappPhoneNumberId ||
        process.env.WHATSAPP_PHONE_NUMBER_ID?.trim() ||
        "";
      await savePlatformWhatsAppConfig({
        ...(effectivePhoneId ? { phoneNumberId: effectivePhoneId } : {}),
        ...(patch.whatsappAccessToken ? { accessToken: patch.whatsappAccessToken } : {}),
        ...(patch.whatsappAppId ? { appId: patch.whatsappAppId } : {}),
        ...(patch.whatsappAppSecret ? { appSecret: patch.whatsappAppSecret } : {}),
        ...(patch.whatsappTokenType !== undefined ? { tokenType: patch.whatsappTokenType } : {}),
        ...(patch.whatsappTokenExpiresAt !== undefined
          ? { tokenExpiresAt: patch.whatsappTokenExpiresAt }
          : {}),
        tokenLastCheckedAt: new Date(),
        sharedEnabled: true,
      });
      appliedPlatformWide = true;
    }

    let record = auth.company;
    if (Object.keys(patch).length > 0) {
      const [updated] = await db
        .update(companies)
        .set(patch)
        .where(eq(companies.id, auth.user.companyId))
        .returning();
      if (updated) record = updated;
      await writeAuditLog({
        companyId: auth.user.companyId,
        actorUserId: auth.user.id,
        actorName: auth.user.name,
        entityType: "company",
        entityId: auth.user.companyId,
        action: "settings_update",
        before: safeCompany(auth.company),
        after: safeCompany(record),
      });
    }

    return NextResponse.json({
      record: safeCompany(record),
      tokenUpgrade,
      appliedPlatformWide,
      platformBlockedForDemo: applyToAll && (isDemo || !canApplyPlatform),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "الجلسة منتهية" }, { status: 401 });
    }
    if (message === "FORBIDDEN") {
      return NextResponse.json({ error: "ليس لديك صلاحية تعديل إعدادات الشركة" }, { status: 403 });
    }
    return NextResponse.json({ error: "تعذر حفظ الإعدادات" }, { status: 500 });
  }
}
