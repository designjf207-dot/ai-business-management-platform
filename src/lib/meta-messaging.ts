import { WHATSAPP_GRAPH_VERSION } from "@/lib/whatsapp";

export type MetaDiscoveredPage = {
  id: string;
  name: string;
  subscribed: boolean;
  instagram: {
    id: string;
    username: string;
  } | null;
};

type RawAccount = {
  id?: string;
  name?: string;
  access_token?: string;
  instagram_business_account?: {
    id?: string;
    username?: string;
  };
};

async function fetchAccountsRaw(systemToken: string): Promise<RawAccount[]> {
  if (!systemToken.trim()) return [];
  const res = await fetch(
    `https://graph.facebook.com/${WHATSAPP_GRAPH_VERSION}/me/accounts?fields=id,name,access_token,instagram_business_account{id,username}`,
    {
      headers: { Authorization: `Bearer ${systemToken.trim()}` },
      cache: "no-store",
      signal: AbortSignal.timeout(12000),
    },
  );
  if (!res.ok) return [];
  const json = (await res.json().catch(() => ({}))) as { data?: RawAccount[] };
  return Array.isArray(json.data) ? json.data : [];
}

export async function discoverMetaPages(
  systemToken: string,
): Promise<MetaDiscoveredPage[]> {
  try {
    const accounts = await fetchAccountsRaw(systemToken);
    const out: MetaDiscoveredPage[] = [];
    for (const acc of accounts) {
      if (!acc.id || !acc.name) continue;
      let subscribed = false;
      if (acc.access_token) {
        try {
          const subRes = await fetch(
            `https://graph.facebook.com/${WHATSAPP_GRAPH_VERSION}/${acc.id}/subscribed_apps`,
            {
              headers: { Authorization: `Bearer ${acc.access_token}` },
              cache: "no-store",
              signal: AbortSignal.timeout(8000),
            },
          );
          if (subRes.ok) {
            const subJson = (await subRes.json().catch(() => ({}))) as {
              data?: Array<{ id?: string }>;
            };
            subscribed = Array.isArray(subJson.data) && subJson.data.length > 0;
          }
        } catch {
          subscribed = false;
        }
      }
      out.push({
        id: acc.id,
        name: acc.name,
        subscribed,
        instagram:
          acc.instagram_business_account?.id
            ? {
                id: acc.instagram_business_account.id,
                username: acc.instagram_business_account.username || "",
              }
            : null,
      });
    }
    return out;
  } catch {
    return [];
  }
}

export async function subscribeMetaPageWebhook(
  systemToken: string,
  pageId: string,
): Promise<
  | {
      ok: true;
      pageId: string;
      pageName: string;
      igId: string;
      igUsername: string;
    }
  | { ok: false; error: string }
> {
  try {
    const accounts = await fetchAccountsRaw(systemToken);
    const page = accounts.find((a) => a.id === pageId);
    if (!page || !page.access_token) {
      return {
        ok: false,
        error: "تعذر العثور على الصفحة أو رمز الوصول الخاص بها في Meta.",
      };
    }

    const res = await fetch(
      `https://graph.facebook.com/${WHATSAPP_GRAPH_VERSION}/${page.id}/subscribed_apps`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${page.access_token}`,
        },
        body: JSON.stringify({
          subscribed_fields: [
            "messages",
            "messaging_postbacks",
            "message_deliveries",
            "message_reads",
          ],
        }),
        signal: AbortSignal.timeout(12000),
      },
    );
    const json = (await res.json().catch(() => ({}))) as {
      success?: boolean;
      error?: { message?: string };
    };
    if (!res.ok || !json.success) {
      return {
        ok: false,
        error:
          json.error?.message ||
          `فشل تفعيل اشتراك Webhook للصفحة (HTTP ${res.status})`,
      };
    }

    return {
      ok: true,
      pageId: page.id!,
      pageName: page.name || page.id!,
      igId: page.instagram_business_account?.id || "",
      igUsername: page.instagram_business_account?.username || "",
    };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : "خطأ شبكة أثناء ربط الصفحة",
    };
  }
}

export async function fetchMetaSenderName(
  systemToken: string,
  pageId: string,
  senderId: string,
  channel: "messenger" | "instagram",
): Promise<string | null> {
  try {
    const accounts = await fetchAccountsRaw(systemToken);
    const page = pageId
      ? accounts.find((a) => a.id === pageId)
      : accounts[0];
    const token = page?.access_token || systemToken;
    const fields = channel === "instagram" ? "name,username" : "name,first_name,last_name";
    const res = await fetch(
      `https://graph.facebook.com/${WHATSAPP_GRAPH_VERSION}/${encodeURIComponent(senderId)}?fields=${fields}`,
      {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      },
    );
    if (!res.ok) return null;
    const json = (await res.json().catch(() => ({}))) as {
      name?: string;
      username?: string;
      first_name?: string;
      last_name?: string;
    };
    return (
      json.name?.trim() ||
      [json.first_name, json.last_name].filter(Boolean).join(" ").trim() ||
      (json.username ? `@${json.username}` : "") ||
      null
    );
  } catch {
    return null;
  }
}

