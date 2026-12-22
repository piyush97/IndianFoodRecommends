import type { Metadata, Viewport } from "next";
import { Analytics as VercelAnalytics } from "@vercel/analytics/next";
import { Analytics } from "../components/Analytics";
import { SCHEME_SCRIPT } from "../lib/color-scheme-script";
import { SITE_URL } from "../lib/seo/site";
import { Inter } from "next/font/google";
import "./globals.css";

// Inter variable: bold tight headlines and regular body from one family (Ghost's type).
const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

// The status bar matches the canvas in each system scheme. color-scheme is not set here: the
// layout writes that meta itself so the toggle script can run right after it.
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#15171a" },
  ],
};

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
      <head>
        {/* "light dark" follows the system; the script swaps in a stored override before
            first paint (lib/color-scheme.ts). globals.css maps this meta to color-scheme. */}
        <meta name="color-scheme" content="light dark" suppressHydrationWarning />
        <script dangerouslySetInnerHTML={{ __html: SCHEME_SCRIPT }} />
      </head>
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
