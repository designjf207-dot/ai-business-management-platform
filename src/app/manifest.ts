import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "مُدير الذكي — نظام تشغيل الأعمال بالذكاء الاصطناعي",
    short_name: "مُدير الذكي",
    description:
      "منصة إدارة الأعمال والذكاء الاصطناعي للشركات العربية: صندوق وارد موحد (واتساب، إنستغرام، ماسنجر، بريد)، مبيعات، فواتير، تحصيل، وأتمتة ذكية.",
    start_url: "/dashboard/my-day",
    scope: "/",
    display: "standalone",
    orientation: "portrait-primary",
    dir: "rtl",
    lang: "ar",
    background_color: "#F5F8F6",
    theme_color: "#103C35",
    categories: ["business", "productivity", "finance"],
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
    ],
    shortcuts: [
      {
        name: "يومي",
        short_name: "يومي",
        description: "الأولويات والمهام والمواعيد اليومية",
        url: "/dashboard/my-day",
      },
      {
        name: "صندوق الوارد",
        short_name: "الوارد",
        description: "رسائل واتساب وإنستغرام وماسنجر والبريد",
        url: "/dashboard/inbox",
      },
      {
        name: "المالية والفواتير",
        short_name: "المالية",
        description: "الفواتير والمدفوعات والمصروفات والتحصيل",
        url: "/dashboard/finance",
      },
      {
        name: "مركز الذكاء",
        short_name: "الذكاء",
        description: "التحليلات التنبؤية والرادار والتوأم الرقمي",
        url: "/dashboard/intelligence",
      },
    ],
  };
}
