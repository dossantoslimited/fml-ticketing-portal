import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

// The design system's typeface, served from this site (no request to Google from visitors).
const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });

// Page title pattern. Pages are kept out of search engines: this is an internal system.
export const metadata: Metadata = {
  title: { default: "Fourche Maline Ticketing System", template: "%s · Fourche Maline" },
  description: "Corporate travel and document management for Fourche Maline staff.",
  robots: { index: false, follow: false },
};

// The outer HTML for every page.
export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-GB" className={`${inter.variable} antialiased`}>
      <body className="font-sans text-sm">{children}</body>
    </html>
  );
}
