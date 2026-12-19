import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { MotionConfig } from "motion/react";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "مُدير — موظفك الإداري الذكي", template: "%s | مُدير" },
  description: "مساعد واحد يدير رسائل العملاء والمبيعات والفواتير والمواعيد والتقارير للشركات الصغيرة والمتوسطة.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#123d32" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ar" dir="rtl">
      <body><MotionConfig reducedMotion="user">{children}</MotionConfig></body>
    </html>
  );
}
