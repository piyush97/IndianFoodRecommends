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
against the budgets in `lib/egress.ts`. It exits 1 when a read is over budget. On 2026-12-13 (2,297
approved picks, 8 cities):

| Read                                  | Bytes from Neon |
| ------------------------------------- | --------------- |
| Proxy slug index (`loadIndex`)        | 431 KB          |
| Proxy fingerprint (`loadFingerprint`) | 0.1 KB          |
| Near-me cards (`/api/near-index`)     | 1,013 KB        |
| Home, all 8 cities                    | 1,020 KB        |
| City page, Delhi                      | 562 KB          |
| Agree page, Delhi                     | 119 KB          |
| Sitemap                               | 356 KB          |

Run it after a change that touches `lib/public/`, `lib/seo/` or `proxy.ts`, and when Neon sends an
80% email. A budget that trips as the data grows is a prompt to shrink the read or raise the budget
on purpose, not to ignore it.

## Rules that keep it low

1. **Never download the index to find out whether it changed.** `proxy.ts` compares a 0.1 KB
   fingerprint first (`loadFingerprint`) and downloads the 431 KB index only when that differs, or
   every 6 hours as a safety net. Before this, every serverless instance re-downloaded the index
   every minute, and every unknown URL forced another download after 10 seconds.
2. **Filter and limit in SQL.** A read that fetches every row to show a few pays for every row.
   `getAgree` used to fetch 575 KB for a 119 KB answer.
3. **Cache big reads in the shared cache.** `"use cache"` lives in one serverless instance's memory.
   Reads over about 100 KB use `"use cache: remote"` in `app/(public)/data.ts`, which all instances
   share. Whether Vercel bills the remote cache is worth a look in the Vercel usage page after the
   first deploy of this change.
4. **Give CDN-cacheable responses a `Cache-Control`.** `/sitemap.xml` is set in `next.config.ts`.
   API routes set `s-maxage` themselves.
5. **Every deploy empties the `"use cache"` entries** (the cache key includes the build ID), so each
   merged PR costs one cold fill of every cached read. Group dependency updates; Dependabot already
   groups the dev dependencies.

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
- The remaining big reads are `getAllCards` (1 MB, near-me) and `getHome` (1 MB, eight cities).
  Both fetch every pick to show a summary; ranking in SQL would cut them by about 80% but changes
  the ranking code, so it needs its own change and tests.
