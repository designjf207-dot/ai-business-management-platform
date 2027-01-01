import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { clients } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { callGeminiMultimodalJson } from "@/lib/ai-client";

export async function POST(request: Request) {
  try {
    const auth = await requireAuth();
    const body = (await request.json()) as { mimeType?: string; base64Data?: string };
    const mimeType = String(body.mimeType || "").trim();
    const base64Data = String(body.base64Data || "").replace(/^data:[^;]+;base64,/, "").trim();

    if (!mimeType || !base64Data) {
      return NextResponse.json({ error: "ارفع صورة فاتورة أو مستند PDF أولاً." }, { status: 400 });
    }
    if (!["image/jpeg", "image/png", "image/webp", "application/pdf"].includes(mimeType)) {
      return NextResponse.json({ error: "الصيغ المدعومة: JPG, PNG, WebP, PDF." }, { status: 400 });
    }
    if (base64Data.length > 7_000_000) {
      return NextResponse.json({ error: "حجم الملف كبير جداً (الحد الأقصى ~5MB)." }, { status: 400 });
    }

    const prompt = `Extract structured Arabic/English business invoice or receipt fields from this document.
Return JSON strictly with these keys:
{
  "vendorOrClientName": "",
  "phone": "",
  "email": "",
  "documentNumber": "",
  "issueDate": "YYYY-MM-DD",
  "subtotal": 0,
  "tax": 0,
  "total": 0,
  "currency": "SAR",
  "items": [{ "description": "", "quantity": 1, "unitPrice": 0 }],
  "confidence": "high|medium|low",
  "notes": ""
}
If a field is unreadable, leave empty string or 0. Never guess amounts.`;

    const extracted = await callGeminiMultimodalJson({ prompt, mimeType, base64Data });
    if (!extracted) {
      return NextResponse.json(
        { error: "تعذر استخراج البيانات حالياً — تأكد من وضوح الصورة وتوفّر GEMINI_API_KEY." },
        { status: 503 },
      );
    }

    // Match against existing clients to prevent duplicates
    const clientRows = await db.select().from(clients).where(eq(clients.companyId, auth.user.companyId));
    const nameHint = String(extracted.data.vendorOrClientName || "").trim().toLowerCase();
    const phoneHint = String(extracted.data.phone || "").replace(/[^\d]/g, "").slice(-8);
    const matchedClient = clientRows.find(
      (c) =>
        (phoneHint.length >= 7 && c.phone.replace(/[^\d]/g, "").endsWith(phoneHint)) ||
        (nameHint.length >= 3 && (c.companyName.toLowerCase().includes(nameHint) || nameHint.includes(c.companyName.toLowerCase()))),
    );

    return NextResponse.json({
      ok: true,
      model: extracted.model,
      extracted: extracted.data,
      matchedClient: matchedClient
        ? { id: matchedClient.id, companyName: matchedClient.companyName, name: matchedClient.name }
        : null,
    });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "تعذر تحليل المستند" }, { status: 400 });
  }
}
