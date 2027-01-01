import {
  boolean,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

export type OrderItem = {
  description: string;
  quantity: number;
  unitPrice: number;
};

export const companies = pgTable("companies", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  legalName: text("legal_name").notNull(),
  industry: text("industry").notNull().default("services"),
  size: text("size").notNull().default("1-10"),
  currency: text("currency").notNull().default("SAR"),
  plan: text("plan").notNull().default("growth"),
  aiCredits: integer("ai_credits").notNull().default(840),
  aiMonthlyLimit: integer("ai_monthly_limit").notNull().default(1000),
  language: text("language").notNull().default("ar"),
  timezone: text("timezone").notNull().default("Asia/Riyadh"),
  autoReminders: boolean("auto_reminders").notNull().default(true),
  autoReplies: boolean("auto_replies").notNull().default(true),
  autoFollowups: boolean("auto_followups").notNull().default(true),
  autoWhatsappAiReply: boolean("auto_whatsapp_ai_reply").notNull().default(false),
  reminderTone: text("reminder_tone").notNull().default("friendly"),
  taxRate: numeric("tax_rate", { precision: 5, scale: 2 }).notNull().default("15"),
  whatsappPhoneNumberId: text("whatsapp_phone_number_id").notNull().default(""),
  whatsappAccessToken: text("whatsapp_access_token").notNull().default(""),
  whatsappAppId: text("whatsapp_app_id").notNull().default(""),
  whatsappAppSecret: text("whatsapp_app_secret").notNull().default(""),
  whatsappTokenType: text("whatsapp_token_type").notNull().default(""),
  whatsappTokenExpiresAt: timestamp("whatsapp_token_expires_at", { withTimezone: true }),
  whatsappTokenLastCheckedAt: timestamp("whatsapp_token_last_checked_at", { withTimezone: true }),
  whatsappAutoReminders: boolean("whatsapp_auto_reminders").notNull().default(false),
  onboardingCompleted: boolean("onboarding_completed").notNull().default(false),
  preferences: jsonb("preferences").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type Company = typeof companies.$inferSelect;

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    email: text("email").notNull(),
    passwordHash: text("password_hash").notNull(),
    role: text("role").notNull().default("owner"),
    title: text("title").notNull().default("المدير العام"),
    language: text("language").notNull().default("ar"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("users_email_unique").on(table.email)],
);

export const sessions = pgTable(
  "sessions",
  {
    token: text("token").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("sessions_user_idx").on(table.userId)],
);

export const clients = pgTable(
  "clients",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    companyName: text("company_name").notNull(),
    email: text("email").notNull().default(""),
    phone: text("phone").notNull().default(""),
    instagramHandle: text("instagram_handle").notNull().default(""),
    instagramId: text("instagram_id").notNull().default(""),
    messengerPsid: text("messenger_psid").notNull().default(""),
    source: text("source").notNull().default(""),
    tags: jsonb("tags").$type<string[]>().notNull().default([]),
    segment: text("segment").notNull().default("standard"),
    status: text("status").notNull().default("lead"),
    lifetimeValue: numeric("lifetime_value", { precision: 12, scale: 2 }).notNull().default("0"),
    lastContactAt: timestamp("last_contact_at", { withTimezone: true }).notNull().defaultNow(),
    notes: text("notes").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("clients_company_idx").on(table.companyId),
    index("clients_company_status_idx").on(table.companyId, table.status),
  ],
);

export const orders = pgTable(
  "orders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    clientId: uuid("client_id").references(() => clients.id, { onDelete: "set null" }),
    orderNumber: text("order_number").notNull(),
    title: text("title").notNull(),
    status: text("status").notNull().default("new"),
    amount: numeric("amount", { precision: 12, scale: 2 }).notNull().default("0"),
    channel: text("channel").notNull().default("whatsapp"),
    dueDate: timestamp("due_date", { withTimezone: true }),
    assignedTo: text("assigned_to").notNull().default("غير معيّن"),
    items: jsonb("items").$type<OrderItem[]>().notNull().default([]),
    notes: text("notes").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("orders_company_idx").on(table.companyId),
    index("orders_company_status_idx").on(table.companyId, table.status),
    uniqueIndex("orders_company_number_unique").on(table.companyId, table.orderNumber),
  ],
);

