import { withBotId } from "botid/next/config";
import type { NextConfig } from "next";
import { buildCsp } from "./lib/seo/csp";

const csp = buildCsp({
  analytics: Boolean(process.env.NEXT_PUBLIC_UMAMI_WEBSITE_ID),
  dev: process.env.NODE_ENV === "development",
});

const nextConfig: NextConfig = {
  cacheComponents: true,
  // PROTOTYPE (wayfinder #156): let a phone on the LAN load `pnpm prototype`. Dev server only.
  allowedDevOrigins: ["127.0.0.1", "192.168.0.45"],
  partialPrefetching: true,
  poweredByHeader: false,
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "yt3.googleusercontent.com" },
      { protocol: "https", hostname: "yt3.ggpht.com" },
    ],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          // geolocation=(self): the opt-in "near me" sort; embeds and other origins stay blocked.
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self)" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
        ],
      },
      {
        // Generated from the database on request. Without this the CDN never kept it, so every
        // crawler visit re-read ~360 KB from Neon. The worker's daily run is the only thing that changes it.
        source: "/sitemap.xml",
        headers: [
          { key: "Cache-Control", value: "public, s-maxage=3600, stale-while-revalidate=86400" },
        ],
      },
    ];
  },
};

// Adds BotID's challenge rewrites (botid README, step 1).
export default withBotId(nextConfig);
