import { NextResponse } from "next/server";
import { and, desc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { clients, expenses, invoices, payments } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { writeAuditLog } from "@/lib/audit";
import { findDuplicateInvoices } from "@/lib/duplicates";
import { extractIdempotencyKey, getIdempotencyReplay, storeIdempotencyResult } from "@/lib/idempotency";
import { assertPermission } from "@/lib/permissions";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const auth = await requireAuth();
    assertPermission(auth.user.role, "invoices:read");
    const cid = auth.user.companyId;
    const [payRows, expRows, invRows, clientRows] = await Promise.all([
      db.select().from(payments).where(eq(payments.companyId, cid)).orderBy(desc(payments.paidAt)).limit(300),
      db.select().from(expenses).where(eq(expenses.companyId, cid)).orderBy(desc(expenses.incurredAt)).limit(300),
      db.select().from(invoices).where(eq(invoices.companyId, cid)).orderBy(desc(invoices.createdAt)).limit(500),
      db.select({ id: clients.id, companyName: clients.companyName }).from(clients).where(eq(clients.companyId, cid)),
    ]);

    const duplicateInvoices = findDuplicateInvoices(invRows).map((g) => ({
      key: g.key,
      invoices: g.invoices.map((i) => ({
        id: i.id,
        documentNumber: i.documentNumber,
        total: i.total,
        issueDate: i.issueDate,
        clientName: clientRows.find((c) => c.id === i.clientId)?.companyName || "غير مرتبط",
      })),
    }));

    const totalPayments = payRows.reduce((s, p) => s + Number(p.amount), 0);
    const totalExpenses = expRows.reduce((s, e) => s + Number(e.amount) + Number(e.taxAmount || 0), 0);
    const reconciledTotal = payRows.filter((p) => p.reconciled).reduce((s, p) => s + Number(p.amount), 0);

    return NextResponse.json({
      payments: payRows,
      expenses: expRows,
      duplicateInvoices,
      summary: {
        totalPayments: Math.round(totalPayments),
        totalExpenses: Math.round(totalExpenses),
        netCash: Math.round(totalPayments - totalExpenses),
        profitMarginPct: totalPayments > 0 ? Math.round(((totalPayments - totalExpenses) / totalPayments) * 100) : 0,
        reconciledTotal: Math.round(reconciledTotal),
        unreconciledCount: payRows.filter((p) => !p.reconciled).length,
      },
    });
  } catch (error) {
    const msg = error instanceof Error ? error.message : "";
    return NextResponse.json(
      { error: msg === "FORBIDDEN" ? "غير مصرح" : "تعذر تحميل البيانات المالية" },
      { status: msg === "FORBIDDEN" ? 403 : 401 },
    );
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuth();
    assertPermission(auth.user.role, "invoices:write");
    const cid = auth.user.companyId;
    const idemKey = extractIdempotencyKey(request);
    if (idemKey) {
      const replay = await getIdempotencyReplay(cid, idemKey, "POST:finance");
      if (replay) return NextResponse.json(replay.body, { status: replay.statusCode, headers: { "X-Idempotent-Replay": "true" } });
    }

    const body = (await request.json()) as Record<string, unknown>;
    const type = String(body.type || "payment");

    if (type === "expense") {
      const amount = Number(body.amount);
      if (!Number.isFinite(amount) || amount <= 0) {
        return NextResponse.json({ error: "مبلغ المصروف يجب أن يكون أكبر من صفر" }, { status: 400 });
      }
      const description = String(body.description || "").trim();
      if (!description) {
        return NextResponse.json({ error: "وصف المصروف مطلوب" }, { status: 400 });
      }
      const [record] = await db
        .insert(expenses)
        .values({
          companyId: cid,
          category: String(body.category || "operations"),
          vendor: String(body.vendor || "").trim(),
          description,
          amount: String(amount),
          taxAmount: String(Math.max(0, Number(body.taxAmount || 0))),
          currency: String(body.currency || auth.company.currency || "SAR"),
          paymentMethod: String(body.paymentMethod || "تحويل بنكي"),
          status: body.status === "pending" ? "pending" : "paid",
          incurredAt: body.incurredAt ? new Date(String(body.incurredAt)) : new Date(),
          notes: String(body.notes || "").trim(),
        })
        .returning();

      await writeAuditLog({ companyId: cid, actorUserId: auth.user.id, actorName: auth.user.name, entityType: "expense", entityId: record.id, action: "create", after: record });
      const resBody = { record, type: "expense" };
      if (idemKey) await storeIdempotencyResult({ companyId: cid, key: idemKey, resource: "POST:finance", statusCode: 201, body: resBody });
      return NextResponse.json(resBody, { status: 201 });
    }

    // Payment creation + automatic invoice balance reconciliation
    const amount = Number(body.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json({ error: "مبلغ الدفعة يجب أن يكون أكبر من صفر" }, { status: 400 });
    }
    const invoiceId = body.invoiceId ? String(body.invoiceId).trim() : "";
    let clientId = body.clientId ? String(body.clientId).trim() : "";

    if (invoiceId) {
      const [inv] = await db.select().from(invoices).where(and(eq(invoices.id, invoiceId), eq(invoices.companyId, cid))).limit(1);
      if (!inv) return NextResponse.json({ error: "الفاتورة غير موجودة" }, { status: 404 });
      if (!clientId && inv.clientId) clientId = inv.clientId;
    }

    const [record] = await db
      .insert(payments)
      .values({
        companyId: cid,
        invoiceId: invoiceId || null,
        clientId: clientId || null,
        amount: String(amount),
        currency: String(body.currency || auth.company.currency || "SAR"),
        method: String(body.method || "تحويل بنكي"),
        reference: String(body.reference || "").trim(),
        reconciled: Boolean(body.reconciled),
        paidAt: body.paidAt ? new Date(String(body.paidAt)) : new Date(),
        notes: String(body.notes || "").trim(),
      })
      .returning();

    if (invoiceId) {
      const [sumRow] = await db
        .select({ totalPaid: sql<string>`COALESCE(SUM(${payments.amount}), 0)` })
        .from(payments)
        .where(and(eq(payments.companyId, cid), eq(payments.invoiceId, invoiceId)));
      const newPaid = Number(sumRow?.totalPaid || amount);
      const [inv] = await db.select().from(invoices).where(and(eq(invoices.id, invoiceId), eq(invoices.companyId, cid))).limit(1);
      if (inv) {
        const total = Number(inv.total);
        const status = newPaid >= total && total > 0 ? "paid" : newPaid > 0 ? "partially_paid" : inv.status;
        await db.update(invoices).set({ paidAmount: String(newPaid), status, updatedAt: new Date() }).where(eq(invoices.id, inv.id));
      }
    }

    await writeAuditLog({ companyId: cid, actorUserId: auth.user.id, actorName: auth.user.name, entityType: "payment", entityId: record.id, action: "create", after: record });
    const resBody = { record, type: "payment" };
    if (idemKey) await storeIdempotencyResult({ companyId: cid, key: idemKey, resource: "POST:finance", statusCode: 201, body: resBody });
    return NextResponse.json(resBody, { status: 201 });
  } catch (error) {
    const msg = error instanceof Error ? error.message : "تعذر تسجيل العملية المالية";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}

