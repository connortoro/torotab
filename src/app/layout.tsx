import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import { SETTINGS_STORAGE_KEY } from "@/lib/storage/localPrefs";
import { THEMES } from "@/lib/theme";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains",
  display: "swap",
});

const THEME_CSS_MAP = Object.fromEntries(
  Object.entries(THEMES).map(([id, theme]) => [
    id,
    {
      "--color-ink-0": theme.css.ink0,
      "--color-ink-1": theme.css.ink1,
      "--color-ink-2": theme.css.ink2,
      "--color-line": theme.css.line,
      "--color-line-2": theme.css.line2,
      "--color-fg-0": theme.css.fg0,
      "--color-fg-1": theme.css.fg1,
      "--color-fg-2": theme.css.fg2,
      "--color-fg-3": theme.css.fg3,
      "--color-amber": theme.css.accent,
      "--color-amber-hi": theme.css.accentHi,
      "--color-accent-2": theme.css.accent2,
      "--color-accent-2-hi": theme.css.accent2Hi,
      "--color-alert": theme.css.alert,
      "--theme-glow-1": theme.css.glow1,
      "--theme-glow-2": theme.css.glow2,
    },
  ])
);

const THEME_INIT_SCRIPT = `(function(){try{var raw=localStorage.getItem(${JSON.stringify(
  SETTINGS_STORAGE_KEY
)});if(!raw)return;var s=JSON.parse(raw);var map=${JSON.stringify(
  THEME_CSS_MAP
)};var vars=s&&map[s.themeId];if(!vars)return;var root=document.documentElement.style;for(var k in vars){root.setProperty(k,vars[k]);}}catch(e){}})();`;

export const metadata: Metadata = {
  title: "torotab — Guitar Tab Player",
  description:
    "Minimal horizontal guitar tab viewer and acoustic player. Bring your own Guitar Pro, MusicXML, or ASCII tabs.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${jetbrainsMono.variable} dark`}
      suppressHydrationWarning
    >
      <head>
        <link rel="preconnect" href="https://www.youtube.com" />
        <link rel="preconnect" href="https://i.ytimg.com" />
        <link rel="preconnect" href="https://s.ytimg.com" />
        <link rel="dns-prefetch" href="https://www.youtube.com" />
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="text-fg-0 font-sans antialiased selection:bg-amber/25 selection:text-fg-0 overflow-x-clip">
        {children}
      </body>
    </html>
  );
}
