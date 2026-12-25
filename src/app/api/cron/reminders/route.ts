import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { companies, tasks } from "@/db/schema";
import { runAutomation } from "@/lib/automation";
import { inspectWhatsAppConnection } from "@/lib/whatsapp";
import {
  resolveWhatsAppCredentialsForCompany,
  savePlatformWhatsAppConfig,
} from "@/lib/platform";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const cronSecret = process.env.CRON_SECRET?.trim();
  if (cronSecret) {
    const authHeader = request.headers.get("authorization");
    if (authHeader !== `Bearer ${cronSecret}`) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  try {
    const allCompanies = await db.select().from(companies);
    const results = [];

    for (const company of allCompanies) {
      let reminders: Awaited<ReturnType<typeof runAutomation>> | null = null;
      if (company.autoReminders || company.autoFollowups) {
        reminders = await runAutomation(company.id);
      }

      // Proactive WhatsApp token health check & alert task before expiration
      let tokenHealth: string = "not_configured";
      const { creds } = await resolveWhatsAppCredentialsForCompany(company);
      if (creds.phoneNumberId && creds.accessToken) {
        const report = await inspectWhatsAppConnection(creds);
        const nextType =
          report.tokenType === "unknown"
            ? report.tokenIsPermanent
              ? "permanent"
              : company.whatsappTokenType
            : report.tokenType;
        const nextExpires = report.tokenExpiresAt
          ? new Date(report.tokenExpiresAt)
          : report.tokenIsPermanent
            ? null
            : undefined;
        if (creds.source === "platform") {
          await savePlatformWhatsAppConfig({
            tokenType: nextType || undefined,
            ...(nextExpires !== undefined ? { tokenExpiresAt: nextExpires } : {}),
            tokenLastCheckedAt: new Date(),
          }).catch(() => undefined);
        } else if (creds.source === "company") {
          await db
            .update(companies)
            .set({
              whatsappTokenType: nextType,
              ...(nextExpires !== undefined ? { whatsappTokenExpiresAt: nextExpires } : {}),
              whatsappTokenLastCheckedAt: new Date(),
            })
            .where(eq(companies.id, company.id))
            .catch(() => undefined);
        }

        const expiringSoon =
          report.tokenValid &&
          !report.tokenIsPermanent &&
          report.hoursRemaining !== null &&
          report.hoursRemaining <= 48;

        tokenHealth = !report.tokenValid
          ? "expired"
          : expiringSoon
            ? "expiring"
            : "valid";

        if (!report.tokenValid || expiringSoon) {
          const title = !report.tokenValid
            ? "عاجل: تجديد رمز وصول واتساب (متوقف حالياً)"
            : `تنبيه: رمز وصول واتساب ينتهي خلال ${Math.round(report.hoursRemaining || 0)} ساعة`;
          const existingOpen = await db
            .select({ id: tasks.id })
            .from(tasks)
            .where(
              and(
                eq(tasks.companyId, company.id),
                eq(tasks.source, "whatsapp_token_monitor"),
                eq(tasks.status, "open"),
              ),
            )
            .limit(1);
          if (!existingOpen.length) {
            await db.insert(tasks).values({
              companyId: company.id,
              title,
              description:
                "افتح صفحة الإعدادات وأدخل Permanent System User Token من Meta Business (أو فعّل الترقية التلقائية إلى 60 يوماً بإضافة App ID وApp Secret).",
              category: "operations",
              priority: !report.tokenValid ? "urgent" : "high",
              status: "open",
              dueAt: new Date(Date.now() + 6 * 3600000),
              assignedTo: "المدير",
              source: "whatsapp_token_monitor",
            });
          }
        }
      }

      results.push({
        companyId: company.id,
        name: company.name,
        reminders,
        tokenHealth,
      });
    }

    return NextResponse.json({
      ok: true,
      checked: allCompanies.length,
      ranAt: new Date().toISOString(),
      results,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Cron failed" },
      { status: 500 },
    );
  }
}
