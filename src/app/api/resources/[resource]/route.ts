import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { writeAuditLog } from "@/lib/audit";
import {
  extractIdempotencyKey,
  getIdempotencyReplay,
  storeIdempotencyResult,
} from "@/lib/idempotency";
import { assertPermission, resourcePermission } from "@/lib/permissions";
import { createResource, isResource, listResource } from "@/lib/resource-service";

type Context = { params: Promise<{ resource: string }> };

function errorResponse(error: unknown, fallback: string, defaultStatus = 400) {
  const message = error instanceof Error ? error.message : fallback;
  if (message === "UNAUTHORIZED") {
    return NextResponse.json({ error: "الجلسة منتهية" }, { status: 401 });
  }
  if (message === "FORBIDDEN") {
    return NextResponse.json({ error: "ليس لديك صلاحية تنفيذ هذا الإجراء" }, { status: 403 });
  }
  return NextResponse.json({ error: message || fallback }, { status: defaultStatus });
}

export async function GET(_request: Request, context: Context) {
  try {
    const { resource } = await context.params;
    if (!isResource(resource)) {
      return NextResponse.json({ error: "المورد غير معروف" }, { status: 404 });
    }
    const auth = await requireAuth();
    assertPermission(auth.user.role, resourcePermission(resource, "read"));
    const records = await listResource(resource, auth.user.companyId);
    return NextResponse.json({ records });
  } catch (error) {
    return errorResponse(error, "تعذر تحميل البيانات", 500);
  }
}

export async function POST(request: Request, context: Context) {
  try {
    const { resource } = await context.params;
    if (!isResource(resource)) {
      return NextResponse.json({ error: "المورد غير معروف" }, { status: 404 });
    }
    const auth = await requireAuth();
    assertPermission(auth.user.role, resourcePermission(resource, "write"));

    const idemKey = extractIdempotencyKey(request);
    if (idemKey) {
      const replay = await getIdempotencyReplay(auth.user.companyId, idemKey, `POST:${resource}`);
      if (replay) {
        return NextResponse.json(replay.body, {
          status: replay.statusCode,
          headers: { "X-Idempotent-Replay": "true" },
        });
      }
    }

    const body = await request.json();
    const record = await createResource(resource, auth.user.companyId, body);
    const responseBody = { record };

    await writeAuditLog({
      companyId: auth.user.companyId,
      actorUserId: auth.user.id,
      actorName: auth.user.name,
      entityType: resource,
      entityId: record.id,
      action: "create",
      after: record,
    });

    if (idemKey) {
      await storeIdempotencyResult({
        companyId: auth.user.companyId,
        key: idemKey,
        resource: `POST:${resource}`,
        statusCode: 201,
        body: responseBody,
      });
    }

    return NextResponse.json(responseBody, { status: 201 });
  } catch (error) {
    return errorResponse(error, "تعذر إنشاء السجل", 400);
  }
}
