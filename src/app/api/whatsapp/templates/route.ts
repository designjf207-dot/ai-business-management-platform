import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { fetchWhatsAppTemplates } from "@/lib/whatsapp";
import { resolveWhatsAppCredentialsForCompany } from "@/lib/platform";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const auth = await requireAuth();
    const { creds } = await resolveWhatsAppCredentialsForCompany(auth.company);
    const templates = await fetchWhatsAppTemplates(creds);
    return NextResponse.json({ templates });
  } catch {
    return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
  }
}
