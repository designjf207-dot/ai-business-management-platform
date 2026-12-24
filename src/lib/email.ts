export function isDirectEmailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY?.trim());
}

export async function sendDirectEmail(params: {
  to: string;
  subject: string;
  text: string;
  fromName?: string;
  replyTo?: string;
}): Promise<
  | { ok: true; messageId: string | null }
  | { ok: false; error: string }
> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) {
    return {
      ok: false,
      error: "خدمة الإرسال المباشر للبريد (RESEND_API_KEY) غير مفعّلة على الخادم.",
    };
  }

  const rawFrom =
    process.env.RESEND_FROM_EMAIL?.trim() || "onboarding@resend.dev";
  const from = params.fromName?.trim()
    ? `${params.fromName.replace(/[<>]/g, "").trim()} <${rawFrom}>`
    : rawFrom;

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        from,
        to: [params.to.trim()],
        subject: params.subject.trim() || "رسالة جديدة",
        text: params.text,
        ...(params.replyTo?.trim() ? { reply_to: params.replyTo.trim() } : {}),
      }),
      signal: AbortSignal.timeout(15000),
    });

    const json = (await response.json().catch(() => ({}))) as {
      id?: string;
      message?: string;
      error?: { message?: string };
    };

    if (!response.ok) {
      return {
        ok: false,
        error:
          json.message ||
          json.error?.message ||
          `فشل إرسال البريد (HTTP ${response.status})`,
      };
    }

    return { ok: true, messageId: json.id || null };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : "خطأ شبكة أثناء إرسال البريد الإلكتروني",
    };
  }
}
