import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { hashPassword, requireAuth, safeUser, verifyPassword } from "@/lib/auth";
import { DEMO_EMAIL } from "@/lib/workspace";

export async function PATCH(request: Request) {
  try {
    const auth = await requireAuth();
    const isDemo = auth.user.email.toLowerCase() === DEMO_EMAIL;
    const body = (await request.json().catch(() => ({}))) as {
      name?: string;
      title?: string;
      currentPassword?: string;
      newPassword?: string;
    };

    const patch: Partial<typeof users.$inferInsert> = {};

    if (body.name !== undefined) {
      const name = String(body.name).trim();
      if (name.length < 2) {
        return NextResponse.json(
          { error: "الاسم يجب أن يكون حرفين على الأقل" },
          { status: 400 },
        );
      }
      patch.name = name;
    }

    if (body.title !== undefined) {
      const title = String(body.title).trim();
      if (title) patch.title = title;
    }

    if (body.newPassword && String(body.newPassword).length > 0) {
      if (isDemo) {
        return NextResponse.json(
          { error: "لا يمكن تغيير كلمة مرور الحساب التجريبي العام" },
          { status: 403 },
        );
      }
      const current = String(body.currentPassword || "");
      const next = String(body.newPassword);
      if (next.length < 8) {
        return NextResponse.json(
          { error: "كلمة المرور الجديدة يجب أن تكون 8 أحرف على الأقل" },
          { status: 400 },
        );
      }
      if (!verifyPassword(current, auth.user.passwordHash)) {
        return NextResponse.json(
          { error: "كلمة المرور الحالية غير صحيحة" },
          { status: 400 },
        );
      }
      patch.passwordHash = hashPassword(next);
    }

    if (Object.keys(patch).length === 0) {
      return NextResponse.json({ user: safeUser(auth.user) });
    }

    const [updated] = await db
      .update(users)
      .set(patch)
      .where(eq(users.id, auth.user.id))
      .returning();

    return NextResponse.json({
      user: safeUser(updated),
      passwordChanged: Boolean(patch.passwordHash),
    });
  } catch {
    return NextResponse.json({ error: "تعذر تحديث الملف الشخصي" }, { status: 500 });
  }
}
