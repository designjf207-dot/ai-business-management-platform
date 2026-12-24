import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { companies } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { DEMO_EMAIL, safeCompany } from "@/lib/workspace";
import {
  exchangeLongLivedToken,
  inspectWhatsAppConnection,
} from "@/lib/whatsapp";
import {
  resolveWhatsAppCredentialsForCompany,
  savePlatformWhatsAppConfig,
} from "@/lib/platform";

export async function POST(request: Request) {
  try {
    const auth = await requireAuth();
    const body = (await request.json().catch(() => ({}))) as {
      accessToken?: string;
      appId?: string;
      appSecret?: string;
      applyToAllCompanies?: boolean;
    };

    const rawToken =
      body.accessToken?.trim() || auth.company.whatsappAccessToken?.trim() || "";
    const appId =
      body.appId?.trim() ||
      auth.company.whatsappAppId?.trim() ||
      process.env.WHATSAPP_APP_ID?.trim() ||
      "";
    const appSecret =
      body.appSecret?.trim() ||
      auth.company.whatsappAppSecret?.trim() ||
      process.env.WHATSAPP_APP_SECRET?.trim() ||
      "";

    const { creds } = await resolveWhatsAppCredentialsForCompany({
      ...auth.company,
      whatsappAccessToken: rawToken || auth.company.whatsappAccessToken,
      whatsappAppId: appId || auth.company.whatsappAppId,
      whatsappAppSecret: appSecret || auth.company.whatsappAppSecret,
    });

    if (!creds.accessToken) {
      return NextResponse.json(
        { error: "أدخل رمز وصول واتساب أولاً." },
        { status: 400 },
      );
    }

    if (!creds.appId || !creds.appSecret) {
      return NextResponse.json(
        {
          error:
            "لتحويل الرمز المؤقت تلقائياً إلى 60 يوماً، أدخل App ID وApp Secret من لوحة Meta (إعدادات التطبيق ← أساسي).",
        },
        { status: 400 },
      );
    }

    const exchanged = await exchangeLongLivedToken(
      creds.accessToken,
      creds.appId,
      creds.appSecret,
    );
    if (!exchanged.ok) {
      return NextResponse.json({ error: exchanged.error }, { status: 400 });
    }

    const report = await inspectWhatsAppConnection({
      ...creds,
      accessToken: exchanged.accessToken,
    });

    const expiresAt = report.tokenExpiresAt
      ? new Date(report.tokenExpiresAt)
      : exchanged.expiresIn
        ? new Date(Date.now() + exchanged.expiresIn * 1000)
        : null;

    const tokenType = report.tokenIsPermanent ? "permanent" : "long_lived";

    const [updated] = await db
      .update(companies)
      .set({
        whatsappAccessToken: exchanged.accessToken,
        ...(body.appId?.trim() ? { whatsappAppId: body.appId.trim() } : {}),
        ...(body.appSecret?.trim() ? { whatsappAppSecret: body.appSecret.trim() } : {}),
        whatsappTokenType: tokenType,
        whatsappTokenExpiresAt: expiresAt,
        whatsappTokenLastCheckedAt: new Date(),
      })
      .where(eq(companies.id, auth.user.companyId))
      .returning();

    const isDemo = auth.user.email.toLowerCase() === DEMO_EMAIL;
    let appliedPlatformWide = false;
    if (body.applyToAllCompanies === true && !isDemo) {
      await savePlatformWhatsAppConfig({
        ...(creds.phoneNumberId ? { phoneNumberId: creds.phoneNumberId } : {}),
        accessToken: exchanged.accessToken,
        ...(creds.appId ? { appId: creds.appId } : {}),
        ...(creds.appSecret ? { appSecret: creds.appSecret } : {}),
        tokenType,
        tokenExpiresAt: expiresAt,
        tokenLastCheckedAt: new Date(),
        sharedEnabled: true,
      });
      appliedPlatformWide = true;
    }

    const days = expiresAt
      ? Math.max(0, Math.floor((expiresAt.getTime() - Date.now()) / 86400000))
      : null;

    return NextResponse.json({
      ok: true,
      tokenType,
      appliedPlatformWide,
      expiresAt: expiresAt?.toISOString() || null,
      daysRemaining: days,
      message:
        tokenType === "permanent"
          ? `تم الحفظ${appliedPlatformWide ? " على المنصة كاملة" : ""} — رمز دائم لا ينتهي أبداً.`
          : `تمت ترقية الرمز بنجاح${appliedPlatformWide ? " على المنصة كاملة" : ""} إلى رمز طويل الأمد صالح لـ ${days ?? 60} يوماً.`,
      record: safeCompany(updated),
      whatsapp: report,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "تعذرت ترقية الرمز" },
      { status: 500 },
    );
  }
}
