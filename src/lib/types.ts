import type {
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
} from "@/db/schema";

export type Company = typeof companies.$inferSelect;
export type SafeCompany = Omit<Company, "whatsappAccessToken" | "whatsappAppSecret"> & {
  whatsappAccessTokenConfigured?: boolean;
  whatsappAppSecretConfigured?: boolean;
};
export type Client = typeof clients.$inferSelect;
export type Order = typeof orders.$inferSelect;
export type Invoice = typeof invoices.$inferSelect;
export type Conversation = typeof conversations.$inferSelect;
export type Message = typeof messages.$inferSelect;
export type Appointment = typeof appointments.$inferSelect;
export type Task = typeof tasks.$inferSelect;
export type Activity = typeof activities.$inferSelect;
export type AssistantLog = typeof assistantLogs.$inferSelect;

export type SafeUser = {
  id: string;
  companyId: string;
  name: string;
  email: string;
  role: string;
  title: string;
  language: string;
  createdAt: Date;
};

export type WorkspaceData = {
  user: SafeUser;
  company: SafeCompany;
  clients: Client[];
  orders: Order[];
  invoices: Invoice[];
  conversations: Conversation[];
  messages: Message[];
  appointments: Appointment[];
  tasks: Task[];
  activities: Activity[];
  assistantLogs: AssistantLog[];
  integrations: {
    inbox: boolean;
    outbox: boolean;
    reminders: boolean;
    openAI: boolean;
    aiProvider: "gemini" | "openrouter" | "openai" | "local";
    whatsapp: boolean;
    whatsappSource: "company" | "platform" | "env" | "none";
    whatsappAppIdConfigured: boolean;
    whatsappAppSecret: boolean;
    whatsappAutoReminders: boolean;
    whatsappTokenStatus: "valid" | "expiring" | "expired" | "missing";
    whatsappTokenType: string;
    whatsappTokenExpiresAt: Date | string | null;
    emailDirect: boolean;
    isDemo: boolean;
  };
};

export type ResourceName =
  | "clients"
  | "orders"
  | "invoices"
  | "conversations"
  | "appointments"
  | "tasks";

export type Section =
  | "overview"
  | "my-day"
  | "inbox"
  | "clients"
  | "pipeline"
  | "orders"
  | "billing"
  | "finance"
  | "calendar"
  | "tasks"
  | "reports"
  | "intelligence"
  | "automation"
  | "tools"
  | "settings";

export const numberValue = (value: string | number) => Number(value || 0);
