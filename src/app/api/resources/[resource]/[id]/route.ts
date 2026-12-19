import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { deleteResource, isResource, updateResource } from "@/lib/resource-service";

type Context = { params: Promise<{ resource: string; id: string }> };

export async function PATCH(request: Request, context: Context) {
  try {
    const { resource, id } = await context.params;
    if (!isResource(resource)) return NextResponse.json({ error: "المورد غير معروف" }, { status: 404 });
    const auth = await requireAuth();
    const record = await updateResource(resource, auth.user.companyId, id, await request.json());
    if (!record) return NextResponse.json({ error: "السجل غير موجود" }, { status: 404 });
    return NextResponse.json({ record });
  } catch (error) {
    const unauthorized = error instanceof Error && error.message === "UNAUTHORIZED";
    const message = error instanceof Error ? error.message : "تعذر تحديث السجل";
    return NextResponse.json({ error: unauthorized ? "الجلسة منتهية" : message }, { status: unauthorized ? 401 : 400 });
  }
}

export async function DELETE(_request: Request, context: Context) {
  try {
    const { resource, id } = await context.params;
    if (!isResource(resource)) return NextResponse.json({ error: "المورد غير معروف" }, { status: 404 });
    const auth = await requireAuth();
    const record = await deleteResource(resource, auth.user.companyId, id);
    if (!record) return NextResponse.json({ error: "السجل غير موجود" }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (error) {
    const unauthorized = error instanceof Error && error.message === "UNAUTHORIZED";
    return NextResponse.json({ error: unauthorized ? "الجلسة منتهية" : "تعذر حذف السجل" }, { status: unauthorized ? 401 : 500 });
  }
}
