import { ImageResponse } from "next/og";

export const alt = "Luxeris — Skincare, Haircare & Home Care";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// Branded 1200×630 social card, generated at build time (no binary asset to
// keep in sync). Used for both Open Graph and Twitter previews.
export default function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: "90px",
          background:
            "linear-gradient(135deg, #2c5236 0%, #3b6b47 55%, #5d8466 100%)",
          color: "#fbfcf8",
          fontFamily: "sans-serif",
        }}
      >
        <div
          style={{ fontSize: 36, letterSpacing: 10, textTransform: "uppercase" }}
        >
          Luxeris
        </div>
        <div style={{ fontSize: 78, fontWeight: 700, marginTop: 28, lineHeight: 1.1 }}>
          Clean skincare, haircare &amp; home care
        </div>
        <div style={{ fontSize: 34, marginTop: 30, opacity: 0.9 }}>
          Shipped across India
        </div>
      </div>
    ),
    { ...size },
  );
}
