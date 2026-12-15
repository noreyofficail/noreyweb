import type { Metadata, Viewport } from "next";
import { Big_Shoulders, Instrument_Serif, JetBrains_Mono } from "next/font/google";

// Fonts are downloaded at build time and served from this site (no request to Google at runtime).
// The public site: condensed capitals for headlines (Big Shoulders at its display size), an italic serif
// for the words people say and one word in each headline, and a monospace for everything else.
const shoulders = Big_Shoulders({ subsets: ["latin"], weight: "variable", axes: ["opsz"], variable: "--font-display", display: "swap" });
const serif = Instrument_Serif({ subsets: ["latin"], weight: "400", style: ["italic"], variable: "--font-serif", display: "swap" });
const mono = JetBrains_Mono({ subsets: ["latin"], weight: "variable", variable: "--font-mono", display: "swap" });

export const metadata: Metadata = {
  title: "Norey · Wedding Podcast by Yeron",
  description: "A wedding beyond the wedding: a wedding podcast with the voices, memories and laughter of your favorite people. Addis Ababa.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#292929",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // The head script adds classes to <html> and <body> before React loads, so React is told not to mind.
    <html lang="en" className={`${shoulders.variable} ${serif.variable} ${mono.variable}`} suppressHydrationWarning>
      <head>
        {/* Marks the page as scripted (hidden intro states) and shows everything after 3 s if a script fails.
            `vt` marks a page that arrived through a page-to-page morph, so its own intro does not fight the morph. */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              "document.documentElement.classList.add('js');" +
              "if(matchMedia('(prefers-reduced-motion: reduce)').matches)document.documentElement.classList.add('rm');" +
              "setTimeout(function(){document.body&&document.body.classList.add('is-ready')},3000);" +
              "addEventListener('pagereveal',function(e){if(e.viewTransition)document.documentElement.classList.add('vt')})",
          }}
        />
      </head>
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}
