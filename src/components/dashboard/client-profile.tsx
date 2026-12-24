"use client";

import Link from "next/link";
import { useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  Camera,
  CheckCheck,
  Mail,
  MessageCircle,
  MessageSquarePlus,
  Pencil,
  Phone,
  ReceiptText,
  ShoppingBag,
} from "lucide-react";
import { useWorkspace, type AnyRecord } from "./workspace-context";
import { Avatar, Badge, Button, EmptyState, StatusBadge } from "@/components/ui";
import { ChannelIcon } from "./shared";
import {
  formatDate,
  formatMoney,
  gmailComposeUrl,
  instagramDmUrl,
  instagramProfileUrl,
  isInternationalPhone,
  mailtoUrl,
  relativeTime,
  whatsappWebUrl,
} from "@/lib/utils";

type Tab = "conversations" | "orders" | "invoices" | "appointments" | "notes";

export function ClientProfile({ clientId }: { clientId: string }) {
  const { data, openForm } = useWorkspace();
  const [tab, setTab] = useState<Tab>("conversations");

  const client = data.clients.find((c) => c.id === clientId);
  if (!client) {
    return (
      <div className="panel">
        <EmptyState
          title="العميل غير موجود"
          description="ربما تم حذف ملف هذا العميل."
          action={
            <Link href="/dashboard/clients">
              <Button variant="secondary">
                <ArrowRight size={15} />
                العودة إلى العملاء
              </Button>
            </Link>
          }
        />
      </div>
    );
  }

  const orders = data.orders.filter((o) => o.clientId === client.id);
  const invoices = data.invoices.filter((i) => i.clientId === client.id);
  const onlyInvoices = invoices.filter((i) => i.kind === "invoice");
  const conversations = data.conversations.filter((c) => c.clientId === client.id);
  const appointments = data.appointments.filter((a) => a.clientId === client.id);
  const paid = onlyInvoices.reduce((s, i) => s + Number(i.paidAmount), 0);
  const outstanding = onlyInvoices
    .filter((i) => !["paid", "draft", "cancelled"].includes(i.status))
    .reduce((s, i) => s + Math.max(0, Number(i.total) - Number(i.paidAmount)), 0);
  const phoneOk = !client.phone || isInternationalPhone(client.phone);
  const waUrl = whatsappWebUrl(client.phone);
  const igDmUrl = instagramDmUrl(client.instagramHandle);
  const igProfUrl = instagramProfileUrl(client.instagramHandle);
  const mailUrl = mailtoUrl(client.email, `متابعة من ${data.company.name}`);
  const gmailUrl = gmailComposeUrl(client.email, `متابعة من ${data.company.name}`);
  const convIds = new Set(conversations.map((c) => c.id));
  const clientMessages = data.messages.filter((m) => convIds.has(m.conversationId));

  return (
    <div>
      <div className="mb-4 flex items-center justify-between gap-3">
        <Link
          href="/dashboard/clients"
          className="inline-flex items-center gap-2 text-xs font-semibold text-[#6b776f] hover:text-ink"
        >
          <ArrowRight size={15} />
          العودة إلى قائمة العملاء
        </Link>
        <Button
          size="sm"
          variant="secondary"
          onClick={() => openForm("clients", client as unknown as AnyRecord)}
        >
          <Pencil size={14} />
          تعديل البيانات
        </Button>
      </div>

      <section className="panel mb-5 p-5 sm:p-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-4">
            <Avatar name={client.companyName} className="size-14 text-base" />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-bold text-ink">{client.companyName}</h1>
                <StatusBadge status={client.status} />
                {client.segment === "vip" && <Badge tone="amber">VIP</Badge>}
              </div>
              <p className="mt-1 text-sm text-[#6b776f]">{client.name}</p>
              <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-[#69766d]">
                {client.email ? (
                  <a
                    href={gmailUrl || mailUrl || "#"}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#f3f6f1] px-2.5 py-1 text-[#3f5347] hover:bg-[#e5eee3] ltr"
                  >
                    <Mail size={13} />
                    {client.email}
                  </a>
                ) : (
                  <button
                    onClick={() => openForm("clients", client as unknown as AnyRecord)}
                    className="inline-flex items-center gap-1 rounded-lg border border-dashed border-[#c7d3c6] px-2.5 py-1 text-[11px] text-[#7a877d] hover:border-emerald hover:text-emerald"
                  >
                    <Mail size={12} />
                    + إضافة بريد العميل
                  </button>
                )}
                {client.instagramHandle ? (
                  <a
                    href={igDmUrl || igProfUrl || "#"}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#fdf0f5] px-2.5 py-1 font-medium text-[#9c3262] hover:bg-[#f9dfea] ltr"
                  >
                    <Camera size={13} />
                    @{client.instagramHandle}
                  </a>
                ) : (
                  <button
                    onClick={() => openForm("clients", client as unknown as AnyRecord)}
                    className="inline-flex items-center gap-1 rounded-lg border border-dashed border-[#e4c6d3] px-2.5 py-1 text-[11px] text-[#9b6079] hover:border-[#9c3262]"
                  >
                    <Camera size={12} />
                    + إضافة إنستغرام
                  </button>
                )}
                {client.phone && (
                  <span
                    className={`flex items-center gap-1.5 ltr ${
                      phoneOk ? "" : "font-semibold text-[#b65340]"
                    }`}
                  >
                    <Phone size={13} />
                    <a href={`tel:${client.phone}`} className="hover:underline">
                      {client.phone}
                    </a>
                    {!phoneOk && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#fff0ed] px-2 py-0.5 text-[10px]" dir="rtl">
                        <AlertTriangle size={11} />
                        بدون رمز الدولة
                      </span>
                    )}
                  </span>
                )}
                <span className="text-[#929c94]">
                  آخر تواصل {relativeTime(client.lastContactAt)}
                </span>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {waUrl && (
                  <a
                    href={waUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#e7f6ec] px-3 py-1.5 text-[11px] font-bold text-[#1b6d47] hover:bg-[#d3eedc]"
                  >
                    <MessageCircle size={13} />
                    مراسلة عبر WhatsApp Web
                  </a>
                )}
                {igDmUrl && (
                  <a
                    href={igDmUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#fdf0f5] px-3 py-1.5 text-[11px] font-bold text-[#9c3262] hover:bg-[#f8dae6]"
                  >
                    <Camera size={13} />
                    فتح رسائل إنستغرام
                  </a>
                )}
                {mailUrl && (
                  <a
                    href={mailUrl}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#edf3fb] px-3 py-1.5 text-[11px] font-bold text-[#2b5485] hover:bg-[#dbe7f6]"
                  >
                    <Mail size={13} />
                    إرسال بريد (Mail)
                  </a>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Link href={`/dashboard/inbox?client=${client.id}`}>
              <Button variant="secondary" size="sm">
                <MessageCircle size={15} />
                فتح في صندوق الوارد
              </Button>
            </Link>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => openForm("appointments", undefined, { clientId: client.id })}
            >
              <CalendarDays size={15} />
              موعد
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => openForm("invoices", undefined, { clientId: client.id })}
            >
              <ReceiptText size={15} />
              فاتورة
            </Button>
            <Button
              size="sm"
              onClick={() => openForm("orders", undefined, { clientId: client.id })}
            >
              <ShoppingBag size={15} />
              طلب جديد
            </Button>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-3 border-t border-line pt-5 lg:grid-cols-4">
          <div className="rounded-xl bg-[#f3f6f1] p-3.5">
            <p className="text-[11px] text-[#7a867d]">قيمة التعاملات</p>
            <p className="mt-1.5 text-lg font-bold">{formatMoney(client.lifetimeValue, data.company.currency)}</p>
          </div>
          <div className="rounded-xl bg-[#edf6f0] p-3.5">
            <p className="text-[11px] text-[#4e7a5f]">المدفوع فعلياً</p>
            <p className="mt-1.5 text-lg font-bold text-emerald">{formatMoney(paid, data.company.currency)}</p>
          </div>
          <div className={`rounded-xl p-3.5 ${outstanding > 0 ? "bg-[#fff2ee]" : "bg-[#f3f6f1]"}`}>
            <p className="text-[11px] text-[#7a867d]">الرصيد المستحق</p>
            <p className={`mt-1.5 text-lg font-bold ${outstanding > 0 ? "text-[#b65340]" : ""}`}>
              {formatMoney(outstanding, data.company.currency)}
            </p>
          </div>
          <div className="rounded-xl bg-[#f3f6f1] p-3.5">
            <p className="text-[11px] text-[#7a867d]">الطلبات / الرسائل</p>
            <p className="mt-1.5 text-lg font-bold">
              {orders.length} / {clientMessages.length}
            </p>
          </div>
        </div>
      </section>

      <div className="no-scrollbar mb-4 flex gap-1 overflow-x-auto rounded-2xl border border-line bg-white p-1.5">
        {([
          ["conversations", `الرسائل والمحادثات (${conversations.length})`],
          ["orders", `الطلبات (${orders.length})`],
          ["invoices", `الفواتير والعروض (${invoices.length})`],
          ["appointments", `المواعيد (${appointments.length})`],
          ["notes", "ملاحظات الحساب"],
        ] as Array<[Tab, string]>).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`whitespace-nowrap rounded-xl px-4 py-2 text-xs font-semibold transition ${
              tab === key ? "bg-forest text-white" : "text-[#748178] hover:bg-[#f2f5f0]"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <section className="panel p-5 sm:p-6">
        {tab === "conversations" && (
          clientMessages.length ? (
            <div className="space-y-3">
              {clientMessages.slice(-20).map((msg) => (
                <div
                  key={msg.id}
                  className={`flex ${msg.direction === "outbound" ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-xs leading-6 sm:max-w-[70%] ${
                      msg.direction === "outbound"
                        ? "bg-forest text-white"
                        : "border border-line bg-[#f8faf7] text-ink"
                    }`}
                  >
                    <p dir="auto">{msg.body}</p>
                    <div className="mt-1 flex items-center gap-1.5 text-[9px] opacity-70">
                      <span>{msg.senderName}</span>
                      <span>·</span>
                      <span>{relativeTime(msg.createdAt)}</span>
                      {msg.direction === "outbound" && (
                        <>
                          <CheckCheck size={11} />
                          <span>
                            {msg.deliveryStatus === "delivered"
                              ? "تم التسليم"
                              : msg.deliveryStatus === "failed"
                                ? "فشل"
                                : "محفوظ"}
                          </span>
                        </>
                      )}
                    </div>
                    {msg.errorMessage && (
                      <p className="mt-1 rounded bg-white/15 px-2 py-0.5 text-[10px]">
                        {msg.errorMessage}
                      </p>
                    )}
                  </div>
                </div>
              ))}
              <div className="pt-3 text-left">
                <Link href={`/dashboard/inbox?client=${client.id}`}>
                  <Button size="sm">
                    <MessageCircle size={14} />
                    متابعة المحادثة والرد من صندوق الوارد
                  </Button>
                </Link>
              </div>
            </div>
          ) : (
            <EmptyState
              icon={<MessageSquarePlus />}
              title="لا رسائل بعد مع هذا العميل"
              description="ابدأ محادثة جديدة وستظهر كل رسائله وطلباته هنا."
              action={
                <Button onClick={() => openForm("conversations", undefined, { clientId: client.id })}>
                  <MessageSquarePlus size={15} />
                  بدء محادثة
                </Button>
              }
            />
          )
        )}

        {tab === "orders" && (
          orders.length ? (
            <div className="divide-y divide-line">
              {orders.map((order) => (
                <div key={order.id} className="flex flex-wrap items-center justify-between gap-3 py-3.5">
                  <div className="flex items-center gap-3">
                    <span className="flex size-9 items-center justify-center rounded-xl bg-[#edf3eb] text-emerald">
                      <ChannelIcon channel={order.channel} size={15} />
                    </span>
                    <div>
                      <p className="text-xs font-bold">{order.title}</p>
                      <p className="mt-1 text-[10px] text-[#8c968e]">
                        {order.orderNumber} · {order.assignedTo}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <StatusBadge status={order.status} />
                    <span className="text-xs font-bold ltr">
                      {formatMoney(order.amount, data.company.currency)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              title="لا توجد طلبات لهذا العميل"
              description="أنشئ أول طلب وربطه بملفه."
              action={
                <Button onClick={() => openForm("orders", undefined, { clientId: client.id })}>
                  إنشاء طلب
                </Button>
              }
            />
          )
        )}

        {tab === "invoices" && (
          invoices.length ? (
            <div className="divide-y divide-line">
              {invoices.map((inv) => (
                <div key={inv.id} className="flex flex-wrap items-center justify-between gap-3 py-3.5">
                  <div>
                    <p className="text-xs font-bold ltr">{inv.documentNumber}</p>
                    <p className="mt-1 text-[10px] text-[#8c968e]">
                      {inv.kind === "quote" ? "عرض سعر" : "فاتورة"} · استحقاق {formatDate(inv.dueDate)}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <StatusBadge status={inv.status} />
                    <span className="text-xs font-bold ltr">
                      {formatMoney(inv.total, data.company.currency)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              title="لا توجد فواتير أو عروض سعر"
              description="أصدر فاتورة أو عرض سعر مرتبط بهذا العميل."
              action={
                <Button onClick={() => openForm("invoices", undefined, { clientId: client.id })}>
                  إنشاء فاتورة
                </Button>
              }
            />
          )
        )}

        {tab === "appointments" && (
          appointments.length ? (
            <div className="divide-y divide-line">
              {appointments.map((apt) => (
                <div key={apt.id} className="flex flex-wrap items-center justify-between gap-3 py-3.5">
                  <div>
                    <p className="text-xs font-bold">{apt.title}</p>
                    <p className="mt-1 text-[10px] text-[#8c968e]">
                      {formatDate(apt.startsAt, "ar-SA", true)} · {apt.staffName} · {apt.location}
                    </p>
                  </div>
                  <StatusBadge status={apt.status} />
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              title="لا مواعيد مجدولة"
              description="احجز اجتماعاً أو مكالمة متابعة مع العميل."
              action={
                <Button onClick={() => openForm("appointments", undefined, { clientId: client.id })}>
                  إضافة موعد
                </Button>
              }
            />
          )
        )}

        {tab === "notes" && (
          <div>
            <p className="whitespace-pre-line text-sm leading-7 text-[#5e6b62]">
              {client.notes || "لا توجد ملاحظات مسجلة بعد لهذا العميل."}
            </p>
            <Button
              size="sm"
              variant="secondary"
              className="mt-5"
              onClick={() => openForm("clients", client as unknown as AnyRecord)}
            >
              <Pencil size={14} />
              تحديث الملاحظات
            </Button>
          </div>
        )}
      </section>
    </div>
  );
}
