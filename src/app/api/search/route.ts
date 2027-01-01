import { NextResponse } from "next/server";
import { and, eq, ilike, or } from "drizzle-orm";
import { db } from "@/db";
import {
  clients,
  conversations,
  expenses,
  invoices,
  memoryItems,
  messages,
  opportunities,
  orders,
  tasks,
  templates,
} from "@/db/schema";
import { requireAuth } from "@/lib/auth";

export const dynamic = "force-dynamic";

type SearchHit = {
  id: string;
  group: string;
  title: string;
  subtitle: string;
  href: string;
};

export async function GET(request: Request) {
  try {
    const auth = await requireAuth();
    const cid = auth.user.companyId;
    const q = (new URL(request.url).searchParams.get("q") || "").trim();
    if (q.length < 2) return NextResponse.json({ hits: [] });
    const pattern = `%${q}%`;

    const [
      clientHits,
      orderHits,
      invoiceHits,
      oppHits,
      convHits,
      taskHits,
      expenseHits,
      templateHits,
      memoryHits,
      msgHits,
    ] = await Promise.all([
      db.select({ id: clients.id, title: clients.companyName, name: clients.name, phone: clients.phone, email: clients.email })
        .from(clients)
        .where(and(eq(clients.companyId, cid), or(ilike(clients.companyName, pattern), ilike(clients.name, pattern), ilike(clients.phone, pattern), ilike(clients.email, pattern), ilike(clients.instagramHandle, pattern), ilike(clients.notes, pattern))))
        .limit(6),
      db.select({ id: orders.id, title: orders.title, num: orders.orderNumber, amount: orders.amount })
        .from(orders)
        .where(and(eq(orders.companyId, cid), or(ilike(orders.title, pattern), ilike(orders.orderNumber, pattern), ilike(orders.notes, pattern))))
        .limit(5),
      db.select({ id: invoices.id, num: invoices.documentNumber, kind: invoices.kind, total: invoices.total })
        .from(invoices)
        .where(and(eq(invoices.companyId, cid), or(ilike(invoices.documentNumber, pattern), ilike(invoices.notes, pattern))))
        .limit(5),
      db.select({ id: opportunities.id, title: opportunities.title, stage: opportunities.stage })
        .from(opportunities)
        .where(and(eq(opportunities.companyId, cid), or(ilike(opportunities.title, pattern), ilike(opportunities.notes, pattern))))
        .limit(4),
      db.select({ id: conversations.id, subject: conversations.subject, clientId: conversations.clientId })
        .from(conversations)
        .where(and(eq(conversations.companyId, cid), ilike(conversations.subject, pattern)))
        .limit(4),
      db.select({ id: tasks.id, title: tasks.title, assignedTo: tasks.assignedTo })
        .from(tasks)
        .where(and(eq(tasks.companyId, cid), or(ilike(tasks.title, pattern), ilike(tasks.description, pattern))))
        .limit(5),
      db.select({ id: expenses.id, description: expenses.description, vendor: expenses.vendor })
        .from(expenses)
        .where(and(eq(expenses.companyId, cid), or(ilike(expenses.description, pattern), ilike(expenses.vendor, pattern))))
        .limit(4),
      db.select({ id: templates.id, name: templates.name, kind: templates.kind })
        .from(templates)
        .where(and(eq(templates.companyId, cid), or(ilike(templates.name, pattern), ilike(templates.body, pattern))))
        .limit(4),
      db.select({ id: memoryItems.id, title: memoryItems.title, kind: memoryItems.kind })
        .from(memoryItems)
        .where(and(eq(memoryItems.companyId, cid), or(ilike(memoryItems.title, pattern), ilike(memoryItems.content, pattern))))
        .limit(4),
      db.select({ id: messages.id, body: messages.body, conversationId: messages.conversationId, clientId: conversations.clientId })
        .from(messages)
        .innerJoin(conversations, eq(messages.conversationId, conversations.id))
        .where(and(eq(conversations.companyId, cid), ilike(messages.body, pattern)))
        .limit(5),
    ]);

    const hits: SearchHit[] = [
      ...clientHits.map((c) => ({ id: c.id, group: "العملاء", title: c.title, subtitle: `${c.name}${c.phone ? ` · ${c.phone}` : ""}`, href: `/dashboard/clients/${c.id}` })),
      ...orderHits.map((o) => ({ id: o.id, group: "الطلبات", title: o.title, subtitle: `${o.num} · ${o.amount}`, href: "/dashboard/orders" })),
      ...invoiceHits.map((i) => ({ id: i.id, group: "الفواتير والعروض", title: i.num, subtitle: `${i.kind === "quote" ? "عرض سعر" : "فاتورة"} · ${i.total}`, href: "/dashboard/billing" })),
      ...oppHits.map((o) => ({ id: o.id, group: "الفرص والصفقات", title: o.title, subtitle: `المرحلة: ${o.stage}`, href: "/dashboard/pipeline" })),
      ...convHits.map((c) => ({ id: c.id, group: "المحادثات", title: c.subject, subtitle: "صندوق الوارد", href: c.clientId ? `/dashboard/inbox?client=${c.clientId}` : "/dashboard/inbox" })),
      ...msgHits.map((m) => ({ id: m.id, group: "الرسائل", title: m.body.slice(0, 60), subtitle: "محتوى رسالة", href: m.clientId ? `/dashboard/inbox?client=${m.clientId}` : "/dashboard/inbox" })),
      ...taskHits.map((t) => ({ id: t.id, group: "المهام", title: t.title, subtitle: `المسؤول: ${t.assignedTo}`, href: "/dashboard/tasks" })),
      ...expenseHits.map((e) => ({ id: e.id, group: "المصروفات", title: e.description, subtitle: e.vendor || "مصروف", href: "/dashboard/finance" })),
      ...templateHits.map((t) => ({ id: t.id, group: "القوالب", title: t.name, subtitle: t.kind, href: "/dashboard/tools" })),
      ...memoryHits.map((m) => ({ id: m.id, group: "ذاكرة الأعمال", title: m.title, subtitle: m.kind, href: "/dashboard/intelligence" })),
    ];

    return NextResponse.json({ hits });
  } catch {
    return NextResponse.json({ error: "تعذر البحث" }, { status: 500 });
  }
}
