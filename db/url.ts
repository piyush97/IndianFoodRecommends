/**
 * The Postgres URL the app connects to.
 *
 * Production moved to a new Neon project on 2026-12-18 (see ops/neon-egress.md). The Vercel
 * integration for it sets NEWDB_DATABASE_URL, while DATABASE_URL still names the old project, so
 * the new one wins when it is set. Local, CI and the workers set DATABASE_URL only. To go back,
 * revert this commit or remove NEWDB_DATABASE_URL in Vercel.
 */
export function databaseUrl(env: Record<string, string | undefined>): string | undefined {
  return env.NEWDB_DATABASE_URL || env.DATABASE_URL;
}
