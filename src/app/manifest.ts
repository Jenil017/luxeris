import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Luxeris",
    short_name: "Luxeris",
    description: "Clean, effective skincare, haircare & home care.",
    start_url: "/",
    display: "standalone",
    background_color: "#fbfcf8",
    theme_color: "#3b6b47",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
