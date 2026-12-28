import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import { SETTINGS_STORAGE_KEY } from "@/lib/storage/localPrefs";
import { THEMES, themeVariables } from "@/lib/theme";
import "@fontsource/atkinson-hyperlegible/latin-700.css";
import "@fontsource-variable/fraunces";
import "@fontsource-variable/fraunces/wght-italic.css";
import "@fontsource-variable/space-grotesk";
import "@fontsource/almendra/latin-700.css";
import "@fontsource/barlow-condensed/latin-700.css";
import "@fontsource-variable/doto";
import "./globals.css";
import "./themes.css";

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
  Object.entries(THEMES).map(([id, theme]) => [id, themeVariables(theme)])
);

const THEME_INIT_SCRIPT = `(function(){try{var raw=localStorage.getItem(${JSON.stringify(
  SETTINGS_STORAGE_KEY
)});if(!raw)return;var s=JSON.parse(raw);var map=${JSON.stringify(
  THEME_CSS_MAP
)};var vars=s&&map[s.themeId];if(!vars||!Object.hasOwn(map,s.themeId))return;document.documentElement.dataset.theme=s.themeId;var root=document.documentElement.style;for(var k in vars){root.setProperty(k,vars[k]);}}catch(e){}})();`;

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
