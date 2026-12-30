import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { writeAuditLog } from "@/lib/audit";
import { runAutomation } from "@/lib/automation";
import { assertPermission } from "@/lib/permissions";

export async function POST() {
  try {
    const auth = await requireAuth();
    assertPermission(auth.user.role, "automation:run");
    const result = await runAutomation(auth.user.companyId);
    await writeAuditLog({
      companyId: auth.user.companyId,
      actorUserId: auth.user.id,
      actorName: auth.user.name,
      entityType: "automation",
      entityId: auth.user.companyId,
      action: "update",
      after: result,
    });
    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "FORBIDDEN") {
      return NextResponse.json({ error: "ليس لديك صلاحية تشغيل الأتمتة" }, { status: 403 });
    }
    return NextResponse.json({ error: "تعذر تشغيل الأتمتة" }, { status: 401 });
  }
}
