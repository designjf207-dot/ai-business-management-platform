import { NextResponse } from "next/server";
import { and, desc, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { clients, conversations, invoices, notifications, tasks } from "@/db/schema";
import { requireAuth } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const auth = await requireAuth();
    const cid = auth.user.companyId;
    const today = new Date().toISOString().slice(0, 10);

    // Sync real deduped smart notifications from current business state
    const [invRows, convRows, taskRows, clientRows, existing] = await Promise.all([
      db.select().from(invoices).where(and(eq(invoices.companyId, cid), eq(invoices.kind, "invoice"))),
      db.select().from(conversations).where(eq(conversations.companyId, cid)),
      db.select().from(tasks).where(eq(tasks.companyId, cid)),
      db.select().from(clients).where(eq(clients.companyId, cid)),
      db.select({ dedupeKey: notifications.dedupeKey }).from(notifications).where(eq(notifications.companyId, cid)),
    ]);

    const seen = new Set(existing.map((e) => e.dedupeKey));
    const toInsert: Array<typeof notifications.$inferInsert> = [];
    const now = Date.now();

    const overdueInvs = invRows.filter(
      (i) => !["paid", "draft", "cancelled"].includes(i.status) && new Date(i.dueDate).getTime() < now,
    );
    if (overdueInvs.length > 0) {
      const key = `agg-overdue-${today}`;
      if (!seen.has(key)) {
        toInsert.push({
          companyId: cid,
          kind: "urgent",
          title: `${overdueInvs.length} فواتير متأخرة تحتاج تحصيل`,
          body: `أحدثها: ${overdueInvs[0].documentNumber}. افتح الفواتير للمتابعة الفورية.`,
          href: "/dashboard/billing",
          dedupeKey: key,
        });
      }
    }

    const unreadConvs = convRows.filter((c) => c.unreadCount > 0);
    if (unreadConvs.length > 0) {
      const totalUnread = unreadConvs.reduce((s, c) => s + c.unreadCount, 0);
      const key = `agg-unread-${today}`;
      if (!seen.has(key)) {
        toInsert.push({
          companyId: cid,
          kind: "important",
          title: `${totalUnread} رسائل غير مقروءة عبر ${unreadConvs.length} محادثات`,
          body: `أحدث محادثة: ${unreadConvs[0].subject}.`,
          href: "/dashboard/inbox",
          dedupeKey: key,
        });
      }
    }

    const silent = clientRows.filter((c) => (now - new Date(c.lastContactAt).getTime()) / 86400000 >= 14);
    if (silent.length > 0) {
      const key = `agg-silent-${today}`;
      if (!seen.has(key)) {
        toInsert.push({
          companyId: cid,
          kind: "recommendation",
          title: `توصية ذكية: ${silent.length} عملاء صامتين منذ 14+ يوماً`,
          body: `ابدأ بمتابعة «${silent[0].companyName}» لتفادي انقطاع العلاقة.`,
          href: `/dashboard/clients/${silent[0].id}`,
          dedupeKey: key,
        });
      }
    }

    const urgentTasks = taskRows.filter((t) => t.status !== "done" && t.priority === "urgent");
    if (urgentTasks.length > 0) {
      const key = `agg-urgent-tasks-${today}`;
      if (!seen.has(key)) {
        toInsert.push({
          companyId: cid,
          kind: "reminder",
          title: `${urgentTasks.length} مهام عاجلة مفتوحة`,
          body: urgentTasks[0].title,
          href: "/dashboard/my-day",
          dedupeKey: key,
        });
      }
    }

    if (toInsert.length > 0) {
      await db.insert(notifications).values(toInsert);
    }

    const rows = await db
      .select()
      .from(notifications)
      .where(eq(notifications.companyId, cid))
      .orderBy(desc(notifications.createdAt))
      .limit(50);

    const active = rows.filter((n) => !n.snoozedUntil || new Date(n.snoozedUntil).getTime() <= now);
    return NextResponse.json({
      notifications: active,
      unreadCount: active.filter((n) => !n.readAt && !n.handledAt).length,
    });
  } catch {
    return NextResponse.json({ error: "تعذر تحميل الإشعارات" }, { status: 401 });
  }
}

export async function PATCH(request: Request) {
  try {
    const auth = await requireAuth();
    const cid = auth.user.companyId;
    const body = (await request.json()) as { id?: string; action?: "read" | "handle" | "snooze" | "read_all" };

    if (body.action === "read_all") {
      await db
        .update(notifications)
        .set({ readAt: new Date() })
        .where(and(eq(notifications.companyId, cid), isNull(notifications.readAt)));
      return NextResponse.json({ ok: true });
    }

    if (!body.id) return NextResponse.json({ error: "المعرّف مطلوب" }, { status: 400 });
    const now = new Date();
    const patch =
      body.action === "handle"
        ? { handledAt: now, readAt: now }
        : body.action === "snooze"
          ? { snoozedUntil: new Date(now.getTime() + 4 * 3600000), readAt: now }
          : { readAt: now };

    await db
      .update(notifications)
      .set(patch)
      .where(and(eq(notifications.id, body.id), eq(notifications.companyId, cid)));
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "تعذر التحديث" }, { status: 400 });
  }
}