export async function PATCH(request: Request) {
  try {
    const auth = await requireAuth();
    assertPermission(auth.user.role, "invoices:write");
    const body = (await request.json()) as { type?: string; id?: string; reconciled?: boolean; status?: string };
    if (!body.id) return NextResponse.json({ error: "المعرّف مطلوب" }, { status: 400 });

    if (body.type === "expense") {
      const [updated] = await db
        .update(expenses)
        .set({ status: body.status === "pending" ? "pending" : "paid" })
        .where(and(eq(expenses.id, body.id), eq(expenses.companyId, auth.user.companyId)))
        .returning();
      if (!updated) return NextResponse.json({ error: "غير موجود" }, { status: 404 });
      return NextResponse.json({ record: updated });
    }

    const [updated] = await db
      .update(payments)
      .set({ reconciled: Boolean(body.reconciled) })
      .where(and(eq(payments.id, body.id), eq(payments.companyId, auth.user.companyId)))
      .returning();
    if (!updated) return NextResponse.json({ error: "غير موجود" }, { status: 404 });
    return NextResponse.json({ record: updated });
  } catch {
    return NextResponse.json({ error: "تعذر التحديث" }, { status: 400 });
  }
}

export async function DELETE(request: Request) {
  try {
    const auth = await requireAuth();
    assertPermission(auth.user.role, "invoices:delete");
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id") || "";
    const type = searchParams.get("type") || "payment";
    if (!id) return NextResponse.json({ error: "المعرّف مطلوب" }, { status: 400 });

    if (type === "expense") {
      await db.delete(expenses).where(and(eq(expenses.id, id), eq(expenses.companyId, auth.user.companyId)));
    } else {
      await db.delete(payments).where(and(eq(payments.id, id), eq(payments.companyId, auth.user.companyId)));
    }
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "تعذر الحذف" }, { status: 400 });
  }
}
