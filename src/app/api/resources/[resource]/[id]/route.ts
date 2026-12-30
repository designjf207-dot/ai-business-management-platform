import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  appointments,
  clients,
  conversations,
  invoices,
  orders,
  tasks,
} from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { writeAuditLog } from "@/lib/audit";
import { assertPermission, resourcePermission } from "@/lib/permissions";
import { deleteResource, isResource, updateResource } from "@/lib/resource-service";
import type { ResourceName } from "@/lib/types";

type Context = { params: Promise<{ resource: string; id: string }> };

function tableFor(resource: ResourceName) {
  return { clients, orders, invoices, conversations, appointments, tasks }[resource];
}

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

export async function PATCH(request: Request, context: Context) {
  try {
    const { resource, id } = await context.params;
    if (!isResource(resource)) {
      return NextResponse.json({ error: "المورد غير معروف" }, { status: 404 });
    }
    const auth = await requireAuth();
    assertPermission(auth.user.role, resourcePermission(resource, "write"));

    const table = tableFor(resource);
    const [before] = await db
      .select()
      .from(table)
      .where(and(eq(table.id, id), eq(table.companyId, auth.user.companyId)))
      .limit(1);
    if (!before) {
      return NextResponse.json({ error: "السجل غير موجود" }, { status: 404 });
    }

    const record = await updateResource(resource, auth.user.companyId, id, await request.json());
    if (!record) {
      return NextResponse.json({ error: "السجل غير موجود" }, { status: 404 });
    }

    await writeAuditLog({
      companyId: auth.user.companyId,
      actorUserId: auth.user.id,
      actorName: auth.user.name,
      entityType: resource,
      entityId: id,
      action: "update",
      before,
      after: record,
    });

    return NextResponse.json({ record });
  } catch (error) {
    return errorResponse(error, "تعذر تحديث السجل", 400);
  }
}

export async function DELETE(_request: Request, context: Context) {
  try {
    const { resource, id } = await context.params;
    if (!isResource(resource)) {
      return NextResponse.json({ error: "المورد غير معروف" }, { status: 404 });
    }
    const auth = await requireAuth();
    assertPermission(auth.user.role, resourcePermission(resource, "delete"));

    const table = tableFor(resource);
    const [before] = await db
      .select()
      .from(table)
      .where(and(eq(table.id, id), eq(table.companyId, auth.user.companyId)))
      .limit(1);
    if (!before) {
      return NextResponse.json({ error: "السجل غير موجود" }, { status: 404 });
    }

    const record = await deleteResource(resource, auth.user.companyId, id);
    if (!record) {
      return NextResponse.json({ error: "السجل غير موجود" }, { status: 404 });
    }

    await writeAuditLog({
      companyId: auth.user.companyId,
      actorUserId: auth.user.id,
      actorName: auth.user.name,
      entityType: resource,
      entityId: id,
      action: "delete",
      before,
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error, "تعذر حذف السجل", 500);
  }
}
