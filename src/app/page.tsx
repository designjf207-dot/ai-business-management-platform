import { LandingPage } from "@/components/landing/landing-page";

const appUrl =
  process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") ||
  "https://ai-business-management-platform-navy.vercel.app";

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "Mudeer AI — مُدير الذكي",
  applicationCategory: "BusinessApplication",
  operatingSystem: "Web, iOS, Android (PWA)",
  inLanguage: ["ar", "en"],
  url: appUrl,
  description:
    "Arabic-first AI Business Operating System uniting WhatsApp, Instagram, Messenger, Email, CRM 360, Invoicing, Collections, Predictive Radar, and Workflow Automation.",
  offers: {
    "@type": "Offer",
    price: "0",
    priceCurrency: "USD",
    description: "Free interactive workspace trial available without credit card.",
  },
};

export default function HomePage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <LandingPage />
    </>
  );
}
