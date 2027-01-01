import { ImageResponse } from "next/og";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "Mudeer AI — Emerald Intelligence Business Operating System";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "64px 72px",
          background: "linear-gradient(135deg, #0A2722 0%, #103C35 55%, #176B57 100%)",
          color: "#FFFFFF",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "18px" }}>
            <div
              style={{
                width: "56px",
                height: "56px",
                borderRadius: "16px",
                background: "#C8F169",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#103C35",
                fontSize: "28px",
                fontWeight: 800,
              }}
            >
              M
            </div>
            <div style={{ display: "flex", flexDirection: "column" }}>
              <span style={{ fontSize: "28px", fontWeight: 700, letterSpacing: "-0.02em" }}>
                Mudeer AI
              </span>
              <span style={{ fontSize: "16px", color: "rgba(255,255,255,0.68)" }}>
                Emerald Intelligence OS
              </span>
            </div>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "10px",
              padding: "10px 20px",
              borderRadius: "999px",
              border: "1px solid rgba(200,241,105,0.45)",
              background: "rgba(200,241,105,0.12)",
              color: "#C8F169",
              fontSize: "16px",
              fontWeight: 600,
            }}
          >
            Arabic-First AI Business OS
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "20px", maxWidth: "960px" }}>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              fontSize: "60px",
              fontWeight: 800,
              lineHeight: 1.12,
              letterSpacing: "-0.03em",
            }}
          >
            <span>From Customer Chat to Cash Collection</span>
            <span style={{ color: "#C8F169" }}>One Intelligent Business OS.</span>
          </div>
          <div
            style={{
              display: "flex",
              fontSize: "24px",
              color: "rgba(255,255,255,0.78)",
              lineHeight: 1.4,
            }}
          >
            Unified WhatsApp, Instagram, Messenger & Email Inbox • CRM 360° • Finance & Invoices •
            Predictive Radar • Automation Agents
          </div>
        </div>

        <div style={{ display: "flex", gap: "18px" }}>
          {[
            ["Omnichannel Inbox", "WhatsApp · IG · Email"],
            ["Finance & Radar", "Cash Flow · Risk Alerts"],
            ["Executive Copilot", "Voice · Actions · Memory"],
          ].map(([title, sub]) => (
            <div
              key={title}
              style={{
                flex: 1,
                display: "flex",
                flexDirection: "column",
                gap: "6px",
                padding: "20px 24px",
                borderRadius: "18px",
                background: "rgba(255,255,255,0.08)",
                border: "1px solid rgba(255,255,255,0.14)",
              }}
            >
              <span style={{ fontSize: "19px", fontWeight: 700, color: "#FFFFFF" }}>{title}</span>
              <span style={{ fontSize: "15px", color: "#C8F169" }}>{sub}</span>
            </div>
          ))}
        </div>
      </div>
    ),
    { ...size },
  );
}
