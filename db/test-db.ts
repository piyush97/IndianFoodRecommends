import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { requireLocalDbUrl } from "./local-url";
import * as schema from "./schema";
import type { Db } from "./index";

/**
 * Returns null when DATABASE_URL_TEST is unset, so DB tests skip cleanly. Throws when it names
 * anything but a local Postgres: these tests truncate tables.
 */
export function testDb(): { db: Db; close: () => Promise<void> } | null {
  const raw = process.env.DATABASE_URL_TEST;
  if (!raw) return null;
  const url = requireLocalDbUrl(raw, "DATABASE_URL_TEST");
  const client = postgres(url, { max: 2, prepare: false });
  return { db: drizzle(client, { schema }), close: () => client.end() };
}

export async function truncateAll(db: Db): Promise<void> {
  await db.execute(
    sql.raw(`TRUNCATE cities, creators, sources, places, dishes, recommendations, submissions,
     place_aliases, dish_aliases, reports, ingest_runs, search_misses, areas, area_aliases, creator_candidates RESTART IDENTITY CASCADE`),
  );
}
