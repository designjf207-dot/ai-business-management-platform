"use client";

import { useEffect } from "react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Mudeer AI global error:", error);
  }, [error]);

  return (
    <html lang="ar" dir="rtl">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#F5F8F6",
          color: "#1C2926",
          fontFamily: "system-ui, -apple-system, sans-serif",
          padding: "24px",
        }}
      >
        <div
          style={{
            maxWidth: "460px",
            width: "100%",
            background: "#FFFFFF",
            border: "1px solid #E4EBE7",
            borderRadius: "20px",
            padding: "32px",
            textAlign: "center",
          }}
        >
          <h1 style={{ fontSize: "22px", fontWeight: 700, margin: 0 }}>
            تعذّر تحميل «مُدير الذكي» مؤقتاً
          </h1>
          <p style={{ fontSize: "14px", lineHeight: 1.7, color: "#75827D", marginTop: "10px" }}>
            يمكنك إعادة المحاولة الآن — بياناتك محفوظة بالكامل.
          </p>
          {error.digest && (
            <p style={{ fontSize: "11px", color: "#75827D", direction: "ltr" }}>
              Ref: {error.digest}
            </p>
          )}
          <button
            type="button"
            onClick={reset}
            style={{
              marginTop: "18px",
              height: "44px",
              padding: "0 22px",
              borderRadius: "12px",
              border: "none",
              background: "#176B57",
              color: "#FFFFFF",
              fontSize: "14px",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            إعادة المحاولة
          </button>
        </div>
      </body>
    </html>
  );
}