export const invoices = pgTable(
  "invoices",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    clientId: uuid("client_id").references(() => clients.id, { onDelete: "set null" }),
    orderId: uuid("order_id").references(() => orders.id, { onDelete: "set null" }),
    documentNumber: text("document_number").notNull(),
    kind: text("kind").notNull().default("invoice"),
    status: text("status").notNull().default("draft"),
    subtotal: numeric("subtotal", { precision: 12, scale: 2 }).notNull().default("0"),
    tax: numeric("tax", { precision: 12, scale: 2 }).notNull().default("0"),
    total: numeric("total", { precision: 12, scale: 2 }).notNull().default("0"),
    paidAmount: numeric("paid_amount", { precision: 12, scale: 2 }).notNull().default("0"),
    issueDate: timestamp("issue_date", { withTimezone: true }).notNull().defaultNow(),
    dueDate: timestamp("due_date", { withTimezone: true }).notNull(),
    paymentMethod: text("payment_method").notNull().default("تحويل بنكي"),
    notes: text("notes").notNull().default(""),
    items: jsonb("items").$type<OrderItem[]>().notNull().default([]),
    reminderStage: integer("reminder_stage").notNull().default(0),
    lastReminderAt: timestamp("last_reminder_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("invoices_company_idx").on(table.companyId),
    index("invoices_company_status_due_idx").on(table.companyId, table.status, table.dueDate),
    uniqueIndex("invoices_company_doc_unique").on(table.companyId, table.documentNumber),
  ],
);

export const conversations = pgTable(
  "conversations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    clientId: uuid("client_id").references(() => clients.id, { onDelete: "set null" }),
    channel: text("channel").notNull().default("whatsapp"),
    subject: text("subject").notNull(),
    status: text("status").notNull().default("open"),
    priority: text("priority").notNull().default("normal"),
    unreadCount: integer("unread_count").notNull().default(0),
    assignee: text("assignee").notNull().default("المساعد الذكي"),
    lastMessageAt: timestamp("last_message_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("conversations_company_idx").on(table.companyId),
    index("conversations_company_last_msg_idx").on(table.companyId, table.lastMessageAt),
  ],
);

export const messages = pgTable(
  "messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => conversations.id, { onDelete: "cascade" }),
    direction: text("direction").notNull().default("inbound"),
    senderName: text("sender_name").notNull(),
    body: text("body").notNull(),
    language: text("language").notNull().default("ar"),
    isAi: boolean("is_ai").notNull().default(false),
    deliveryStatus: text("delivery_status").notNull().default("recorded"),
    externalId: text("external_id"),
    errorMessage: text("error_message"),
    mediaId: text("media_id"),
    mediaUrl: text("media_url"),
    mediaType: text("media_type"),
    mediaMime: text("media_mime"),
    mediaFilename: text("media_filename"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("messages_conversation_idx").on(table.conversationId), uniqueIndex("messages_external_id_unique").on(table.externalId)],
);

export const appointments = pgTable(
  "appointments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    clientId: uuid("client_id").references(() => clients.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    type: text("type").notNull().default("meeting"),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
    staffName: text("staff_name").notNull(),
    status: text("status").notNull().default("scheduled"),
    location: text("location").notNull().default("عن بُعد"),
    notes: text("notes").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("appointments_company_idx").on(table.companyId),
    index("appointments_company_starts_idx").on(table.companyId, table.startsAt),
  ],
);

