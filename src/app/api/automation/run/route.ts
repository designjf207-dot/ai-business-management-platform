import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { runAutomation } from "@/lib/automation";

export async function POST() {
  try {
    const auth = await requireAuth();
    const result = await runAutomation(auth.user.companyId);
    return NextResponse.json(result);
  } catch {
    return NextResponse.json({ error: "تعذر تشغيل الأتمتة" }, { status: 401 });
  }
}
