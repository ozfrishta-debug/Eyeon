import type { Metadata } from "next";
import { Fraunces, Heebo, Outfit } from "next/font/google";
import "leaflet/dist/leaflet.css";
import "./globals.css";

const outfit = Outfit({
  subsets: ["latin"],
  variable: "--font-outfit",
});

const fraunces = Fraunces({
  subsets: ["latin"],
  variable: "--font-fraunces",
});

const heebo = Heebo({
  subsets: ["hebrew", "latin"],
  variable: "--font-heebo",
});

export const metadata: Metadata = {
  title: "SpotPeek — תמונות וביקורות חיות מכל מקום",
  description: "בקשו תמונות, סרטונים וביקורות חיות מכל מקום, ומלאו בקשות קרובות.",
  applicationName: "SpotPeek",
  appleWebApp: {
    title: "SpotPeek",
    capable: true,
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="he" dir="rtl" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var l=localStorage.getItem("eyeon_lang");if(l!=="en")l="he";document.documentElement.lang=l;document.documentElement.dir=l==="he"?"rtl":"ltr";document.title=l==="he"?"SpotPeek — תמונות וביקורות חיות מכל מקום":"SpotPeek — Live photos and reviews from anywhere";}catch(e){}`,
          }}
        />
        <meta property="og:title" content="SpotPeek" />
        <meta property="og:image" content="/og.jpg" />
        <meta property="og:image:type" content="image/jpeg" />
        <meta property="og:image:width" content="1200" />
        <meta property="og:image:height" content="630" />
        <meta name="twitter:card" content="summary_large_image" />
      </head>
      <body className={`${outfit.variable} ${fraunces.variable} ${heebo.variable}`}>{children}</body>
    </html>
  );
}
