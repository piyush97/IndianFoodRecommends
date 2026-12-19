import { withBotId } from "botid/next/config";
import type { NextConfig } from "next";
import { buildCsp } from "./lib/seo/csp";

const csp = buildCsp({
  analytics: Boolean(process.env.NEXT_PUBLIC_UMAMI_WEBSITE_ID),
  dev: process.env.NODE_ENV === "development",
});

const nextConfig: NextConfig = {
  cacheComponents: true,
  // Partial Prefetching embeds a second, complete copy of every page's RSC data in its HTML (the
  // "runtime prefetch" stream) so the client can cache it during hydration. On /delhi that copy was
  // 830 KB of the 3.1 MB document. Phones on 4G pay for every byte; navigation still prefetches.
  partialPrefetching: false,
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
          { key: "Cache-Control", value: "public, s-maxage=86400, stale-while-revalidate=86400" },
        ],
      },
    ];
  },
};

// Adds BotID's challenge rewrites (botid README, step 1).
export default withBotId(nextConfig);
