import { defineConfig } from "drizzle-kit";
import { databaseUrl } from "./db/url";

export default defineConfig({
  schema: "./db/schema.ts",
  out: "./db/migrations",
  dialect: "postgresql",
  dbCredentials: {
    url: databaseUrl(process.env) ?? "postgres://localhost:5432/ifr",
  },
  strict: true,
  verbose: true,
});
