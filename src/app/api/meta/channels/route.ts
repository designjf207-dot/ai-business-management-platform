import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { canManagePlatformSettings } from "@/lib/permissions";
import { DEMO_EMAIL } from "@/lib/workspace";
import {
  getPlatformWhatsAppRow,
  resolveWhatsAppCredentialsForCompany,
  savePlatformWhatsAppConfig,
} from "@/lib/platform";
import {
  discoverMetaPages,
  subscribeMetaPageWebhook,
} from "@/lib/meta-messaging";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const auth = await requireAuth();
    const { creds } = await resolveWhatsAppCredentialsForCompany(auth.company);
    const plat = await getPlatformWhatsAppRow();
    const origin = new URL(request.url).origin;

    const pages = creds.accessToken
      ? await discoverMetaPages(creds.accessToken)
      : [];

    return NextResponse.json({
      webhookUrl: `${origin}/api/webhooks/meta`,
      verifyTokenConfigured: Boolean(process.env.WHATSAPP_VERIFY_TOKEN),
      connected: {
        pageId: plat?.metaPageId || "",
        pageName: plat?.metaPageName || "",
        igId: plat?.metaIgId || "",
        igUsername: plat?.metaIgUsername || "",
        defaultInboundCompanyId: plat?.defaultInboundCompanyId || "",
      },
      pages,
    });
  } catch {
    return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuth();
    if (auth.user.email.toLowerCase() === DEMO_EMAIL || !canManagePlatformSettings(auth.user)) {
      return NextResponse.json(
        { error: "التفعيل العام لقنوات Meta متاح لمالك المنصة من داخل حساب شركته فقط." },
        { status: 403 },
      );
    }
    const body = (await request.json().catch(() => ({}))) as {
      pageId?: string;
      setAsDefaultInbound?: boolean;
    };

    if (body.setAsDefaultInbound === true && !body.pageId) {
      await savePlatformWhatsAppConfig({
        defaultInboundCompanyId: auth.user.companyId,
      });
      return NextResponse.json({
        ok: true,
        defaultInboundCompanyId: auth.user.companyId,
        message: `تم تعيين شركة «${auth.company.name}» لاستقبال جميع رسائل واتساب وماسنجر وإنستغرام الواردة افتراضياً ✅`,
      });
    }

    const pageId = String(body.pageId || "").trim();
    if (!pageId) {
      return NextResponse.json({ error: "معرّف الصفحة مطلوب" }, { status: 400 });
    }

    const { creds } = await resolveWhatsAppCredentialsForCompany(auth.company);
    if (!creds.accessToken) {
      return NextResponse.json(
        { error: "لا يوجد رمز وصول Meta مضبوط على المنصة." },
        { status: 400 },
      );
    }

    const result = await subscribeMetaPageWebhook(creds.accessToken, pageId);
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }

    await savePlatformWhatsAppConfig({
      metaPageId: result.pageId,
      metaPageName: result.pageName,
      metaIgId: result.igId,
      metaIgUsername: result.igUsername,
    });

    return NextResponse.json({
      ok: true,
      connected: result,
      message: result.igId
        ? `تم تفعيل ماسنجر وإنستغرام (@${result.igUsername}) لصفحة «${result.pageName}» بنجاح!`
        : `تم تفعيل استقبال رسائل ماسنجر لصفحة «${result.pageName}» بنجاح!`,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "تعذر تفعيل الصفحة" },
      { status: 500 },
    );
  }
}