export async function sendMetaDirectMessage(params: {
  systemToken: string;
  pageId?: string;
  channel: "messenger" | "instagram";
  recipientId: string;
  text: string;
}): Promise<
  | { ok: true; messageId: string | null }
  | { ok: false; error: string }
> {
  if (!params.systemToken.trim()) {
    return { ok: false, error: "رمز Meta النظامي غير مضبوط." };
  }
  if (!params.recipientId.trim()) {
    return {
      ok: false,
      error:
        params.channel === "instagram"
          ? "معرّف عميل إنستغرام غير محفوظ بعد (يجب أن يراسلك العميل أولاً)."
          : "معرّف عميل ماسنجر غير محفوظ بعد (يجب أن يراسلك العميل أولاً).",
    };
  }
  try {
    const accounts = await fetchAccountsRaw(params.systemToken);
    const page = params.pageId
      ? accounts.find((a) => a.id === params.pageId)
      : accounts[0];
    if (!page?.access_token || !page.id) {
      return {
        ok: false,
        error: "لم يُعثر على صفحة فيسبوك مربوطة بالرمز النظامي.",
      };
    }

    const endpoint =
      params.channel === "instagram" && page.instagram_business_account?.id
        ? `https://graph.facebook.com/${WHATSAPP_GRAPH_VERSION}/${page.instagram_business_account.id}/messages`
        : `https://graph.facebook.com/${WHATSAPP_GRAPH_VERSION}/${page.id}/messages`;

    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${page.access_token}`,
      },
      body: JSON.stringify({
        messaging_type: "RESPONSE",
        recipient: { id: params.recipientId.trim() },
        message: { text: params.text.slice(0, 2000) },
      }),
      signal: AbortSignal.timeout(15000),
    });

    const json = (await res.json().catch(() => ({}))) as {
      message_id?: string;
      error?: { message?: string; code?: number };
    };
    if (!res.ok) {
      return {
        ok: false,
        error:
          json.error?.message ||
          `فشل الإرسال عبر Meta ${params.channel} (HTTP ${res.status})`,
      };
    }
    return { ok: true, messageId: json.message_id || null };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "خطأ شبكة أثناء إرسال الرسالة",
    };
  }
}

export type MetaSyncedConversation = {
  channel: "messenger" | "instagram";
  externalThreadId: string;
  participantId: string;
  participantName: string;
  participantUsername: string;
  messages: Array<{
    id: string;
    body: string;
    direction: "inbound" | "outbound";
    senderName: string;
    createdAt: Date;
    mediaUrl: string | null;
    mediaType: string | null;
  }>;
};

type GraphConversation = {
  id?: string;
  participants?: {
    data?: Array<{ id?: string; name?: string; username?: string }>;
  };
  messages?: {
    data?: Array<{
      id?: string;
      message?: string;
      created_time?: string;
      from?: { id?: string; name?: string; username?: string };
      attachments?: {
        data?: Array<{
          mime_type?: string;
          name?: string;
          image_data?: { url?: string };
          video_data?: { url?: string };
          file_url?: string;
        }>;
      };
    }>;
  };
};

export async function fetchMetaConversations(params: {
  systemToken: string;
  pageId?: string;
  igId?: string;
  limit?: number;
}): Promise<{
  ok: boolean;
  messenger: MetaSyncedConversation[];
  instagram: MetaSyncedConversation[];
  warnings: string[];
}> {
  const warnings: string[] = [];
  const messenger: MetaSyncedConversation[] = [];
  const instagram: MetaSyncedConversation[] = [];
  const limit = Math.min(25, Math.max(1, params.limit ?? 15));

  try {
    const accounts = await fetchAccountsRaw(params.systemToken);
    const page = params.pageId
      ? accounts.find((a) => a.id === params.pageId)
      : accounts[0];
    if (!page?.access_token || !page.id) {
      return {
        ok: false,
        messenger,
        instagram,
        warnings: ["لم يُعثر على صفحة فيسبوك مربوطة بالرمز الدائم في Meta."],
      };
    }

    const effectiveIgId = params.igId || page.instagram_business_account?.id || "";

    const parseThreads = (
      rows: GraphConversation[],
      channel: "messenger" | "instagram",
      ownIds: Set<string>,
    ): MetaSyncedConversation[] => {
      const result: MetaSyncedConversation[] = [];
      for (const row of rows) {
        if (!row.id) continue;
        const participants = row.participants?.data || [];
        const other = participants.find((p) => p.id && !ownIds.has(p.id));
        if (!other?.id) continue;
        const msgsRaw = row.messages?.data || [];
        const parsedMsgs = msgsRaw
          .filter((m) => Boolean(m.id))
          .map((m) => {
            const isOutbound = Boolean(m.from?.id && ownIds.has(m.from.id));
            const att = m.attachments?.data?.[0];
            const mediaUrl =
              att?.image_data?.url || att?.video_data?.url || att?.file_url || null;
            const mediaType = att?.image_data?.url
              ? "image"
              : att?.video_data?.url
                ? "video"
                : att?.file_url
                  ? "document"
                  : null;
            const body =
              m.message?.trim() ||
              (mediaType === "image"
                ? `صورة عبر ${channel === "instagram" ? "إنستغرام" : "ماسنجر"}`
                : mediaType === "video"
                  ? `فيديو عبر ${channel === "instagram" ? "إنستغرام" : "ماسنجر"}`
                  : mediaType === "document"
                    ? `مرفق: ${att?.name || "ملف"}`
                    : "");
            return {
              id: m.id!,
              body,
              direction: (isOutbound ? "outbound" : "inbound") as "inbound" | "outbound",
              senderName: isOutbound
                ? page.name || "صفحة Meta"
                : other.name?.trim() || (other.username ? `@${other.username}` : "عميل"),
              createdAt: m.created_time ? new Date(m.created_time) : new Date(),
              mediaUrl,
              mediaType,
            };
          })
          .filter((m) => Boolean(m.body))
          .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());

        if (!parsedMsgs.length) continue;
        result.push({
          channel,
          externalThreadId: row.id,
          participantId: other.id,
          participantName:
            other.name?.trim() ||
            (other.username ? `@${other.username}` : `${channel === "instagram" ? "عميل إنستغرام" : "عميل ماسنجر"} ${other.id.slice(-4)}`),
          participantUsername: other.username?.trim() || "",
          messages: parsedMsgs,
        });
      }
      return result;
    };

    const fields =
      "id,participants,messages.limit(20){id,message,created_time,from,attachments{mime_type,name,image_data,video_data,file_url}}";

    // Pull Messenger conversations
    const msgrRes = await fetch(
      `https://graph.facebook.com/${WHATSAPP_GRAPH_VERSION}/${page.id}/conversations?platform=messenger&limit=${limit}&fields=${encodeURIComponent(fields)}`,
      {
        headers: { Authorization: `Bearer ${page.access_token}` },
        cache: "no-store",
        signal: AbortSignal.timeout(15000),
      },
    ).catch(() => null);

    if (msgrRes && msgrRes.ok) {
      const mj = (await msgrRes.json().catch(() => ({}))) as { data?: GraphConversation[] };
      messenger.push(
        ...parseThreads(mj.data || [], "messenger", new Set([page.id])),
      );
    } else if (msgrRes) {
      const err = (await msgrRes.json().catch(() => ({}))) as { error?: { message?: string } };
      warnings.push(`ماسنجر: ${err.error?.message || `HTTP ${msgrRes.status}`}`);
    }

    // Pull Instagram DM conversations
    if (effectiveIgId) {
      const igRes = await fetch(
        `https://graph.facebook.com/${WHATSAPP_GRAPH_VERSION}/${page.id}/conversations?platform=instagram&limit=${limit}&fields=${encodeURIComponent(fields)}`,
        {
          headers: { Authorization: `Bearer ${page.access_token}` },
          cache: "no-store",
          signal: AbortSignal.timeout(15000),
        },
      ).catch(() => null);

      if (igRes && igRes.ok) {
        const ij = (await igRes.json().catch(() => ({}))) as { data?: GraphConversation[] };
        instagram.push(
          ...parseThreads(ij.data || [], "instagram", new Set([page.id, effectiveIgId])),
        );
      } else if (igRes) {
        const err = (await igRes.json().catch(() => ({}))) as { error?: { message?: string } };
        warnings.push(`إنستغرام: ${err.error?.message || `HTTP ${igRes.status}`}`);
      }
    }

    return { ok: true, messenger, instagram, warnings };
  } catch (error) {
    return {
      ok: false,
      messenger,
      instagram,
      warnings: [
        error instanceof Error ? error.message : "تعذر جلب محادثات Meta الآن",
      ],
    };
  }
}