export const tasks = pgTable(
  "tasks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    category: text("category").notNull().default("general"),
    priority: text("priority").notNull().default("normal"),
    status: text("status").notNull().default("open"),
    dueAt: timestamp("due_at", { withTimezone: true }).notNull(),
    relatedType: text("related_type").notNull().default(""),
    relatedId: uuid("related_id"),
    assignedTo: text("assigned_to").notNull().default("المدير"),
    source: text("source").notNull().default("manual"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("tasks_company_idx").on(table.companyId),
    index("tasks_company_status_due_idx").on(table.companyId, table.status, table.dueAt),
  ],
);

export const activities = pgTable(
  "activities",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    type: text("type").notNull(),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    actor: text("actor").notNull().default("النظام"),
    isAi: boolean("is_ai").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("activities_company_idx").on(table.companyId),
    index("activities_company_created_idx").on(table.companyId, table.createdAt),
  ],
);

export const assistantLogs = pgTable(
  "assistant_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    command: text("command").notNull(),
    response: text("response").notNull(),
    language: text("language").notNull().default("ar"),
    intent: text("intent").notNull(),
    engine: text("engine").notNull().default("local"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("assistant_logs_company_created_idx").on(table.companyId, table.createdAt)],
);

export const webhookEvents = pgTable(
  "webhook_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: uuid("company_id").references(() => companies.id, { onDelete: "set null" }),
    provider: text("provider").notNull().default("whatsapp"),
    method: text("method").notNull().default("POST"),
    phoneNumberId: text("phone_number_id"),
    status: text("status").notNull().default("received"),
    httpStatus: integer("http_status").notNull().default(200),
    summary: text("summary").notNull().default(""),
    errorMessage: text("error_message"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("webhook_events_created_idx").on(table.createdAt),
    index("webhook_events_company_idx").on(table.companyId, table.createdAt),
  ],
);

export const platformSettings = pgTable("platform_settings", {
  key: text("key").primaryKey(),
  whatsappPhoneNumberId: text("whatsapp_phone_number_id").notNull().default(""),
  whatsappAccessToken: text("whatsapp_access_token").notNull().default(""),
  whatsappAppId: text("whatsapp_app_id").notNull().default(""),
  whatsappAppSecret: text("whatsapp_app_secret").notNull().default(""),
  whatsappTokenType: text("whatsapp_token_type").notNull().default(""),
  whatsappTokenExpiresAt: timestamp("whatsapp_token_expires_at", { withTimezone: true }),
  whatsappTokenLastCheckedAt: timestamp("whatsapp_token_last_checked_at", { withTimezone: true }),
  metaPageId: text("meta_page_id").notNull().default(""),
  metaPageName: text("meta_page_name").notNull().default(""),
  metaIgId: text("meta_ig_id").notNull().default(""),
  metaIgUsername: text("meta_ig_username").notNull().default(""),
  defaultInboundCompanyId: uuid("default_inbound_company_id").references(() => companies.id, { onDelete: "set null" }),
  sharedEnabled: boolean("shared_enabled").notNull().default(true),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type PlatformSettings = typeof platformSettings.$inferSelect;

/* ═══════════════════════════════════════════════════════════════
   P0 Foundation Tables: Atomic Counters, Idempotency & Audit Logs
   ═══════════════════════════════════════════════════════════════ */

export const companyCounters = pgTable(
  "company_counters",
  {
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    scope: text("scope").notNull(), // "ORD" | "INV" | "QUO"
    lastValue: integer("last_value").notNull().default(0),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.companyId, table.scope] })],
);

export const idempotencyKeys = pgTable(
  "idempotency_keys",
  {
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    key: text("key").notNull(),
    resource: text("resource").notNull(),
    statusCode: integer("status_code").notNull().default(200),
    responseJson: jsonb("response_json").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.companyId, table.key] }),
    index("idempotency_expires_idx").on(table.expiresAt),
  ],
);

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    actorUserId: uuid("actor_user_id").references(() => users.id, { onDelete: "set null" }),
    actorName: text("actor_name").notNull().default("النظام"),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id").notNull(),
    action: text("action").notNull(), // create | update | delete | settings_update
    beforeJson: jsonb("before_json"),
    afterJson: jsonb("after_json"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("audit_logs_company_created_idx").on(table.companyId, table.createdAt),
    index("audit_logs_entity_idx").on(table.companyId, table.entityType, table.entityId),
  ],
);

