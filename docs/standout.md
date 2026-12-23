# Standout ideas

What keeps this site from reading as another restaurant list: the unit is a creator's
assertion plus a timestamp, ranked by distinct creators. The ideas below reuse data the
worker already stores. Nothing here needs a new external service, a price, a rating, or
a photo. All keep the `DESIGN.md` bans: flat, left-aligned, no gradients, no glass, no
emoji, no invented hours or statistics.

Status: idea 1 is built (`/[city]/fresh`). The rest are proposals; the closing section
says the order to try them. Effort is S (one query or page), M (query plus page plus
tests), L (worker change).

## 1. Fresh: new picks in the last 7 days — built

`/[city]/fresh` lists individual picks, newest first, each with the creator, the dish
and the video moment. Rank already gives a recency bonus, but nothing shows what just
landed; a place picked again still shows, so a returning visit has a reason to come
back. Reuses `visibleRows` and `pickedAt` (video publish date, falling back to storage
date). The window is `FRESH_DAYS` in `lib/public/queries.ts`. Effort: S.

## 2. Split verdicts: where creators do not agree

The inverse of `/[city]/agree`. For a dish, when at least two distinct creators picked
two or more places and no place has two or more creators, show the split plainly:
"No consensus yet: three creators, three places." One creator picking two places is
not disagreement. A star-rating site hides this by averaging; here disagreement is the
finding. Reuses `getDishInCity` card data. Effort: S.

## 3. Second opinion on a place page

A place picked by one creator gets a "Also picked for this dish" strip: other places
with approved picks for the same dishes, each with its own creator count and proof
link. `nearbyCards` has no dish filter and takes the nearest 8 places within 1.5 km
first, so filtering its output would miss matches; this needs a dish-aware query over
the place page's dish list. Turns a solo pick from a weak row into a comparison.
Effort: M.

## 4. Creator agreement rate

On a creator page, one line: "X of this creator's Y picks were also picked by another
creator." A creator who often agrees with others reads as a second source, not a lone
voice. `getCreator` only queries that creator's rows, so counting picks by other creators
needs an extra query over place and dish, not just the agree count. No new table.
Effort: S.

## 5. Prove it: show the check, not just the pick

Place pages already show `lastVerified`. Add the verifier's stored answers in plain
words from `recommendations.extracted`. The wording must follow what was actually
checked: `decidePick` enforces `dishGrounded` only for visitor submissions
(`lib/auto-review.ts`), and admin approvals may store no check at all, so a creator
pick can be shown as grounded in the place only, or as unverified. Trust becomes
visible instead of asserted, and it is the one claim a scraper cannot fake without
doing the same work. Reuses `lib/auto-review.ts` output. Effort: M.

## 6. Walk the disagreement

Walks today pick nearby stops. Add a variant that routes a walk through the top place
for several different dishes, so one walk covers the dishes a visitor actually came
for, not just the nearest pins. `getWalks` only reads stored walks; stops are chosen
in `refreshWalks` (`lib/worker/geo.ts`), so this is a worker change, not a page one.
Reuses `walkDirections`. Effort: L.

## 7. A feed for people who follow creators

An RSS/Atom feed per city and per creator, newest picks first. No account, no cookie,
no app. Creators can link it from their bio; visitors who never open the site still
see the day's picks. `getFresh` covers a city, but `getCreator` returns ranked place
cards, not picks in date order, and a quiet week leaves a city feed empty; both need
new date-ordered query work. Effort: M.

## 8. "I watched this" share text

Share buttons do not carry a timestamp today: the place page shares the place and
creator count, the dish page the dish and counts. Add a one-line share format that
names the creator and the moment ("Ayush ordered chole bhature at 12:34"), so a shared
link reads as evidence in a chat, not as a generic title. Reuses `sourceUrl` and
`formatTs`. Effort: S.

## 9. Coverage honesty strip

One flat line on the city page: "Delhi: N places, M creators, K approximate pins."
Cities without coverage stay "soon" with the count behind them. It states the gap
instead of padding it, which is the same honesty as the approximate-pin label.
`getHome` returns place and creator counts but no approximate-pin count, so that one
number needs a new aggregate. Effort: S.

## 10. Dish timeline

On a dish-in-city page, a flat chronology of first and latest picks for that dish, by
creator. Shows whether a dish is a passing video or a standing favourite. Reuses
`pickedAt` per row. Effort: M.

## Deliberately not done

- Price, hours or star ratings fetched and shown as fact. Google ratings stay live-only
  and unstored; opening hours stay OSM-sourced and labelled.
- A photo grid. No licensed photos exist; video embeds load only on click.
- Hindi UI. `foldDiacritics` only strips Latin combining marks; Devanagari search works
  through `SYNONYM_GROUPS` synonyms, not script folding. A full second language is a
  translation project, not a standout.
- Accounts or a stored rating. The list is local-first (`lib/eat-list.ts`); adding an
  account would trade the no-cookie promise for a feature nobody asked for.

## Order to try

1. Fresh (built) — proves the newest-first pattern.
2. Split verdicts and creator agreement rate — both are one query over existing rows.
3. Share text and coverage strip — small, page-level, no new query shape.
4. Prove it, second opinion, dish timeline, feed — page-level depth, each with its
   own query work.
5. Walk the disagreement — only once walks have enough stops per city.
