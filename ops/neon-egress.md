# Neon network transfer

Neon's free plan allows 5 GB a month of public network transfer: every byte that leaves the
database for the internet. The database is about 37 MB, so the allowance is used up by reading the
same rows many times, not by storing a lot. Neon emails as usage approaches the limit (the first email arrived at 82%) and again at 100%.

Who reads the database over the public network:

| Reader                                 | How much                                                                      |
| -------------------------------------- | ----------------------------------------------------------------------------- |
| Vercel functions (pages, APIs, proxy)  | The part that grows with traffic and deploys. Everything below is about this. |
| `ops/ifr-backup.timer` (`pg_dump`)     | About 12 MB a night, around 360 MB a month (7%). Fixed, whatever the traffic. |
| `ifr-ingest.timer` (worker, 03:00 IST) | Small: it reads what it needs to match picks and writes new rows.             |

## Measure

```bash
DATABASE_URL=... pnpm egress
```

Reads production through a read-only session and prints the bytes each hot read pulls from Neon,
against the budgets in `lib/egress.ts`. It exits 1 when a read is over budget. To measure without
touching production, restore a backup into a local database and point `DATABASE_URL` at that.
On 2026-12-18, on the 2026-12-17 backup (3,415 visible picks, 2,731 places, 8 cities):

| Read                                  | Before (2026-12-17) | After  |
| ------------------------------------- | ------------------- | ------ |
| Proxy slug index (`loadIndex`)        | 547 KB              | 182 KB |
| Proxy fingerprint (`loadFingerprint`) | 0.1 KB              | 0.1 KB |
| Near-me cards (`/api/near-index`)     | 1,524 KB            | 726 KB |
| Home, all 8 cities                    | 1,531 KB            | 222 KB |
| City page, Delhi                      | 665 KB              | 317 KB |
| Agree page, Delhi                     | 201 KB              | 101 KB |
| Sitemap                               | 507 KB              | 494 KB |

Run it after a change that touches `lib/public/`, `lib/seo/` or `proxy.ts`, and when Neon sends an
80% email. A budget that trips as the data grows is a prompt to shrink the read or raise the budget
on purpose, not to ignore it.

## Rules that keep it low

1. **Never download the index to find out whether it changed.** `proxy.ts` compares a 0.1 KB
   fingerprint first (`loadFingerprint`) and downloads the index only when that differs, or every
   6 hours as a safety net. The index arrives as one row per kind and city, each a space-separated
   slug list: as one row per slug it was 3x the bytes, mostly per-row framing.
2. **Filter, count and rank in SQL.** A read that fetches every row to show a few pays for every
   row. `getHome` counts dishes, creators and places in SQL and picks its top six there; it then
   fetches full rows for those six only. `getAgree` filters to agreed places in SQL.
3. **Don't repeat wide columns on every row.** `visibleRows` returns a creator id per pick, and one
   small `creators` read fills in names and avatars. The avatar URL alone was 130 bytes on each of
   3,400 picks. Columns only the place page needs (notes, Google id, last verified) stay out of it.
4. **Cache for days, refresh on change.** Public reads use `cacheLife("days")`. The data changes
   only when the worker runs (it revalidates `public` after every run), when an admin acts
   (revalidates `public`) or when a report flags a place (`/api/report` revalidates `public` for
   the one report that crosses the threshold). With `"hours"`, every entry was re-read from Neon up
   to 24 times a day for nothing.
5. **Cache big reads in the shared cache, and keep the entries small.** Reads over about 100 KB
   use `"use cache: remote"` (Vercel Runtime Cache). On Hobby it includes 1M read units and 200K
   write units (8 KB each) a month, across all projects. When either runs out, Vercel pauses the
   runtime cache for the rest of the month and every one of those reads goes to Neon. So
   `cachedCity` and `cachedAllCards` store cards already trimmed by `forBrowser`. Check Vercel →
   Usage → Runtime Cache when Neon usage jumps.
6. **Give CDN-cacheable responses a `Cache-Control`.** `/sitemap.xml` is cached for a day
   (`next.config.ts`). Map tiles, the density heatmap and viewport search use `PUBLIC_DATA_CACHE`
   (`lib/public/cache-control.ts`, 6 hours). At 60 seconds, the map-first city pages fetched tiles
   from Neon on almost every visit. `/api/near-index` is cached for an hour.
7. **Every deploy empties the `"use cache"` entries** (the cache key includes the build ID), so each
   merged PR costs one cold fill of every cached read. Group merges and dependency updates; on
   2026-12-13 seven PRs merged in a day. Next.js 16.5+ built with Turbopack keeps
   `"use cache: remote"` entries across deploys.
8. **CI makes a Neon branch only for a PR that changes `db/migrations`.** Each branch starts a
   compute on the production project, and while Neon has suspended the project for quota, the
   request fails with HTTP 423. Before 2026-12-18 that failed the `db` job on every PR.

## Find the next biggest reader

Neon runs Postgres with `pg_stat_statements` available; it is off until the extension exists.

```sql
create extension if not exists pg_stat_statements;

-- Rows returned per statement. Rows are a fair stand-in for bytes; a wide row (a polygon, a long
-- URL) costs more, so check the biggest few with `pnpm egress` or `select pg_column_size(t.*)`.
select calls, rows, round(rows::numeric / calls) as rows_per_call, left(query, 120) as query
from pg_stat_statements
order by rows desc
limit 15;
```

Let it run for a day, look at the top rows, then `select pg_stat_statements_reset();` before
measuring a change.

## If it is still too high

- Vercel → project → Observability: which paths and user agents get the most requests. If
  crawlers dominate, add a Vercel Firewall rule for bots (the site already uses BotID on forms).
- Run the backup weekly instead of nightly (`ops/ifr-backup.timer`); the restore drill needs one
  dump under 36 hours old, so change `MAX_AGE_HOURS` to match.
- The city page still sends every place's card (Delhi: 1,144) for the map and the distance sort.
  Paging those cards is the next large cut, and it is a product decision.

## 2026-12-18: the free allowance ran out

Neon refused every connection with "Your account or project has exceeded the quota" from the
night of 2026-12-17. Backup and ingest failed, and the site showed empty lists. The 82% email
had arrived before 2026-12-13. That day the redesign made city pages open on the map (vector
tiles cached for only 60 seconds), the visible picks grew by about half (2,297 to 3,415), and seven
deploys each refilled every cache. Rules 2 to 6 above are the fixes.

On 2026-12-18 production moved to a new free Neon project, `fragrant-resonance-31520973`
(Postgres 18, `ap-southeast-1`, created through the Vercel integration), restored from
`ifr-20261217T070018Z.dump` with `pg_restore` 19 (`--no-owner --no-privileges -N neon_auth`; the
app does not use Neon Auth). Row counts matched the dump in all 22 tables, and
`pg_stat_statements` is enabled there. Writes made on the old project after 02:00 EST on
2026-12-17 (that night's ingest, any reports or ratings) are not in the new one; the old project,
`withered-band-75090475`, can be read again after its quota resets.

On Vercel the new project's integration sets `NEWDB_DATABASE_URL` (the old integration still owns
`DATABASE_URL`), and `db/url.ts` prefers it. Local, CI and the workers set `DATABASE_URL` only.
