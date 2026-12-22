import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "EyeOn",
    short_name: "EyeOn",
    description: "Request live photos, videos, and business reviews from anywhere, then fulfill nearby requests.",
    start_url: "/",
    display: "standalone",
    background_color: "#10141c",
    theme_color: "#10141c",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
    ],
  };
}
