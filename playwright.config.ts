import { defineConfig, devices } from "@playwright/test";
import { requireLocalDbUrl } from "./db/local-url";

const PORT = 3201;

// `next start` reads .env and .env.local, which name the Neon database. Only variables that are
// not already set are taken from those files, so pin the server to the exported local URL and
// blank NEWDB_DATABASE_URL (preferred by db/url.ts) so neither file can win.
const DATABASE_URL = requireLocalDbUrl(process.env.DATABASE_URL, "DATABASE_URL (e2e)");

// Runs the production build against DATABASE_URL (seeded by `tsx e2e/seed.ts`).
export default defineConfig({
  testDir: "e2e",
  timeout: 30_000,
  retries: process.env.CI ? 1 : 0,
  use: { baseURL: `http://localhost:${PORT}`, trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: `pnpm exec next start -p ${PORT}`,
    url: `http://localhost:${PORT}/`,
    reuseExistingServer: false,
    timeout: 60_000,
    env: { DATABASE_URL, NEWDB_DATABASE_URL: "" },
  },
});
