import { eq } from "drizzle-orm";
import { db } from "@/db";
import { platformSettings, type Company } from "@/db/schema";
import {
  resolveWhatsAppCredentials,
  type PlatformWhatsAppConfig,
  type WhatsAppCredentials,
} from "@/lib/whatsapp";

export const PLATFORM_WHATSAPP_KEY = "whatsapp";

export async function getPlatformWhatsAppRow() {
  try {
    const [row] = await db
      .select()
      .from(platformSettings)
      .where(eq(platformSettings.key, PLATFORM_WHATSAPP_KEY))
      .limit(1);
    return row ?? null;
  } catch {
    return null;
  }
}

export async function getPlatformWhatsAppConfig(): Promise<PlatformWhatsAppConfig> {
  const row = await getPlatformWhatsAppRow();
  if (!row) return null;
  return {
    phoneNumberId: row.whatsappPhoneNumberId,
    accessToken: row.whatsappAccessToken,
    appId: row.whatsappAppId,
    appSecret: row.whatsappAppSecret,
    tokenType: row.whatsappTokenType,
    tokenExpiresAt: row.whatsappTokenExpiresAt,
    sharedEnabled: row.sharedEnabled,
  };
}

export async function resolveWhatsAppCredentialsForCompany(
  company?: Partial<
    Pick<
      Company,
      | "id"
      | "whatsappPhoneNumberId"
      | "whatsappAccessToken"
      | "whatsappAppId"
      | "whatsappAppSecret"
    >
  > | null,
): Promise<{ creds: WhatsAppCredentials; platform: PlatformWhatsAppConfig }> {
  const platform = await getPlatformWhatsAppConfig();
  return {
    creds: resolveWhatsAppCredentials(company, platform),
    platform,
  };
}

export async function savePlatformWhatsAppConfig(input: {
  phoneNumberId?: string;
  accessToken?: string;
  appId?: string;
  appSecret?: string;
  tokenType?: string;
  tokenExpiresAt?: Date | null;
  tokenLastCheckedAt?: Date | null;
  metaPageId?: string;
  metaPageName?: string;
  metaIgId?: string;
  metaIgUsername?: string;
  defaultInboundCompanyId?: string | null;
  sharedEnabled?: boolean;
}) {
  const existing = await getPlatformWhatsAppRow();
  const next = {
    key: PLATFORM_WHATSAPP_KEY,
    whatsappPhoneNumberId:
      input.phoneNumberId !== undefined
        ? input.phoneNumberId.trim()
        : existing?.whatsappPhoneNumberId || "",
    whatsappAccessToken:
      input.accessToken !== undefined
        ? input.accessToken.trim()
        : existing?.whatsappAccessToken || "",
    whatsappAppId:
      input.appId !== undefined
        ? input.appId.trim()
        : existing?.whatsappAppId || "",
    whatsappAppSecret:
      input.appSecret !== undefined
        ? input.appSecret.trim()
        : existing?.whatsappAppSecret || "",
    whatsappTokenType:
      input.tokenType !== undefined
        ? input.tokenType
        : existing?.whatsappTokenType || "",
    whatsappTokenExpiresAt:
      input.tokenExpiresAt !== undefined
        ? input.tokenExpiresAt
        : existing?.whatsappTokenExpiresAt ?? null,
    whatsappTokenLastCheckedAt:
      input.tokenLastCheckedAt !== undefined
        ? input.tokenLastCheckedAt
        : existing?.whatsappTokenLastCheckedAt ?? null,
    metaPageId:
      input.metaPageId !== undefined
        ? input.metaPageId.trim()
        : existing?.metaPageId || "",
    metaPageName:
      input.metaPageName !== undefined
        ? input.metaPageName.trim()
        : existing?.metaPageName || "",
    metaIgId:
      input.metaIgId !== undefined
        ? input.metaIgId.trim()
        : existing?.metaIgId || "",
    metaIgUsername:
      input.metaIgUsername !== undefined
        ? input.metaIgUsername.trim()
        : existing?.metaIgUsername || "",
    defaultInboundCompanyId:
      input.defaultInboundCompanyId !== undefined
        ? input.defaultInboundCompanyId
        : existing?.defaultInboundCompanyId ?? null,
    sharedEnabled:
      input.sharedEnabled !== undefined
        ? input.sharedEnabled
        : existing?.sharedEnabled ?? true,
    updatedAt: new Date(),
  };

  if (existing) {
    const [updated] = await db
      .update(platformSettings)
      .set(next)
      .where(eq(platformSettings.key, PLATFORM_WHATSAPP_KEY))
      .returning();
    return updated;
  }

  const [created] = await db.insert(platformSettings).values(next).returning();
  return created;
}