export type AuditLog = typeof auditLogs.$inferSelect;

/* ═══════════════════════════════════════════════════════════════
   P1–P3 Operating System Tables
   Finance, Pipeline, Notifications, Templates, Automation,
   AI Action Approvals, Business Memory, Team & Comments
   ═══════════════════════════════════════════════════════════════ */

export const payments = pgTable(
  "payments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    invoiceId: uuid("invoice_id").references(() => invoices.id, { onDelete: "set null" }),
    clientId: uuid("client_id").references(() => clients.id, { onDelete: "set null" }),
    amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
    currency: text("currency").notNull().default("SAR"),
    method: text("method").notNull().default("تحويل بنكي"),
    reference: text("reference").notNull().default(""),
    reconciled: boolean("reconciled").notNull().default(false),
    paidAt: timestamp("paid_at", { withTimezone: true }).notNull().defaultNow(),
    notes: text("notes").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("payments_company_paid_idx").on(table.companyId, table.paidAt),
    index("payments_invoice_idx").on(table.invoiceId),
  ],
);

export type Payment = typeof payments.$inferSelect;

export const expenses = pgTable(
  "expenses",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    category: text("category").notNull().default("operations"),
    vendor: text("vendor").notNull().default(""),
    description: text("description").notNull(),
    amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
    taxAmount: numeric("tax_amount", { precision: 12, scale: 2 }).notNull().default("0"),
    currency: text("currency").notNull().default("SAR"),
    paymentMethod: text("payment_method").notNull().default("تحويل بنكي"),
    status: text("status").notNull().default("paid"), // paid | pending
    incurredAt: timestamp("incurred_at", { withTimezone: true }).notNull().defaultNow(),
    notes: text("notes").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("expenses_company_incurred_idx").on(table.companyId, table.incurredAt)],
);

export type Expense = typeof expenses.$inferSelect;

export const opportunities = pgTable(
  "opportunities",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    clientId: uuid("client_id").references(() => clients.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    stage: text("stage").notNull().default("lead"), // lead | qualified | proposal | negotiation | won | lost
    value: numeric("value", { precision: 12, scale: 2 }).notNull().default("0"),
    probability: integer("probability").notNull().default(25),
    expectedCloseAt: timestamp("expected_close_at", { withTimezone: true }),
    lostReason: text("lost_reason").notNull().default(""),
    ownerName: text("owner_name").notNull().default("المدير"),
    source: text("source").notNull().default("manual"),
    notes: text("notes").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("opportunities_company_stage_idx").on(table.companyId, table.stage)],
);

export type Opportunity = typeof opportunities.$inferSelect;

export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
    kind: text("kind").notNull().default("info"), // urgent | important | info | reminder | recommendation
    title: text("title").notNull(),
    body: text("body").notNull().default(""),
    href: text("href").notNull().default("/dashboard"),
    dedupeKey: text("dedupe_key").notNull().default(""),
    readAt: timestamp("read_at", { withTimezone: true }),
    snoozedUntil: timestamp("snoozed_until", { withTimezone: true }),
    handledAt: timestamp("handled_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("notifications_company_created_idx").on(table.companyId, table.createdAt),
    index("notifications_company_dedupe_idx").on(table.companyId, table.dedupeKey),
  ],
);

export type AppNotification = typeof notifications.$inferSelect;

export const templates = pgTable(
  "templates",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    kind: text("kind").notNull().default("followup"), // quote | invoice | followup | welcome | collection | task | report
    name: text("name").notNull(),
    subject: text("subject").notNull().default(""),
    body: text("body").notNull(),
    variables: jsonb("variables").$type<string[]>().notNull().default([]),
    isSystem: boolean("is_system").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("templates_company_kind_idx").on(table.companyId, table.kind)],
);

