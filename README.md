# Indian Food Recommends

Where Indian food vloggers say to eat: each approved pick names the creator and dish and links to that moment in their video.

![Home page: Delhi places ranked by how many distinct food creators picked them](docs/screenshots/home.png)

## Why it exists

Food discovery usually runs on anonymous star ratings and paid placement. This project records a creator's recommendation instead: the place, the dish and the timestamp in their own video, ranked by how many different creators picked the place. Nothing is published until the pick is checked against the video's title and description, and creators can opt out.

## Quickstart

Requires Node.js 22+, pnpm 9.15.9 and Docker. Start local Postgres with PostGIS:

```bash
pnpm install --frozen-lockfile
docker run --rm -d --name ifr-pg -p 127.0.0.1:5432:5432 -e POSTGRES_USER=postgres -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=ifr postgis/postgis:17-3.5
export DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5432/ifr
pnpm db:migrate && pnpm db:seed
pnpm dev
```

Checks: `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test` (integration tests need `DATABASE_URL_TEST`) and `pnpm lint:docs`; browser tests run after a production build with `pnpm e2e:seed && pnpm e2e`. Environment variables, worker commands (`pnpm worker ingest`, `review`, `geo`, ...), the test database and deployment steps are in `CONTRIBUTING.md` and `.env.example`.

## Architecture & Tradeoffs

- **Web:** Next.js App Router. `app/(public)` renders cached reads from `lib/public/queries.ts` over Postgres (`db/schema.ts`, PostGIS + `pg_trgm`); `proxy.ts` turns unknown city, dish, place and creator slugs into real 404s before rendering. `app/admin` sits behind Auth.js with an email allowlist, and `app/api` serves tiles, viewport search, rating, reports, submissions and revalidation.
- **Ingest:** `worker/cli.ts` (`lib/worker/`, `lib/llm/`, `lib/jev/`) reads creator feeds, falling back to `yt-dlp` for older uploads, extracts place/dish/timestamp candidates, verifies them against the video's own title and description, and writes approved or rejected picks with a stored reason. Each run logs to `worker_runs` and revalidates the `public` cache tag.
- **Ranking:** `distinct_creators × 10 + recency_bonus (0-5)`, with deterministic tie-breaks in `lib/public/rank.ts` and queries in `lib/public/queries.ts`. One row per `(video, place, dish, timestamp)` is enforced by a partial unique index, so re-ingest cannot inflate a count.

**Decision:** code, not the model, decides what publishes. `decidePick` in `lib/auto-review.ts` applies fixed thresholds to the verifier's answers; a pick whose video text is unavailable stays `no-video-text` for `pnpm worker retry-unchecked` instead of being approved or discarded. See `docs/ARCHITECTURE.md` and `docs/adr/0006-auto-review-with-human-override.md`.

**Tradeoff and limit:** the ingest worker is a single-machine CLI that needs access to the LLM endpoint, not a hosted queue (ADR 0002). There are no accounts, stored ratings or paid placement: Google ratings are fetched live and never stored, and a place without an OpenStreetMap match stays marked approximate. Data only exists where an approved creator video supports it, so cities without coverage are shown as "soon".

More: `docs/ARCHITECTURE.md` (data model, failure modes), `docs/adr/` (eight decisions with rejected options), `docs/case-study.md` (measured results and open gaps), `docs/slo.md`, `CONTRIBUTING.md`, `LICENSE` (MIT).
