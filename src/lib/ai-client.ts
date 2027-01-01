export type AiProviderConfig = {
  engine: "gemini" | "openrouter" | "openai";
  apiKey: string;
  endpoint: string;
  model: string;
  extraHeaders?: Record<string, string>;
};

export function resolveAiProvider(): AiProviderConfig | null {
  const geminiKey = process.env.GEMINI_API_KEY;
  const openRouterKey = process.env.OPENROUTER_API_KEY;
  const openAIKey = process.env.OPENAI_API_KEY;

  if (geminiKey) {
    return {
      engine: "gemini",
      apiKey: geminiKey,
      endpoint: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
      model: process.env.GEMINI_MODEL || "gemini-3.5-flash-lite",
    };
  }
  if (openRouterKey) {
    return {
      engine: "openrouter",
      apiKey: openRouterKey,
      endpoint: "https://openrouter.ai/api/v1/chat/completions",
      model: process.env.OPENROUTER_MODEL || process.env.OPENAI_MODEL || "openai/gpt-4o-mini",
      extraHeaders: {
        "HTTP-Referer": "https://ai-business-management-platform-navy.vercel.app",
        "X-Title": "Mudir AI Business OS",
      },
    };
  }
  if (openAIKey) {
    return {
      engine: "openai",
      apiKey: openAIKey,
      endpoint: "https://api.openai.com/v1/chat/completions",
      model: process.env.OPENAI_MODEL || "gpt-4o-mini",
    };
  }
  return null;
}

export async function callAiChat(params: {
  system: string;
  user: string;
  temperature?: number;
  jsonMode?: boolean;
  timeoutMs?: number;
}): Promise<{ text: string; engine: "gemini" | "openrouter" | "openai" } | null> {
  const provider = resolveAiProvider();
  if (!provider) return null;

  try {
    const res = await fetch(provider.endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${provider.apiKey}`,
        ...(provider.extraHeaders || {}),
      },
      body: JSON.stringify({
        model: provider.model,
        temperature: params.temperature ?? 0.25,
        ...(params.jsonMode ? { response_format: { type: "json_object" } } : {}),
        messages: [
          { role: "system", content: params.system },
          { role: "user", content: params.user },
        ],
      }),
      signal: AbortSignal.timeout(params.timeoutMs ?? 18000),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const text = json.choices?.[0]?.message?.content?.trim();
    return text ? { text, engine: provider.engine } : null;
  } catch {
    return null;
  }
}

export async function callGeminiMultimodalJson(params: {
  prompt: string;
  mimeType: string;
  base64Data: string;
}): Promise<{ data: Record<string, unknown>; model: string } | null> {
  const geminiKey = process.env.GEMINI_API_KEY;
  if (!geminiKey) return null;
  const model = process.env.GEMINI_VISION_MODEL || process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(geminiKey)}`;

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: params.prompt },
              { inline_data: { mime_type: params.mimeType, data: params.base64Data } },
            ],
          },
        ],
        generationConfig: {
          temperature: 0.1,
          responseMimeType: "application/json",
        },
      }),
      signal: AbortSignal.timeout(25000),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const raw = json.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    if (!raw) return null;
    const cleaned = raw.replace(/^```json\s*/i, "").replace(/```\s*$/, "").trim();
    return { data: JSON.parse(cleaned) as Record<string, unknown>, model };
  } catch {
    return null;
  }
}
