import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { createSession } from "@/lib/auth";
import { ensureDemoData, DEMO_EMAIL } from "@/db/seed";

export async function POST() {
  try {
    await ensureDemoData();
    const [user] = await db.select().from(users).where(eq(users.email, DEMO_EMAIL)).limit(1);
    if (!user) return NextResponse.json({ error: "تعذر تجهيز الحساب التجريبي" }, { status: 500 });
    await createSession(user.id);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "تعذر تشغيل العرض التجريبي" }, { status: 500 });
  }
}
