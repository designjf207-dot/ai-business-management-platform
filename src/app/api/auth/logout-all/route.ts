import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { db } from "@/db";
import { sessions } from "@/db/schema";
import { requireAuth, SESSION_COOKIE } from "@/lib/auth";
import { DEMO_EMAIL } from "@/lib/workspace";

export async function POST() {
  try {
    const auth = await requireAuth();
    if (auth.user.email.toLowerCase() === DEMO_EMAIL) {
      return NextResponse.json(
        { error: "غير متاح للحساب التجريبي المشترك" },
        { status: 403 },
      );
    }

    await db.delete(sessions).where(eq(sessions.userId, auth.user.id));
    const cookieStore = await cookies();
    cookieStore.delete(SESSION_COOKIE);

    return NextResponse.json({ ok: true, revokedAll: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "الجلسة منتهية" }, { status: 401 });
    }
    return NextResponse.json({ error: "تعذر إنهاء الجلسات" }, { status: 500 });
  }
}
