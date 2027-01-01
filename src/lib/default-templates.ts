export type DefaultTemplateSeed = {
  kind: "welcome" | "followup" | "collection" | "quote" | "invoice" | "task" | "report";
  name: string;
  subject: string;
  body: string;
  variables: string[];
};

export const DEFAULT_TEMPLATES: DefaultTemplateSeed[] = [
  {
    kind: "welcome",
    name: "ترحيب بعميل جديد",
    subject: "أهلاً بك في {{company_name}}",
    body: "أهلاً {{client_name}}، سعداء بانضمامكم إلينا في {{company_name}}! تم فتح ملفكم بنجاح وسيتابع معكم فريقنا كافة التفاصيل أولاً بأول. لا تترددوا في مراسلتنا هنا في أي وقت.",
    variables: ["client_name", "company_name"],
  },
  {
    kind: "followup",
    name: "متابعة عميل صامت (7–14 يوم)",
    subject: "اطمئنان ومتابعة — {{company_name}}",
    body: "مرحباً {{client_name}}، نود الاطمئنان عليكم وعلى مشاريعكم الأخيرة. هل يوجد أي استفسار أو خدمة جديدة يمكننا مساعدتكم بها هذا الأسبوع؟",
    variables: ["client_name", "company_name"],
  },
  {
    kind: "collection",
    name: "تذكير لطيف بالفاتورة المستحقة",
    subject: "تذكير بالفاتورة رقم {{invoice_number}}",
    body: "أهلاً {{client_name}}، نود تذكيركم بلطف بالفاتورة رقم {{invoice_number}} بمبلغ متبقٍ {{amount}} {{currency}} وتاريخ استحقاق {{due_date}}. إذا تم التحويل بالفعل يرجى إرسال الإيصال لتحديث الحساب فوراً.",
    variables: ["client_name", "invoice_number", "amount", "currency", "due_date"],
  },
  {
    kind: "quote",
    name: "تقديم عرض سعر احترافي",
    subject: "عرض سعر من {{company_name}}",
    body: "أهلاً {{client_name}}، يسعدنا مشاركة عرض السعر رقم {{invoice_number}} بقيمة {{amount}} {{currency}}. العرض سارٍ حتى {{due_date}} ويشمل جميع البنود المتفق عليها. أخبرنا بأي تعديل مطلوب لنعتمد فوراً.",
    variables: ["client_name", "company_name", "invoice_number", "amount", "currency", "due_date"],
  },
  {
    kind: "invoice",
    name: "إشعار إصدار فاتورة",
    subject: "فاتورة جديدة رقم {{invoice_number}}",
    body: "تحية طيبة {{client_name}}، تم إصدار الفاتورة رقم {{invoice_number}} بقيمة {{amount}} {{currency}} وتستحق في {{due_date}}. شكراً لتعاملكم مع {{company_name}}.",
    variables: ["client_name", "company_name", "invoice_number", "amount", "currency", "due_date"],
  },
  {
    kind: "task",
    name: "قالب مهمة متابعة عميل",
    subject: "متابعة {{client_name}}",
    body: "التواصل مع {{client_name}} لمراجعة حالة الطلب الحالي والتأكد من الرضا عن الخدمة وتحديد الخطوة القادمة.",
    variables: ["client_name"],
  },
];

export function renderTemplate(body: string, vars: Record<string, string>) {
  return body.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, key: string) => vars[key] ?? `{{${key}}}`);
}
