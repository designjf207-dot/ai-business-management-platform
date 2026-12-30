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
