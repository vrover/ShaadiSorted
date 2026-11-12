import type { Metadata } from "next";
import localFont from "next/font/local";

import "./globals.css";

const newsreader = localFont({
  src: [
    { path: "./fonts/newsreader-normal.woff2", weight: "400 600", style: "normal" },
    { path: "./fonts/newsreader-italic.woff2", weight: "400 600", style: "italic" },
  ],
  variable: "--font-newsreader",
  display: "swap",
  fallback: ["Georgia", "Times New Roman", "serif"],
});

const jakarta = localFont({
  src: "./fonts/plus-jakarta-sans.woff2",
  weight: "400 700",
  variable: "--font-jakarta",
  display: "swap",
  fallback: ["Arial", "Helvetica", "sans-serif"],
});

export const metadata: Metadata = {
  title: { default: "ShaadiSorted", template: "%s | ShaadiSorted" },
  description: "A shared space for planning your wedding, together.",
  icons: {
    icon: [
      { url: "/brand/shaadisorted-icon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/brand/shaadisorted-emblem.svg", type: "image/svg+xml" },
    ],
    apple: { url: "/brand/shaadisorted-icon-192.png", sizes: "192x192", type: "image/png" },
  },
};

export const runtime = "nodejs";

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${newsreader.variable} ${jakarta.variable}`}>
      <body>
        <a className="skip-link" href="#main-content">Skip to content</a>
        {children}
      </body>
    </html>
  );
}
