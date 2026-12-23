import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "SpotPeek",
    short_name: "SpotPeek",
    description: "בקשו תמונות, סרטונים וביקורות חיות מכל מקום, ומלאו בקשות קרובות.",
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
