import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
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
    <html lang="en" className={`${inter.variable} ${jetbrainsMono.variable} dark`}>
      <body className="bg-ink-0 text-fg-0 font-sans antialiased selection:bg-amber/25 selection:text-fg-0 overflow-x-hidden">
        {children}
      </body>
    </html>
  );
}
