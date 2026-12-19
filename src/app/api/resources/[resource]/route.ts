import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { createResource, isResource, listResource } from "@/lib/resource-service";

type Context = { params: Promise<{ resource: string }> };

export async function GET(_request: Request, context: Context) {
  try {
    const { resource } = await context.params;
    if (!isResource(resource)) return NextResponse.json({ error: "المورد غير معروف" }, { status: 404 });
    const auth = await requireAuth();
    const records = await listResource(resource, auth.user.companyId);
    return NextResponse.json({ records });
  } catch (error) {
    const unauthorized = error instanceof Error && error.message === "UNAUTHORIZED";
    return NextResponse.json({ error: unauthorized ? "الجلسة منتهية" : "تعذر تحميل البيانات" }, { status: unauthorized ? 401 : 500 });
  }
}

export async function POST(request: Request, context: Context) {
  try {
    const { resource } = await context.params;
    if (!isResource(resource)) return NextResponse.json({ error: "المورد غير معروف" }, { status: 404 });
    const auth = await requireAuth();
    const record = await createResource(resource, auth.user.companyId, await request.json());
    return NextResponse.json({ record }, { status: 201 });
  } catch (error) {
    const unauthorized = error instanceof Error && error.message === "UNAUTHORIZED";
    const message = error instanceof Error ? error.message : "تعذر إنشاء السجل";
    return NextResponse.json({ error: unauthorized ? "الجلسة منتهية" : message }, { status: unauthorized ? 401 : 400 });
  }
}
