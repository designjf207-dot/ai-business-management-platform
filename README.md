# مُدير الذكي | Mudeer AI Business OS

Arabic-first intelligent business operating system built for SMBs selling and collecting through **WhatsApp, Instagram DM, Messenger, Email, and e-commerce stores (Salla / Zid)**.

- **Live Production:** https://ai-business-management-platform-navy.vercel.app
- **Design System:** **Emerald Intelligence** (`#103C35`, `#176B57`, `#C8F169`, `#F5F8F6`, Light/Dark/System)
- **Languages:** Arabic (`RTL` default) + English (`LTR` shell & reports toggle)

---

## Tech Stack
- **Framework:** Next.js 16.4.6 (App Router, Turbopack) + React 19.2.6 + TypeScript
- **Styling & Motion:** Tailwind CSS v4 + Motion 15 + `IBM Plex Sans Arabic`
- **Database:** Supabase PostgreSQL + Drizzle ORM 0.45.2 (multi-tenant RLS + composite indexes + atomic counters)
- **AI:** Gemini API (with OpenRouter / OpenAI / deterministic fallbacks)
- **Messaging & Automation:** Meta Cloud API (WhatsApp, IG DM, Messenger) + Make.com Cloud Webhooks
- **Testing:** Vitest 5.1.2

---

## Core Modules
- **Command Center & My Day** (`/` overview, `/dashboard/my-day`, `Cmd+K` universal search, smart notifications)
- **Unified Omnichannel Inbox** (`/dashboard/inbox`) — WhatsApp, Instagram, Messenger, Email + one-click **Message → Task / Order / Draft Invoice** AI extractor
- **Clients 360° & Sales Pipeline** (`/dashboard/clients`, `/dashboard/pipeline`, duplicates merge)
- **Billing, Quotes & Finance** (`/dashboard/billing`, `/dashboard/finance`) — **ZATCA Phase-1 TLV Base64 QR**, HMAC-signed 30-day public share pages (`/doc/[token]`) with **one-click quote acceptance**, partial/full payments, expenses, reconciliation
- **BI Engine, Predictive Radar, Business Memory & Digital Twin** (`/dashboard/intelligence`)
- **Automation Rules (`When → If → Then`), 6 Scoped AI Agents & Approval Queue** (`/dashboard/automation`)
- **Templates, CSV Import, Gemini OCR, Team & Audit Logs** (`/dashboard/tools`)
- **Security & PWA** — HTTP security headers, `manifest.webmanifest`, `sw.js` offline resilience, password change + revoke-all-devices (`/api/auth/logout-all`)

---

## Scripts
```bash
npm install
npm run dev        # local dev server
npm test           # Vitest unit tests
npm run lint       # ESLint (0 warnings/errors)
npm run typecheck  # TypeScript check
npm run build      # production build
```

---

## Environment Variables (configure in `.env.local` / Vercel — never commit secrets)
| Variable | Purpose |
| :--- | :--- |
| `DATABASE_URL` | PostgreSQL connection string |
| `GEMINI_API_KEY` | Primary AI engine (optional fallbacks: `OPENROUTER_API_KEY`, `OPENAI_API_KEY`) |
| `WHATSAPP_VERIFY_TOKEN` | Meta webhook verification token |
| `WHATSAPP_APP_SECRET` | Meta webhook HMAC signature verification |
| `STORE_WEBHOOK_TOKEN` | Required secret for `/api/webhooks/store` (Salla / Zid order ingestion) |
| `REMINDER_WEBHOOK_URL` | Optional outbound webhook (e.g., Make.com Scenario 2) for invoice reminders |
| `REMINDER_WEBHOOK_TOKEN` | Optional Bearer token for outbound reminder webhook |
| `SHARE_LINK_SECRET` | Optional dedicated signing secret for `/doc/[token]` public document links |
| `NEXT_PUBLIC_APP_URL` | Canonical production URL for SEO, sitemap, and share links |

---

## Compliance Note
The built-in ZATCA QR helper (`src/lib/zatca-qr.ts`) generates **Phase-1 TLV Base64 QR codes (Tags 1–5)** only. Full **ZATCA Phase-2** cryptographic clearance (Tags 6–9, XML signing, Fatoora CSID) requires a certified e-invoicing integration/provider.
