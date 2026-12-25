import { ImageResponse } from "next/og";

export const size = {
  width: 1200,
  height: 630,
};

export const contentType = "image/png";
export const alt = "NaphIsle — The liquid island for Windows";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          height: "100%",
          width: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: "#fafafa",
          color: "#111216",
          padding: "56px 68px",
          fontFamily: "system-ui, -apple-system, Segoe UI, sans-serif",
        }}
      >
        {/* Top pill silhouette */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            width: "100%",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
            <div
              style={{
                width: "44px",
                height: "44px",
                borderRadius: "12px",
                backgroundColor: "#0a0a0c",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "flex-start",
                paddingTop: "8px",
              }}
            >
              <div
                style={{
                  width: "22px",
                  height: "6px",
                  borderRadius: "999px",
                  backgroundColor: "#fafafa",
                }}
              />
            </div>
            <span
              style={{
                fontSize: "28px",
                fontWeight: 700,
                letterSpacing: "-0.03em",
              }}
            >
              NaphIsle
            </span>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "12px",
              backgroundColor: "#0a0a0c",
              color: "#fafafa",
              borderRadius: "999px",
              padding: "12px 24px",
              fontSize: "18px",
              fontWeight: 600,
            }}
          >
            <span>12:00</span>
            <span style={{ opacity: 0.35 }}>|</span>
            <span>31°</span>
          </div>
        </div>

        {/* Center headline */}
        <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
          <div
            style={{
              fontSize: "68px",
              fontWeight: 700,
              lineHeight: 1.05,
              letterSpacing: "-0.04em",
              maxWidth: "960px",
            }}
          >
            Everything you reach for, tucked into one edge.
          </div>
          <div
            style={{
              fontSize: "26px",
              lineHeight: 1.4,
              color: "#4b4f5b",
              maxWidth: "880px",
            }}
          >
            12 native widgets, Windows Live HUDs, synced lyrics, and local
            SQLite storage — built natively in Rust with Tauri v2.
          </div>
        </div>

        {/* Footer metadata strip */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            borderTop: "1px solid #e4e5e9",
            paddingTop: "24px",
            fontSize: "20px",
            color: "#5e6270",
          }}
        >
          <span>Free for personal use · Source-Available · Windows 10 &amp; 11</span>
          <span style={{ color: "#111216", fontWeight: 600 }}>
            naphisle.naphierawalie.tech
          </span>
        </div>
      </div>
    ),
    { ...size },
  );
}
