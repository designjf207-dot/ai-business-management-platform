# Mudeer AI — Tactical #1 Playbook (Engineering Reference)

- **Category Wedge:** The #1 Arabic-first AI Business Operating System for WhatsApp/Instagram-driven SMBs (*Chat → CRM 360° → Quotation → Order → Invoice/QR → Collection → Predictive Cash Radar → Executive Copilot*).
- **Shipped Hardening (2027-01-01):**
  - HTTP Security Headers & `poweredByHeader: false` in `next.config.ts`
  - Arabic/RTL PWA manifest (`src/app/manifest.ts`) + brand vector icon (`src/app/icon.svg`)
  - Dynamic branded OpenGraph preview (`src/app/opengraph-image.tsx`), `robots.ts`, `sitemap.ts`, and `SoftwareApplication` JSON-LD
  - Emerald Intelligence RTL recovery boundaries (`error.tsx`, `global-error.tsx`, `not-found.tsx`)
  - Enriched `/api/health` endpoint (`latencyMs`, `db`, `version`, `no-store`)
  - Pure UTF-8 accurate ZATCA Phase-1 TLV Base64 QR encoder/decoder (`src/lib/zatca-qr.ts`) with Vitest coverage (`tests/zatca-qr.test.ts`)
- **Compliance Notice:** `zatca-qr.ts` covers **Phase-1 QR payload (Tags 1–5)** only; full **ZATCA Phase-2** cryptographic clearance (Tags 6–9) requires a certified Fatoora integration/provider.
- **Next High-Leverage Milestones:**
  1. Connect production WhatsApp Business phone number (replacing Meta test number).
  2. Wire `REMINDER_WEBHOOK_URL` / `REMINDER_WEBHOOK_TOKEN` to Make.com Scenario 2 (`#9551127`) + enable `API key` in Make UI.
  3. Add shareable public quote/invoice links with tasteful "Issued via Mudeer AI" viral footer.
  4. Integrate Salla/Zid order webhooks + certified ZATCA Phase-2 partner export + billing/usage metering.
  5. Complete EN/AR i18n toggle and WhatsApp voice-note → task/invoice pipeline.
