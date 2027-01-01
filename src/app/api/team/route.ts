import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { auditLogs, recordComments, teamInvitations, users } from "@/db/schema";
import { requireAuth, safeUser } from "@/lib/auth";
import { writeAuditLog } from "@/lib/audit";
import { assertPermission } from "@/lib/permissions";

export const dynamic = "force-dynamic";

const ALLOWED_ROLES = new Set(["admin", "manager", "sales", "finance", "support", "viewer"]);

export async function GET(request: Request) {
  try {
    const auth = await requireAuth();
    const cid = auth.user.companyId;
    const { searchParams } = new URL(request.url);
    const entityType = searchParams.get("entityType");
    const entityId = searchParams.get("entityId");

    if (entityType && entityId) {
      const comments = await db
        .select()
        .from(recordComments)
        .where(
          and(
            eq(recordComments.companyId, cid),
            eq(recordComments.entityType, entityType),
            eq(recordComments.entityId, entityId),
          ),
        )
        .orderBy(desc(recordComments.createdAt));
      return NextResponse.json({ comments });
    }

    const [members, invitations, audits] = await Promise.all([
      db.select().from(users).where(eq(users.companyId, cid)).orderBy(desc(users.createdAt)),
      db.select().from(teamInvitations).where(eq(teamInvitations.companyId, cid)).orderBy(desc(teamInvitations.createdAt)),
      db.select().from(auditLogs).where(eq(auditLogs.companyId, cid)).orderBy(desc(auditLogs.createdAt)).limit(60),
    ]);

    return NextResponse.json({
      members: members.map(safeUser),
      invitations,
      auditLogs: audits,
    });
  } catch {
    return NextResponse.json({ error: "تعذر تحميل بيانات الفريق" }, { status: 401 });
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuth();
    const cid = auth.user.companyId;
    const body = (await request.json()) as Record<string, unknown>;

    if (body.type === "comment") {
      const text = String(body.body || "").trim();
      if (!text || !body.entityType || !body.entityId) {
        return NextResponse.json({ error: "التعليق والمرجع مطلوبان" }, { status: 400 });
      }
      const mentions = [...text.matchAll(/@([\w\u0600-\u06FF]+)/g)].map((m) => m[1]);
      const [comment] = await db
        .insert(recordComments)
        .values({
          companyId: cid,
          entityType: String(body.entityType),
          entityId: String(body.entityId),
          authorUserId: auth.user.id,
          authorName: auth.user.name,
          body: text,
          mentions,
        })
        .returning();
      return NextResponse.json({ comment }, { status: 201 });
    }

    assertPermission(auth.user.role, "company:manage");
    const email = String(body.email || "").trim().toLowerCase();
    if (!email || !email.includes("@")) {
      return NextResponse.json({ error: "البريد الإلكتروني غير صالح" }, { status: 400 });
    }
    const role = ALLOWED_ROLES.has(String(body.role)) ? String(body.role) : "sales";
    const token = randomBytes(20).toString("hex");
    const [invite] = await db
      .insert(teamInvitations)
      .values({
        companyId: cid,
        email,
        name: String(body.name || "").trim(),
        role,
        title: String(body.title || "عضو فريق").trim(),
        token,
        status: "pending",
        invitedBy: auth.user.name,
        expiresAt: new Date(Date.now() + 7 * 86400000),
      })
      .returning();

    await writeAuditLog({ companyId: cid, actorUserId: auth.user.id, actorName: auth.user.name, entityType: "team_invite", entityId: invite.id, action: "create", after: { email, role } });
    return NextResponse.json({ invitation: invite }, { status: 201 });
  } catch (error) {
    const msg = error instanceof Error ? error.message : "";
    return NextResponse.json({ error: msg === "FORBIDDEN" ? "تحتاج صلاحية مالك الشركة" : msg || "تعذر الإرسال" }, { status: msg === "FORBIDDEN" ? 403 : 400 });
  }
}

export async function PATCH(request: Request) {
  try {
    const auth = await requireAuth();
    assertPermission(auth.user.role, "company:manage");
    const body = (await request.json()) as { userId?: string; role?: string };
    if (!body.userId || !body.role || !ALLOWED_ROLES.has(body.role)) {
      return NextResponse.json({ error: "بيانات غير صالحة" }, { status: 400 });
    }
    const [updated] = await db
      .update(users)
      .set({ role: body.role })
      .where(and(eq(users.id, body.userId), eq(users.companyId, auth.user.companyId)))
      .returning();
    if (!updated) return NextResponse.json({ error: "العضو غير موجود" }, { status: 404 });
    return NextResponse.json({ member: safeUser(updated) });
  } catch {
    return NextResponse.json({ error: "تعذر تغيير الدور" }, { status: 403 });
  }
}

export async function DELETE(request: Request) {
  try {
    const auth = await requireAuth();
    assertPermission(auth.user.role, "company:manage");
    const id = new URL(request.url).searchParams.get("id") || "";
    if (!id) return NextResponse.json({ error: "المعرّف مطلوب" }, { status: 400 });
    await db.update(teamInvitations).set({ status: "revoked" }).where(and(eq(teamInvitations.id, id), eq(teamInvitations.companyId, auth.user.companyId)));
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "تعذر الإلغاء" }, { status: 403 });
  }
}
