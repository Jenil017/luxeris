import { ImageResponse } from "next/og";

// iOS uses <link rel="apple-touch-icon"> (not the manifest's SVG) for the
// home-screen icon, so we render a 180×180 PNG that matches the brand mark.
export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#3b6b47",
          color: "#fbfcf8",
          fontSize: 120,
          fontFamily: "Georgia, serif",
        }}
      >
        L
      </div>
    ),
    { ...size },
  );
}
