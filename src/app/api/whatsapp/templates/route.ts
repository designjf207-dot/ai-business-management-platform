import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import {
  fetchWhatsAppTemplates,
  resolveWhatsAppCredentials,
} from "@/lib/whatsapp";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const auth = await requireAuth();
    const creds = resolveWhatsAppCredentials(auth.company);
    const templates = await fetchWhatsAppTemplates(creds);
    return NextResponse.json({ templates });
  } catch {
    return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
  }
}