export type Template = typeof templates.$inferSelect;

export const automationRules = pgTable(
  "automation_rules",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    agentKey: text("agent_key").notNull().default("operations"), // sales | support | finance | followup | operations | reporting
    triggerEvent: text("trigger_event").notNull(), // invoice_overdue | client_stale | conversation_unanswered | order_due | deal_stalled
    conditionsJson: jsonb("conditions_json").$type<Record<string, unknown>>().notNull().default({}),
    actionsJson: jsonb("actions_json").$type<Array<Record<string, unknown>>>().notNull().default([]),
    enabled: boolean("enabled").notNull().default(true),
    approvalRequired: boolean("approval_required").notNull().default(false),
    lastRunAt: timestamp("last_run_at", { withTimezone: true }),
    runCount: integer("run_count").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("automation_rules_company_idx").on(table.companyId, table.enabled)],
);

export type AutomationRule = typeof automationRules.$inferSelect;

export const automationRuns = pgTable(
  "automation_runs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    ruleId: uuid("rule_id").references(() => automationRules.id, { onDelete: "set null" }),
    agentKey: text("agent_key").notNull().default("operations"),
    status: text("status").notNull().default("ok"), // ok | pending_approval | skipped | error
    summary: text("summary").notNull(),
    resultJson: jsonb("result_json").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("automation_runs_company_created_idx").on(table.companyId, table.createdAt)],
);

export type AutomationRun = typeof automationRuns.$inferSelect;

export const assistantActions = pgTable(
  "assistant_actions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    toolName: text("tool_name").notNull(), // create_client | create_quote | create_invoice | create_task | create_opportunity | draft_reminder
    title: text("title").notNull(),
    summary: text("summary").notNull().default(""),
    payloadJson: jsonb("payload_json").$type<Record<string, unknown>>().notNull().default({}),
    status: text("status").notNull().default("pending"), // pending | executed | rejected | failed
    resultJson: jsonb("result_json").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
  },
  (table) => [index("assistant_actions_company_status_idx").on(table.companyId, table.status, table.createdAt)],
);

export type AssistantAction = typeof assistantActions.$inferSelect;

export const memoryItems = pgTable(
  "memory_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    sourceType: text("source_type").notNull().default("manual"), // conversation | invoice | order | client | meeting | manual
    sourceId: text("source_id").notNull().default(""),
    kind: text("kind").notNull().default("note"), // decision | commitment | note | summary
    title: text("title").notNull(),
    content: text("content").notNull(),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("memory_items_company_occurred_idx").on(table.companyId, table.occurredAt)],
);

export type MemoryItem = typeof memoryItems.$inferSelect;

export const teamInvitations = pgTable(
  "team_invitations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    email: text("email").notNull(),
    name: text("name").notNull().default(""),
    role: text("role").notNull().default("sales"),
    title: text("title").notNull().default("عضو فريق"),
    token: text("token").notNull(),
    status: text("status").notNull().default("pending"), // pending | accepted | revoked
    invitedBy: text("invited_by").notNull().default(""),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("team_invitations_company_idx").on(table.companyId),
    uniqueIndex("team_invitations_token_unique").on(table.token),
  ],
);

export type TeamInvitation = typeof teamInvitations.$inferSelect;

export const recordComments = pgTable(
  "record_comments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id").notNull(),
    authorUserId: uuid("author_user_id").references(() => users.id, { onDelete: "set null" }),
    authorName: text("author_name").notNull().default("عضو فريق"),
    body: text("body").notNull(),
    mentions: jsonb("mentions").$type<string[]>().notNull().default([]),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("record_comments_entity_idx").on(table.companyId, table.entityType, table.entityId)],
);

export type RecordComment = typeof recordComments.$inferSelect;
