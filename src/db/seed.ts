import { eq } from "drizzle-orm";
import { db } from "@/db";
import { hashPassword } from "@/lib/auth";
import {
  activities,
  appointments,
  assistantLogs,
  clients,
  companies,
  conversations,
  invoices,
  messages,
  orders,
  tasks,
  users,
} from "@/db/schema";

export const DEMO_EMAIL = "demo@mudir.ai";
export const DEMO_PASSWORD = "demo1234";

const at = (days: number, hour = 10, minute = 0) => {
  const date = new Date(Date.now() + days * 86400000);
  date.setHours(hour, minute, 0, 0);
  return date;
};

export async function ensureDemoData() {
  const existing = await db.select({ id: users.id }).from(users).where(eq(users.email, DEMO_EMAIL)).limit(1);
  if (existing.length) return;

  const [company] = await db
    .insert(companies)
    .values({
      name: "أثير",
      legalName: "شركة أثير للحلول الإبداعية",
      industry: "agency",
      size: "11-25",
      plan: "growth",
      aiCredits: 742,
      aiMonthlyLimit: 1000,
    })
    .returning();

  const [owner] = await db
    .insert(users)
    .values({
      companyId: company.id,
      name: "سارة العتيبي",
      email: DEMO_EMAIL,
      passwordHash: hashPassword(DEMO_PASSWORD),
      title: "المؤسِّسة والمديرة التنفيذية",
    })
    .returning();

  const clientRows = await db
    .insert(clients)
    .values([
      { companyId: company.id, name: "مازن الحربي", companyName: "مطاعم ذوق", email: "mazen@thouq.sa", phone: "+966 50 234 7812", segment: "vip", status: "active", lifetimeValue: "86400", lastContactAt: at(0, 8, 45), notes: "سلسلة من 4 فروع. يفضّل اعتماد الحملات عبر واتساب قبل التنفيذ." },
      { companyId: company.id, name: "ريم الشهري", companyName: "عيادات لُمَع", email: "reem@luma.clinic", phone: "+966 55 921 4408", segment: "vip", status: "active", lifetimeValue: "64200", lastContactAt: at(-1, 16, 20), notes: "تجديد العقد السنوي في نهاية الشهر القادم." },
      { companyId: company.id, name: "عبدالله القحطاني", companyName: "دار المسكن العقارية", email: "a@almaskn.sa", phone: "+966 53 688 1024", segment: "standard", status: "at_risk", lifetimeValue: "38900", lastContactAt: at(-8, 12), notes: "تأخر سداد الدفعة الثانية؛ تم الاتفاق على متابعة هاتفية." },
      { companyId: company.id, name: "نورة السالم", companyName: "متجر رِواق", email: "noura@riwaq.store", phone: "+966 54 701 8830", segment: "standard", status: "active", lifetimeValue: "27450", lastContactAt: at(0, 7, 55), notes: "متجر أزياء محلي، مهتمة بإعلانات الأداء وتحسين المتجر." },
      { companyId: company.id, name: "فيصل الدوسري", companyName: "أفق اللوجستية", email: "faisal@ofoq-log.com", phone: "+966 56 441 2990", segment: "vip", status: "active", lifetimeValue: "118000", lastContactAt: at(-2, 14, 10), notes: "عميل مؤسسي؛ يتطلب عرضاً فنياً ومالياً بتوقيع المدير المالي." },
      { companyId: company.id, name: "ليان خالد", companyName: "استوديو نُقطة", email: "layan@noqtah.design", phone: "+966 50 384 1127", segment: "standard", status: "lead", lifetimeValue: "0", lastContactAt: at(-1, 11, 35), notes: "وصلت عن طريق إنستغرام وتطلب هوية لمشروع مقهى جديد." },
      { companyId: company.id, name: "تركي العمري", companyName: "روّاد التقنية", email: "turki@rowwad.tech", phone: "+966 59 244 0031", segment: "standard", status: "active", lifetimeValue: "52300", lastContactAt: at(-3, 15, 40), notes: "إدارة محتوى تقني باللغتين العربية والإنجليزية." },
      { companyId: company.id, name: "هند المطيري", companyName: "بيت الورد", email: "hind@baytalward.sa", phone: "+966 55 012 7894", segment: "standard", status: "lead", lifetimeValue: "0", lastContactAt: at(-4, 13, 15), notes: "طلبت عرضاً لافتتاح فرع جدة، الميزانية المبدئية 18 ألف ريال." },
      { companyId: company.id, name: "سلمان الزهراني", companyName: "مقهى مَدى", email: "salman@mada.coffee", phone: "+966 54 665 2219", segment: "standard", status: "active", lifetimeValue: "19600", lastContactAt: at(-5, 9, 30), notes: "حملة تصوير شهرية وإدارة حسابات التواصل." },
    ])
    .returning();

  const [thouq, luma, maskn, riwaq, ofoq, noqtah, rowwad, ward, mada] = clientRows;

  const orderRows = await db
    .insert(orders)
    .values([
      { companyId: company.id, clientId: thouq.id, orderNumber: "ORD-1048", title: "حملة إطلاق قائمة الصيف", status: "in_progress", amount: "28500", channel: "whatsapp", dueDate: at(4, 17), assignedTo: "ليلى حسن", items: [{ description: "استراتيجية الحملة وإدارة الإعلانات", quantity: 1, unitPrice: 12000 }, { description: "إنتاج 12 تصميماً و4 مقاطع قصيرة", quantity: 1, unitPrice: 16500 }], notes: "اعتماد نسخة الإعلان الثانية قبل بدء النشر." },
      { companyId: company.id, clientId: luma.id, orderNumber: "ORD-1047", title: "إدارة المحتوى — يونيو", status: "confirmed", amount: "14400", channel: "email", dueDate: at(8, 12), assignedTo: "عمر خالد", items: [{ description: "إدارة محتوى شهري لثلاث منصات", quantity: 1, unitPrice: 14400 }] },
      { companyId: company.id, clientId: riwaq.id, orderNumber: "ORD-1046", title: "تحسين متجر رِواق وتجربة الشراء", status: "in_progress", amount: "19800", channel: "web", dueDate: at(2, 15), assignedTo: "عمر خالد", items: [{ description: "تدقيق تجربة المستخدم", quantity: 1, unitPrice: 4800 }, { description: "تطوير وتحسين صفحات المتجر", quantity: 1, unitPrice: 15000 }], notes: "بانتظار صور المنتجات الجديدة من العميلة." },
      { companyId: company.id, clientId: ofoq.id, orderNumber: "ORD-1045", title: "الهوية الرقمية وموقع الشركة", status: "confirmed", amount: "46000", channel: "email", dueDate: at(12, 16), assignedTo: "سارة العتيبي", items: [{ description: "تطوير الهوية الرقمية", quantity: 1, unitPrice: 18000 }, { description: "موقع تعريفي ثنائي اللغة", quantity: 1, unitPrice: 28000 }] },
      { companyId: company.id, clientId: maskn.id, orderNumber: "ORD-1044", title: "حملة مشروع الواحة السكني", status: "in_progress", amount: "32000", channel: "whatsapp", dueDate: at(-2, 18), assignedTo: "ليلى حسن", items: [{ description: "حملة توليد طلبات شراء", quantity: 1, unitPrice: 22000 }, { description: "صفحة هبوط وتقارير", quantity: 1, unitPrice: 10000 }], notes: "التنفيذ مكتمل بنسبة 80%، والفاتورة الثانية متأخرة." },
      { companyId: company.id, clientId: rowwad.id, orderNumber: "ORD-1043", title: "سلسلة محتوى تقني ثنائي اللغة", status: "completed", amount: "18600", channel: "email", dueDate: at(-3, 12), assignedTo: "ناصر علي", items: [{ description: "12 مقالاً وتغريدة تقنية", quantity: 1, unitPrice: 18600 }] },
      { companyId: company.id, clientId: mada.id, orderNumber: "ORD-1042", title: "جلسة تصوير منتجات الصيف", status: "completed", amount: "7800", channel: "instagram", dueDate: at(-5, 17), assignedTo: "ناصر علي", items: [{ description: "تصوير ومعالجة 35 صورة", quantity: 1, unitPrice: 7800 }] },
      { companyId: company.id, clientId: thouq.id, orderNumber: "ORD-1041", title: "إدارة إعلانات الأداء — مايو", status: "completed", amount: "18000", channel: "whatsapp", dueDate: at(-12, 12), assignedTo: "ليلى حسن", items: [{ description: "إدارة حملات الأداء الشهرية", quantity: 1, unitPrice: 18000 }] },
      { companyId: company.id, clientId: luma.id, orderNumber: "ORD-1040", title: "تصوير فريق الأطباء", status: "completed", amount: "9600", channel: "web", dueDate: at(-16, 15), assignedTo: "ناصر علي", items: [{ description: "جلسة تصوير وإنتاج فيديو تعريفي", quantity: 1, unitPrice: 9600 }] },
      { companyId: company.id, clientId: noqtah.id, orderNumber: "ORD-1049", title: "تصور هوية مقهى نُقطة", status: "new", amount: "12500", channel: "instagram", dueDate: at(15, 12), assignedTo: "غير معيّن", items: [{ description: "شعار ونظام هوية بصرية مبدئي", quantity: 1, unitPrice: 12500 }] },
      { companyId: company.id, clientId: ward.id, orderNumber: "ORD-1050", title: "حملة افتتاح فرع جدة", status: "new", amount: "21500", channel: "web", dueDate: at(18, 12), assignedTo: "ليلى حسن", items: [{ description: "خطة افتتاح ومحتوى وإعلانات", quantity: 1, unitPrice: 21500 }] },
      { companyId: company.id, clientId: riwaq.id, orderNumber: "ORD-1039", title: "حملة عروض نهاية الموسم", status: "cancelled", amount: "8200", channel: "whatsapp", dueDate: at(-20, 12), assignedTo: "ليلى حسن", items: [{ description: "حملة محتوى وإعلانات قصيرة", quantity: 1, unitPrice: 8200 }], notes: "ألغت العميلة الحملة بسبب تأخر المخزون." },
    ])
    .returning();

  const orderByNumber = (value: string) => orderRows.find((order) => order.orderNumber === value)?.id;

  const invoiceRows = await db.insert(invoices).values([
    { companyId: company.id, clientId: maskn.id, orderId: orderByNumber("ORD-1044"), documentNumber: "INV-2086", status: "overdue", subtotal: "16000", tax: "2400", total: "18400", paidAmount: "0", issueDate: at(-22), dueDate: at(-7), items: [{ description: "الدفعة الثانية — حملة مشروع الواحة", quantity: 1, unitPrice: 16000 }], reminderStage: 2, lastReminderAt: at(-3, 9), notes: "السداد خلال 7 أيام من تاريخ الإصدار." },
    { companyId: company.id, clientId: riwaq.id, orderId: orderByNumber("ORD-1046"), documentNumber: "INV-2087", status: "partially_paid", subtotal: "19800", tax: "2970", total: "22770", paidAmount: "10000", issueDate: at(-10), dueDate: at(2), items: [{ description: "تطوير وتحسين متجر رِواق", quantity: 1, unitPrice: 19800 }] },
    { companyId: company.id, clientId: thouq.id, orderId: orderByNumber("ORD-1048"), documentNumber: "INV-2088", status: "sent", subtotal: "28500", tax: "4275", total: "32775", paidAmount: "0", issueDate: at(-4), dueDate: at(5), items: [{ description: "حملة إطلاق قائمة الصيف", quantity: 1, unitPrice: 28500 }] },
    { companyId: company.id, clientId: luma.id, orderId: orderByNumber("ORD-1047"), documentNumber: "INV-2089", status: "sent", subtotal: "14400", tax: "2160", total: "16560", paidAmount: "0", issueDate: at(-2), dueDate: at(8), items: [{ description: "إدارة المحتوى الشهري", quantity: 1, unitPrice: 14400 }] },
    { companyId: company.id, clientId: rowwad.id, orderId: orderByNumber("ORD-1043"), documentNumber: "INV-2085", status: "paid", subtotal: "18600", tax: "2790", total: "21390", paidAmount: "21390", issueDate: at(-14), dueDate: at(-4), paymentMethod: "تحويل بنكي", items: [{ description: "سلسلة المحتوى التقني", quantity: 1, unitPrice: 18600 }] },
    { companyId: company.id, clientId: mada.id, orderId: orderByNumber("ORD-1042"), documentNumber: "INV-2084", status: "paid", subtotal: "7800", tax: "1170", total: "8970", paidAmount: "8970", issueDate: at(-18), dueDate: at(-8), paymentMethod: "مدى", items: [{ description: "تصوير منتجات الصيف", quantity: 1, unitPrice: 7800 }] },
    { companyId: company.id, clientId: thouq.id, orderId: orderByNumber("ORD-1041"), documentNumber: "INV-2083", status: "paid", subtotal: "18000", tax: "2700", total: "20700", paidAmount: "20700", issueDate: at(-28), dueDate: at(-15), items: [{ description: "إدارة إعلانات الأداء — مايو", quantity: 1, unitPrice: 18000 }] },
    { companyId: company.id, clientId: ofoq.id, orderId: orderByNumber("ORD-1045"), documentNumber: "INV-2090", status: "draft", subtotal: "23000", tax: "3450", total: "26450", paidAmount: "0", issueDate: at(0), dueDate: at(12), items: [{ description: "دفعة أولى — الهوية الرقمية والموقع", quantity: 1, unitPrice: 23000 }] },
    { companyId: company.id, clientId: noqtah.id, orderId: orderByNumber("ORD-1049"), documentNumber: "QUO-3042", kind: "quote", status: "sent", subtotal: "12500", tax: "1875", total: "14375", paidAmount: "0", issueDate: at(-1), dueDate: at(13), items: [{ description: "شعار ونظام هوية بصرية", quantity: 1, unitPrice: 12500 }], notes: "العرض صالح لمدة 14 يوماً ويشمل جولتي تعديل." },
    { companyId: company.id, clientId: ward.id, orderId: orderByNumber("ORD-1050"), documentNumber: "QUO-3041", kind: "quote", status: "sent", subtotal: "21500", tax: "3225", total: "24725", paidAmount: "0", issueDate: at(-4), dueDate: at(6), items: [{ description: "حملة افتتاح فرع جدة", quantity: 1, unitPrice: 21500 }], notes: "لا يشمل الميزانية الإعلانية المدفوعة للمنصات." },
    { companyId: company.id, clientId: luma.id, documentNumber: "QUO-3040", kind: "quote", status: "accepted", subtotal: "72000", tax: "10800", total: "82800", paidAmount: "0", issueDate: at(-20), dueDate: at(-6), items: [{ description: "عقد إدارة تسويق سنوي", quantity: 1, unitPrice: 72000 }] },
    { companyId: company.id, clientId: luma.id, documentNumber: "INV-2079", status: "paid", subtotal: "14400", tax: "2160", total: "16560", paidAmount: "16560", issueDate: at(-42), dueDate: at(-35), items: [{ description: "إدارة محتوى شهرية", quantity: 1, unitPrice: 14400 }] },
    { companyId: company.id, clientId: thouq.id, documentNumber: "INV-2074", status: "paid", subtotal: "22000", tax: "3300", total: "25300", paidAmount: "25300", issueDate: at(-72), dueDate: at(-65), items: [{ description: "حملة تسويق موسمية", quantity: 1, unitPrice: 22000 }] },
    { companyId: company.id, clientId: ofoq.id, documentNumber: "INV-2068", status: "paid", subtotal: "30000", tax: "4500", total: "34500", paidAmount: "34500", issueDate: at(-103), dueDate: at(-96), items: [{ description: "استشارات واستراتيجية رقمية", quantity: 1, unitPrice: 30000 }] },
    { companyId: company.id, clientId: rowwad.id, documentNumber: "INV-2061", status: "paid", subtotal: "16800", tax: "2520", total: "19320", paidAmount: "19320", issueDate: at(-134), dueDate: at(-127), items: [{ description: "إنتاج محتوى تقني", quantity: 1, unitPrice: 16800 }] },
    { companyId: company.id, clientId: maskn.id, documentNumber: "INV-2055", status: "paid", subtotal: "16000", tax: "2400", total: "18400", paidAmount: "18400", issueDate: at(-164), dueDate: at(-157), items: [{ description: "حملة توليد طلبات عقارية", quantity: 1, unitPrice: 16000 }] },
    { companyId: company.id, clientId: mada.id, documentNumber: "INV-2048", status: "paid", subtotal: "9800", tax: "1470", total: "11270", paidAmount: "11270", issueDate: at(-190), dueDate: at(-183), items: [{ description: "تصوير وإدارة محتوى", quantity: 1, unitPrice: 9800 }] },
  ]).returning();

  const conversationRows = await db
    .insert(conversations)
    .values([
      { companyId: company.id, clientId: riwaq.id, channel: "whatsapp", subject: "صور المنتجات واعتماد التصميم", status: "open", priority: "high", unreadCount: 2, lastMessageAt: at(0, 7, 55), assignee: "عمر خالد" },
      { companyId: company.id, clientId: thouq.id, channel: "whatsapp", subject: "تعديل إعلان قائمة الصيف", status: "pending", priority: "normal", unreadCount: 1, lastMessageAt: at(0, 8, 45), assignee: "ليلى حسن" },
      { companyId: company.id, clientId: noqtah.id, channel: "instagram", subject: "استفسار عن عرض الهوية", status: "open", priority: "normal", unreadCount: 1, lastMessageAt: at(-1, 11, 35), assignee: "المساعد الذكي" },
      { companyId: company.id, clientId: maskn.id, channel: "email", subject: "الفاتورة INV-2086", status: "open", priority: "urgent", unreadCount: 0, lastMessageAt: at(-1, 14, 20), assignee: "سارة العتيبي" },
      { companyId: company.id, clientId: luma.id, channel: "email", subject: "خطة محتوى الشهر القادم", status: "pending", priority: "normal", unreadCount: 0, lastMessageAt: at(-1, 16, 20), assignee: "المساعد الذكي" },
      { companyId: company.id, clientId: ofoq.id, channel: "email", subject: "اعتماد النطاق ومتطلبات الموقع", status: "open", priority: "high", unreadCount: 1, lastMessageAt: at(-2, 14, 10), assignee: "سارة العتيبي" },
      { companyId: company.id, clientId: mada.id, channel: "instagram", subject: "طلب الصور بصيغة إضافية", status: "resolved", priority: "low", unreadCount: 0, lastMessageAt: at(-4, 10, 15), assignee: "ناصر علي" },
    ])
    .returning();

  const messageSets: Array<(typeof messages.$inferInsert)[]> = [
    [
      { conversationId: conversationRows[0].id, direction: "inbound", senderName: "نورة السالم", body: "صباح الخير، أرسلت صور المنتجات على البريد. هل نقدر نشوف التصميم الأول اليوم؟", language: "ar", createdAt: at(0, 7, 42) },
      { conversationId: conversationRows[0].id, direction: "inbound", senderName: "نورة السالم", body: "وإذا ممكن نخلي زر الشراء أوضح في نسخة الجوال.", language: "ar", createdAt: at(0, 7, 55) },
    ],
    [
      { conversationId: conversationRows[1].id, direction: "outbound", senderName: "ليلى حسن", body: "أهلاً أستاذ مازن، جهزنا نسختين للإعلان. المرفق يوضح الفرق بينهما.", language: "ar", createdAt: at(0, 8, 15) },
      { conversationId: conversationRows[1].id, direction: "inbound", senderName: "مازن الحربي", body: "النسخة الثانية أقرب، بس نحتاج إبراز عرض الوجبة العائلية بدل الخصم الفردي.", language: "ar", createdAt: at(0, 8, 45) },
    ],
    [
      { conversationId: conversationRows[2].id, direction: "inbound", senderName: "ليان خالد", body: "Hi! Does the brand package include social media templates and two revision rounds?", language: "en", createdAt: at(-1, 11, 28) },
      { conversationId: conversationRows[2].id, direction: "inbound", senderName: "ليان خالد", body: "وكم يستغرق التنفيذ تقريباً بعد الاعتماد؟", language: "ar", createdAt: at(-1, 11, 35) },
    ],
    [
      { conversationId: conversationRows[3].id, direction: "outbound", senderName: "المساعد الذكي", body: "أستاذ عبدالله، نذكّركم بأن الفاتورة INV-2086 بقيمة 18,400 ر.س مستحقة. يمكننا مشاركة تفاصيل التحويل مجدداً إذا احتجتم.", language: "ar", isAi: true, createdAt: at(-3, 9) },
      { conversationId: conversationRows[3].id, direction: "inbound", senderName: "عبدالله القحطاني", body: "اعتذر عن التأخير، حوّلنا الطلب للمحاسبة وسأؤكد لكم موعد السداد غداً.", language: "ar", createdAt: at(-1, 14, 20) },
    ],
    [
      { conversationId: conversationRows[4].id, direction: "inbound", senderName: "ريم الشهري", body: "نحتاج خطة الشهر القادم تركز على التوعية بالفحص المبكر مع فيديوهين للأطباء.", language: "ar", createdAt: at(-1, 15, 50) },
      { conversationId: conversationRows[4].id, direction: "outbound", senderName: "المساعد الذكي", body: "تمام دكتورة ريم، أضفت المحورين إلى مسودة الخطة وسيرسلها عمر لكم للاعتماد قبل نهاية الأسبوع.", language: "ar", isAi: true, createdAt: at(-1, 16, 20) },
    ],
    [
      { conversationId: conversationRows[5].id, direction: "inbound", senderName: "فيصل الدوسري", body: "Please confirm whether the website proposal includes Arabic and English CMS access, plus analytics setup.", language: "en", createdAt: at(-2, 14, 10) },
    ],
    [
      { conversationId: conversationRows[6].id, direction: "inbound", senderName: "سلمان الزهراني", body: "الصور ممتازة، نحتاج خمس صور منها بمقاس عمودي للواجهة إذا أمكن.", language: "ar", createdAt: at(-4, 9, 45) },
      { conversationId: conversationRows[6].id, direction: "outbound", senderName: "ناصر علي", body: "تم تجهيزها وإضافتها إلى مجلد التسليم. بالتوفيق في الحملة!", language: "ar", createdAt: at(-4, 10, 15) },
    ],
  ];
  await db.insert(messages).values(messageSets.flat());

  await db.insert(appointments).values([
    { companyId: company.id, clientId: thouq.id, title: "اعتماد حملة قائمة الصيف", type: "approval", startsAt: at(0, 11), endsAt: at(0, 11, 45), staffName: "ليلى حسن", location: "Google Meet", notes: "مراجعة نسخة الوجبة العائلية وخطة النشر." },
    { companyId: company.id, clientId: ofoq.id, title: "ورشة متطلبات موقع أفق", type: "workshop", startsAt: at(0, 14), endsAt: at(0, 15, 30), staffName: "سارة العتيبي", location: "مكتب العميل — الرياض", notes: "حضور مدير تقنية المعلومات والمدير المالي." },
    { companyId: company.id, clientId: riwaq.id, title: "مراجعة نموذج المتجر", type: "review", startsAt: at(1, 10), endsAt: at(1, 10, 45), staffName: "عمر خالد", location: "Zoom", notes: "اختبار مسار الشراء على الجوال." },
    { companyId: company.id, clientId: luma.id, title: "تصوير فيديوهات الأطباء", type: "shoot", startsAt: at(2, 9), endsAt: at(2, 13), staffName: "ناصر علي", location: "عيادات لُمَع — فرع العليا", notes: "تجهيز أسئلة الفحص المبكر وموافقات التصوير." },
    { companyId: company.id, clientId: noqtah.id, title: "مكالمة اكتشاف مشروع نُقطة", type: "discovery", startsAt: at(3, 13), endsAt: at(3, 13, 30), staffName: "سارة العتيبي", location: "Google Meet" },
    { companyId: company.id, clientId: maskn.id, title: "متابعة السداد ونتائج الحملة", type: "follow_up", startsAt: at(1, 15), endsAt: at(1, 15, 30), staffName: "سارة العتيبي", location: "مكالمة هاتفية", status: "scheduled", notes: "التأكد من تاريخ تحويل الدفعة الثانية." },
    { companyId: company.id, clientId: rowwad.id, title: "مراجعة أداء المحتوى التقني", type: "review", startsAt: at(-3, 12), endsAt: at(-3, 13), staffName: "ناصر علي", location: "Teams", status: "completed" },
    { companyId: company.id, clientId: mada.id, title: "تسليم صور جلسة الصيف", type: "delivery", startsAt: at(-4, 10), endsAt: at(-4, 10, 30), staffName: "ناصر علي", location: "عن بُعد", status: "completed" },
  ]);

  await db.insert(tasks).values([
    { companyId: company.id, title: "تأكيد موعد سداد فاتورة دار المسكن", description: "الفاتورة INV-2086 متأخرة 7 أيام. تواصل مع عبدالله القحطاني ووثّق تاريخ السداد المتفق عليه.", category: "collections", priority: "urgent", status: "open", dueAt: at(0, 13), relatedType: "invoice", relatedId: invoiceRows.find((invoice) => invoice.documentNumber === "INV-2086")?.id, assignedTo: "سارة العتيبي", source: "ai" },
    { companyId: company.id, title: "إرسال نسخة الوجبة العائلية لمطاعم ذوق", description: "تعديل الإعلان الثاني حسب ملاحظة مازن ورفعه للاعتماد قبل اجتماع الحادية عشرة.", category: "delivery", priority: "high", status: "in_progress", dueAt: at(0, 10, 30), assignedTo: "ليلى حسن", source: "inbox" },
    { companyId: company.id, title: "متابعة رصيد فاتورة متجر رِواق", description: "المتبقي 12,770 ر.س من أصل 22,770 ر.س، والاستحقاق بعد يومين.", category: "collections", priority: "high", status: "open", dueAt: at(1, 9), relatedType: "invoice", relatedId: invoiceRows.find((invoice) => invoice.documentNumber === "INV-2087")?.id, assignedTo: "المحاسبة", source: "automation" },
    { companyId: company.id, title: "الرد على متطلبات CMS لشركة أفق", description: "تأكيد دعم اللغتين وصلاحيات المحتوى وإعداد التحليلات ضمن العرض الفني.", category: "sales", priority: "high", status: "open", dueAt: at(0, 16), assignedTo: "سارة العتيبي", source: "ai" },
    { companyId: company.id, title: "إرسال خطة محتوى عيادات لُمَع", description: "إدراج محور الفحص المبكر وفيديوهين للأطباء ثم إرسال الخطة للاعتماد.", category: "delivery", priority: "normal", status: "in_progress", dueAt: at(2, 17), assignedTo: "عمر خالد", source: "inbox" },
    { companyId: company.id, title: "تعيين مصمم لمشروع هوية نُقطة", description: "الطلب الجديد بانتظار إسناد المسؤول وتأكيد نطاق قوالب التواصل.", category: "operations", priority: "normal", status: "open", dueAt: at(1, 12), assignedTo: "سارة العتيبي", source: "ai" },
    { companyId: company.id, title: "تجهيز ملفات موافقة التصوير", description: "طباعة الموافقات وتنسيق مواعيد الأطباء قبل جلسة عيادات لُمَع.", category: "operations", priority: "normal", status: "open", dueAt: at(1, 17), assignedTo: "ناصر علي" },
    { companyId: company.id, title: "أرشفة تسليمات مقهى مَدى", description: "حفظ النسخ النهائية وروابط التسليم في مجلد العميل.", category: "operations", priority: "low", status: "done", dueAt: at(-3, 17), assignedTo: "ناصر علي" },
    { companyId: company.id, title: "مراجعة أداء إعلانات مايو", description: "مقارنة تكلفة العميل المحتمل بالشهر السابق وإضافة التوصيات للتقرير.", category: "reporting", priority: "normal", status: "done", dueAt: at(-1, 12), assignedTo: "ليلى حسن", source: "ai" },
  ]);

  await db.insert(activities).values([
    { companyId: company.id, type: "message", title: "ردّ المساعد على عيادات لُمَع", description: "لخّص متطلبات خطة المحتوى وأكد موعد إرسالها.", actor: "المدير الذكي", isAi: true, createdAt: at(-1, 16, 20) },
    { companyId: company.id, type: "payment", title: "تم تسجيل دفعة من متجر رِواق", description: "دفعة جزئية بقيمة 10,000 ر.س على الفاتورة INV-2087.", actor: "المحاسبة", createdAt: at(-2, 11) },
    { companyId: company.id, type: "invoice", title: "إنشاء مسودة INV-2090", description: "دفعة أولى لمشروع الهوية الرقمية وموقع أفق اللوجستية.", actor: "المدير الذكي", isAi: true, createdAt: at(0, 8) },
    { companyId: company.id, type: "reminder", title: "تذكير سداد تلقائي", description: "أُرسل تذكير مهذب بشأن INV-2086 إلى دار المسكن العقارية.", actor: "المدير الذكي", isAi: true, createdAt: at(-3, 9) },
    { companyId: company.id, type: "order", title: "طلب جديد من استوديو نُقطة", description: "تم إنشاء ORD-1049 من محادثة إنستغرام وربطه بعرض السعر.", actor: "المدير الذكي", isAi: true, createdAt: at(-1, 11, 40) },
    { companyId: company.id, type: "quote", title: "قبول عرض عيادات لُمَع", description: "اعتمدت العميلة عرض عقد إدارة التسويق السنوي QUO-3040.", actor: "ريم الشهري", createdAt: at(-6, 13) },
    { companyId: company.id, type: "meeting", title: "اكتملت مراجعة روّاد التقنية", description: "تم توثيق نتائج المحتوى والتوصيات للشهر القادم.", actor: "ناصر علي", createdAt: at(-3, 13, 5) },
    { companyId: company.id, type: "client", title: "عميلة محتملة جديدة: بيت الورد", description: "أُنشئ الملف من نموذج الموقع وصنّف الطلب كفرصة افتتاح فرع.", actor: "المدير الذكي", isAi: true, createdAt: at(-4, 13, 16) },
  ]);

  await db.insert(assistantLogs).values([
    { companyId: company.id, userId: owner.id, command: "ما الذي يحتاج انتباهي اليوم؟", response: "لديك فاتورة متأخرة بقيمة 18,400 ر.س، واجتماعان اليوم، ورسالة عاجلة من شركة أفق لم يُرد عليها.", language: "ar", intent: "attention", createdAt: at(0, 8, 5) },
    { companyId: company.id, userId: owner.id, command: "Summarize this month's paid invoices", response: "Three invoices are marked paid, totaling SAR 51,060. The largest payment came from Rowwad Technology.", language: "en", intent: "revenue", createdAt: at(-1, 9) },
    { companyId: company.id, userId: owner.id, command: "ذكّرني بمتابعة بيت الورد غداً", response: "أنشأت مهمة متابعة عرض افتتاح فرع جدة وحددت موعدها غداً.", language: "ar", intent: "create_task", createdAt: at(-1, 17) },
  ]);
}
