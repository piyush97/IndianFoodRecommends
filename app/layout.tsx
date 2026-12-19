import type { Metadata, Viewport } from "next";
import { Analytics as VercelAnalytics } from "@vercel/analytics/next";
import { Analytics } from "../components/Analytics";
import { SITE_URL } from "../lib/seo/site";
import { Inter } from "next/font/google";
import "./globals.css";

// Inter variable: bold tight headlines and regular body from one family (Ghost's type).
const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

// White canvas: the phone status bar blends into the page, and the site is light only.
export const viewport: Viewport = { themeColor: "#ffffff", colorScheme: "light" };

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "Indian Food Recommends", template: "%s · Indian Food Recommends" },
  alternates: { canonical: "/" },
  openGraph: { siteName: "Indian Food Recommends", locale: "en_IN", type: "website" },
  description:
    "Where Indian food vloggers say to eat: places ranked by how many creators picked them, with the video moment.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-IN" className={inter.variable}>
      <body className="min-h-dvh">
        <div className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col px-4">{children}</div>
        <Analytics />
        {/* Vercel Web Analytics: same-origin /_vercel/insights, no cookies. That route exists only
            on Vercel (VERCEL=1 at build and run), so local and CI runs would just log a 404. */}
        {process.env.VERCEL === "1" && <VercelAnalytics />}
      </body>
    </html>
  );
}
