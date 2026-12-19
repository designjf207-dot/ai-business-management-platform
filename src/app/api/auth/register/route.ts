import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { activities, companies, tasks, users } from "@/db/schema";
import { createSession, hashPassword } from "@/lib/auth";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const name = String(body.name || "").trim();
    const companyName = String(body.companyName || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    if (name.length < 2 || companyName.length < 2) return NextResponse.json({ error: "أدخل الاسم واسم الشركة بوضوح" }, { status: 400 });
    if (!/^\S+@\S+\.\S+$/.test(email)) return NextResponse.json({ error: "أدخل بريداً إلكترونياً صالحاً" }, { status: 400 });
    if (password.length < 8) return NextResponse.json({ error: "كلمة المرور يجب أن تكون 8 أحرف على الأقل" }, { status: 400 });
    const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
    if (existing) return NextResponse.json({ error: "يوجد حساب مسجل بهذا البريد بالفعل" }, { status: 409 });
    const user = await db.transaction(async (tx) => {
      const [company] = await tx.insert(companies).values({ name: companyName, legalName: companyName, industry: String(body.industry || "services"), plan: "starter", aiCredits: 100, aiMonthlyLimit: 100 }).returning();
      const [created] = await tx.insert(users).values({ companyId: company.id, name, email, passwordHash: hashPassword(password), title: "مالك الشركة" }).returning();
      await tx.insert(tasks).values({ companyId: company.id, title: "أكمل إعداد مساحة العمل", description: "أضف أول عميل، ثم أنشئ طلباً أو فاتورة. يمكنك تعديل إعدادات التذكير من صفحة الإعدادات.", category: "onboarding", priority: "normal", dueAt: new Date(Date.now() + 86400000), assignedTo: name, source: "system" });
      await tx.insert(activities).values({ companyId: company.id, type: "workspace", title: "مساحة العمل جاهزة", description: `أهلاً ${name}، تم إنشاء حساب ${companyName} بنجاح.`, actor: "المدير الذكي", isAi: true });
      return created;
    });
    await createSession(user.id);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "تعذر إنشاء الحساب، حاول مرة أخرى" }, { status: 500 });
  }
}
