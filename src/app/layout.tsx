import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { IBM_Plex_Sans_Arabic } from "next/font/google";
import { MotionConfig } from "motion/react";
import { ThemeProvider } from "@/components/theme-provider";
import { LocaleProvider } from "@/components/locale-provider";
import { PwaRuntime } from "@/components/pwa-runtime";
import "./globals.css";

const ibmPlexArabic = IBM_Plex_Sans_Arabic({
  subsets: ["arabic", "latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-ibm-plex-arabic",
  display: "swap",
});

const appUrl =
  process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") ||
  "https://ai-business-management-platform-navy.vercel.app";

export const metadata: Metadata = {
  metadataBase: new URL(appUrl),
  applicationName: "مُدير الذكي",
  title: {
    default: "مُدير الذكي — نظام تشغيل الأعمال بالذكاء الاصطناعي",
    template: "%s | مُدير الذكي",
  },
  description:
    "مركز قيادة ذكي عربي يجمع رسائل العملاء (واتساب، إنستغرام، ماسنجر، بريد) مع المبيعات والفواتير والتحصيل والمواعيد والأتمتة والتحليلات التنبؤية في منصة واحدة.",
  keywords: [
    "مُدير الذكي",
    "Mudeer AI",
    "إدارة الأعمال بالذكاء الاصطناعي",
    "CRM عربي",
    "واتساب بزنس",
    "نظام فواتير",
    "صندوق وارد موحد",
    "أتمتة المبيعات",
  ],
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    locale: "ar_SA",
    url: appUrl,
    siteName: "مُدير الذكي | Mudeer AI",
    title: "مُدير الذكي — نظام تشغيل الأعمال بالذكاء الاصطناعي",
    description:
      "من رسالة العميل إلى عرض السعر والفاتورة والتحصيل ورادار السيولة — في نظام تشغيل عربي واحد مدعوم بالذكاء الاصطناعي.",
  },
  twitter: {
    card: "summary_large_image",
    title: "مُدير الذكي | Mudeer AI — AI Business OS",
    description:
      "Arabic-first AI Business Operating System uniting WhatsApp, Instagram, Messenger, CRM 360°, Finance, and Predictive Radar.",
  },
  appleWebApp: {
    capable: true,
    title: "مُدير الذكي",
    statusBarStyle: "black-translucent",
  },
  robots: {
    index: true,
    follow: true,
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#103C35" },
    { media: "(prefers-color-scheme: dark)", color: "#0A1412" },
  ],
};

const themeInitScript = `(function(){try{var t=localStorage.getItem('mudir-theme')||'light';var d=t==='dark'||(t==='system'&&window.matchMedia('(prefers-color-scheme: dark)').matches);if(d){document.documentElement.classList.add('dark');document.documentElement.style.colorScheme='dark';}var l=localStorage.getItem('mudir-lang');if(l==='en'){document.documentElement.lang='en';document.documentElement.dir='ltr';}}catch(e){}})();`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ar" dir="rtl" className={ibmPlexArabic.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body>
        <ThemeProvider>
          <LocaleProvider>
            <MotionConfig reducedMotion="user">{children}</MotionConfig>
            <PwaRuntime />
          </LocaleProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
