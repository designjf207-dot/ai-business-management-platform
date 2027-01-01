"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";

export type Locale = "ar" | "en";

const STORAGE_KEY = "mudir-lang";

const dict = {
  ar: {
    brand: "مُدير",
    searchPlaceholder: "ابحث في مساحة العمل...",
    create: "إنشاء",
    settings: "الإعدادات والربط",
    askMudeer: "اسأل مُدير",
    askMudeerSub: "لخّص، تابع، وأنشئ مهام بالصوت أو النص",
    logout: "تسجيل الخروج",
    notifications: "التنبيهات",
    langToggle: "EN",
    langTitle: "Switch to English (LTR)",
    groupCommand: "القيادة واليوم",
    groupSales: "العملاء والمبيعات",
    groupFinance: "المال والتقارير",
    groupAi: "الذكاء والأتمتة",
    nav_overview: "نظرة اليوم",
    "nav_my-day": "يومي (My Day)",
    nav_inbox: "صندوق الوارد",
    nav_clients: "العملاء",
    nav_pipeline: "مسار الصفقات",
    nav_orders: "الطلبات والمبيعات",
    nav_billing: "الفواتير والعروض",
    nav_finance: "المالية والربحية",
    nav_calendar: "المواعيد الموحدة",
    nav_tasks: "المهام",
    nav_reports: "التقارير",
    nav_intelligence: "الذكاء والرادار",
    nav_automation: "الأتمتة والوكلاء",
    nav_tools: "الأدوات والفريق",
    nav_settings: "الإعدادات",
    reportsTitle: "تقارير أداء الشركة",
    reportsDesc: "كل رقم هنا محسوب من الطلبات والفواتير المحفوظة. غيّر الفترة أو صدّر التفاصيل للمحاسبة.",
    printPdf: "طباعة / PDF",
    exportCsv: "تصدير CSV",
  },
  en: {
    brand: "Mudeer",
    searchPlaceholder: "Search workspace...",
    create: "Create",
    settings: "Settings & Integrations",
    askMudeer: "Ask Mudeer",
    askMudeerSub: "Summarize, follow up, or create by voice/text",
    logout: "Sign out",
    notifications: "Notifications",
    langToggle: "عربي",
    langTitle: "التبديل إلى العربية (RTL)",
    groupCommand: "Command & Day",
    groupSales: "Clients & Sales",
    groupFinance: "Finance & Reports",
    groupAi: "AI & Automation",
    nav_overview: "Overview",
    "nav_my-day": "My Day",
    nav_inbox: "Unified Inbox",
    nav_clients: "Clients 360°",
    nav_pipeline: "Pipeline",
    nav_orders: "Orders & Sales",
    nav_billing: "Invoices & Quotes",
    nav_finance: "Finance & Profit",
    nav_calendar: "Calendar",
    nav_tasks: "Tasks",
    nav_reports: "Reports",
    nav_intelligence: "BI & Radar",
    nav_automation: "Automation & Agents",
    nav_tools: "Tools & Team",
    nav_settings: "Settings",
    reportsTitle: "Business Performance Reports",
    reportsDesc: "Every figure is calculated live from saved orders and invoices. Switch range or export for accounting.",
    printPdf: "Print / PDF",
    exportCsv: "Export CSV",
  },
} as const;

export type DictKey = keyof (typeof dict)["ar"];

type LocaleContextValue = {
  locale: Locale;
  dir: "rtl" | "ltr";
  setLocale: (next: Locale) => void;
  toggleLocale: () => void;
  t: (key: DictKey) => string;
};

const LocaleContext = createContext<LocaleContextValue | null>(null);

function applyLocale(locale: Locale) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.lang = locale;
  root.dir = locale === "ar" ? "rtl" : "ltr";
}

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>("ar");

  useEffect(() => {
    let saved: Locale = "ar";
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw === "ar" || raw === "en") saved = raw;
    } catch {
      // ignore storage errors
    }
    applyLocale(saved);
    if (saved !== "ar") {
      Promise.resolve().then(() => setLocaleState(saved));
    }
  }, []);

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
    applyLocale(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  }, []);

  const toggleLocale = useCallback(() => {
    setLocale(locale === "ar" ? "en" : "ar");
  }, [locale, setLocale]);

  const t = useCallback((key: DictKey) => dict[locale][key], [locale]);

  return (
    <LocaleContext.Provider
      value={{
        locale,
        dir: locale === "ar" ? "rtl" : "ltr",
        setLocale,
        toggleLocale,
        t,
      }}
    >
      {children}
    </LocaleContext.Provider>
  );
}

export function useLocale(): LocaleContextValue {
  const ctx = useContext(LocaleContext);
  if (!ctx) {
    return {
      locale: "ar",
      dir: "rtl",
      setLocale: () => undefined,
      toggleLocale: () => undefined,
      t: (key: DictKey) => dict.ar[key],
    };
  }
  return ctx;
}
