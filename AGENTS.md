# Indian Food Recommends

Next.js 16 App Router app and Node worker over one Postgres database. Read `DESIGN.md`
before UI work, `docs/ARCHITECTURE.md` before data or worker work, and `docs/adr/` for
decisions and their trade-offs.

## Commands

- `pnpm dev` — local app
- `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test` — checks (integration
  tests need `DATABASE_URL_TEST`)
- `pnpm e2e:seed && pnpm e2e` — browser and axe checks after a production build
- `pnpm worker ingest|review|retry-unchecked|dedupe-places|geo|areas|diet|eval` — worker CLI
- `pnpm lint:docs` — Vale over `README.md` and `docs/**/*.md`
- `pnpm db:migrate`, `pnpm db:seed` — migrations and local seed

## Conventions

- Tests first for behavior changes; database tests use `db/test-db.ts`, not mocks.
  Integration tests truncate tables: never point `DATABASE_URL_TEST` at production.
- Tests, `pnpm e2e:seed` and `pnpm e2e` run against local Postgres only; `db/local-url.ts`
  refuses any other host. `.env` names Neon, and its free plan has a transfer quota, so export
  a local `DATABASE_URL` before `pnpm build` or `pnpm e2e`.
- Migrations are append-only; `scripts/check-migrations.mjs` rejects blocking indexes,
  type rewrites and `NOT NULL` columns without defaults.
- Only approved picks are public. Store video ID, creator, place, dish and timestamp; do not
  copy video titles, descriptions, transcripts or thumbnails.
- Copy is plain and specific: no invented ratings, statistics, prices, hours or quotes.
  Label approximate pins and unverified claims.
- Accessibility: WCAG 2.2 AA, 44px targets, visible focus, no horizontal overflow at 360px.
- Design tokens live in `app/globals.css`; route colours are bound to cities (see `DESIGN.md`).

## Anti-Slop Rules

Follow `DESIGN.md` for all UI work and run `pnpm lint:docs` (configured via `.vale.ini` and
`styles/AntiSlop/`) for README and documentation changes.

### Banned UI patterns

- **No decorative gradients:** no purple/indigo dark gradients, ambient `linear-gradient` /
  `radial-gradient` washes, or `background-clip: text` gradient headings.
- **No glowing borders or heavy shadows:** flat surfaces with 1px/2px hairline or inset
  strokes only; never glowing `box-shadow` borders or drop shadows.
- **No unnecessary glassmorphism:** do not add `backdrop-filter` / `backdrop-blur` to cards,
  navbars, or overlays.
- **No SaaS boilerplate layouts:** never center a marketing hero over a 3-column
  icon-in-tinted-circle feature grid, stack uniform rounded marketing cards, or add thick
  colored side-border callout rails.
- **No decorative emojis:** do not put emojis in buttons, headings, nav labels, or copy; use
  monochrome inline SVG icons only where they aid scanning.
- **Direct copy:** state what a control or panel does; no hype or buzzwords.

### Banned README & Docs patterns

- **No emoji headings or decorative badges:** keep Markdown `#` headings emoji-free and limit
  `README.md` to at most 2 functional badges (CI status or package version).
- **No boilerplate or filler lists:** do not add generic bold-lead feature lists or
  solo-repo `Contributing`, `Roadmap`, or `Acknowledgments` sections; do not invent metrics or
  stories.
- **No banned LLM filler words:** `comprehensive`, `seamless`, `robust`, `cutting-edge`,
  `delve`, `leverage`, `empower`, `supercharge`, `revolutionize`, `elevate`, `game-changer`,
  `effortless`, `unlock`.
- **README structure:** title and one-sentence pitch, artifact above the fold, why it exists,
  quickstart, architecture and tradeoffs.
