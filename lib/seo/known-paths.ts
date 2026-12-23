import { sql } from "drizzle-orm";
import type { Db } from "../../db";
import { INITIAL_ROWS, MORE_ROWS } from "../../components/list-size";
import { cityBySlug } from "../cities";

/** Top-level routes that are not cities. `known-paths.test.ts` fails when `app/` gains one that is missing here. */
export const STATIC_ROUTES = [
  "about",
  "admin",
  "api",
  "creator",
  "creators",
  "list",
  "search",
  "submit",
];

/** Slugs that have a page. A superset of what the pages show: a stale entry only means a 200 soft 404, never a wrong 404. */
export type PathIndex = {
  places: Set<string>;
  dishes: Set<string>;
  creators: Set<string>;
  areas: Set<string>;
  walks?: Set<string>;
  /** "city/old-slug" of a merged Duplicate place, to the slug of the place that stayed. */
  redirects?: Map<string, string>;
  /** City slug to how many places its ranked list has, so /delhi/page/999 can answer 404. */
  cityPlaces?: Map<string, number>;
};

/**
 * A few bytes that change whenever a page may have appeared or gone: row counts plus an id total
 * per table the index reads. The proxy compares it before downloading the whole index (hundreds
 * of KB over the Neon connection), so a refresh where nothing changed costs one tiny query.
 * `sum(id)` over approved picks also moves when one pick is approved as another is rejected.
 */
export async function loadFingerprint(db: Db): Promise<string> {
  const rows = (await db.execute(sql`
    select concat_ws(':',
      (select count(*) || '/' || coalesce(max(id), 0) from places),
      (select count(*) || '/' || coalesce(sum(place_id), 0) from place_redirects),
      (select count(*) || '/' || coalesce(sum(id), 0) from recommendations where status = 'approved'),
      (select count(*) || '/' || coalesce(max(id), 0) from dishes),
      (select count(*) || '/' || coalesce(max(id), 0) from creators),
      (select count(*) || '/' || coalesce(max(id), 0) from areas),
      (select count(*) || '/' || coalesce(max(id), 0) from food_walks),
      (select count(*) || '/' || coalesce(max(id), 0) from cities)
    ) as fingerprint
  `)) as unknown as { fingerprint: string }[];
  return rows[0].fingerprint;
}

/**
 * The index arrives as a few dozen rows, one per kind and city, each a space-separated list of
 * slugs (slugs are `[a-z0-9-]`). As one row per slug it was ~12,000 rows and 550 KB over the Neon
 * connection, most of it per-row framing and the repeated city prefix; this is about a quarter.
 */
export async function loadIndex(db: Db): Promise<PathIndex> {
  const rows = (await db.execute(sql`
    with approved as (
      select distinct r.place_id, r.dish_id from recommendations r where r.status = 'approved'
    )
    select 'place' as kind, ci.slug as city, string_agg(p.slug, ' ') as slugs
    from places p join cities ci on ci.id = p.city_id
    where p.id in (select place_id from approved)
    group by ci.slug
    union all
    select 'dish', ci.slug, string_agg(distinct d.slug, ' ')
    from approved a
    join places p on p.id = a.place_id
    join cities ci on ci.id = p.city_id
    join dishes d on d.id = a.dish_id
    group by ci.slug
    union all select 'creator', null, string_agg(slug, ' ') from creators
    union all select 'area', ci.slug, string_agg(a.slug, ' ')
      from areas a join cities ci on ci.id = a.city_id group by ci.slug
    union all select 'walk', ci.slug, string_agg(w.slug, ' ')
      from food_walks w join cities ci on ci.id = w.city_id group by ci.slug
    union all select 'redirect', ci.slug, string_agg(pr.old_slug || '>' || p.slug, ' ')
      from place_redirects pr join places p on p.id = pr.place_id join cities ci on ci.id = p.city_id
      group by ci.slug
    union all
    select 'count', ci.slug, count(*)::text
    from places p join cities ci on ci.id = p.city_id
    where p.id in (select place_id from approved)
    group by ci.slug
  `)) as unknown as {
    kind: "place" | "dish" | "creator" | "area" | "walk" | "redirect" | "count";
    city: string | null;
    slugs: string | null;
  }[];
  const index: PathIndex = {
    places: new Set(),
    dishes: new Set(),
    creators: new Set(),
    areas: new Set(),
    walks: new Set(),
  };
  const bucket = {
    place: index.places,
    dish: index.dishes,
    area: index.areas,
    walk: index.walks!,
  };
  index.redirects = new Map();
  index.cityPlaces = new Map();
  for (const { kind, city, slugs } of rows) {
    if (!slugs) continue;
    if (kind === "count") index.cityPlaces.set(city!, Number(slugs));
    else if (kind === "creator") for (const slug of slugs.split(" ")) index.creators.add(slug);
    else if (kind === "redirect")
      for (const pair of slugs.split(" ")) {
        const [from, to] = pair.split(">");
        index.redirects.set(`${city}/${from}`, to);
      }
    else for (const slug of slugs.split(" ")) bucket[kind].add(`${city}/${slug}`);
  }
  return index;
}

/** Whether a public URL maps to a page that can exist. Anything unknown should answer 404 before rendering starts. */
export function isKnownPath(segments: string[], index: PathIndex): boolean {
  const [a, b, c] = segments;
  if (a === undefined) return true;
  // Metadata image routes (`opengraph-image-<hash>`) check their own params.
  if (segments.some((s) => s.startsWith("opengraph-image"))) return true;
  if (a === "admin" || a === "api") return true;
  if (STATIC_ROUTES.includes(a) && a !== "creator") return segments.length === 1;
  if (a === "creator") return segments.length <= 3 && b !== undefined && index.creators.has(b);
  if (!cityBySlug(a)) return false;
  if (segments.length === 1) return true;
  if (segments.length === 2)
    return b === "walks" || b === "agree" || b === "fresh" || index.dishes.has(`${a}/${b}`);
  if (segments.length === 3 && b === "place")
    return index.places.has(`${a}/${c}`) || (index.redirects?.has(`${a}/${c}`) ?? false);
  if (segments.length === 3 && b === "area") return index.areas.has(`${a}/${c}`);
  if (segments.length === 3 && b === "walk") return index.walks?.has(`${a}/${c}`) ?? false;
  // More of the city's ranked list (/delhi/page/2), up to the last page that has places.
  if (segments.length === 3 && b === "page") {
    if (!/^(?:[2-9]|[1-9]\d+)$/.test(c ?? "")) return false;
    const count = index.cityPlaces?.get(a);
    return count === undefined || firstRowOfPage(Number(c)) < count;
  }
  return false;
}

/** Zero-based position of the first place on /city/page/n; page 1 is the city page itself. */
export function firstRowOfPage(n: number): number {
  return INITIAL_ROWS + (n - 2) * MORE_ROWS;
}

/** Pretends every slug exists, so only the URL's shape decides. */
const EVERY_SLUG = { has: () => true } as unknown as Set<string>;
const ANY_PAGE: PathIndex = {
  places: EVERY_SLUG,
  dishes: EVERY_SLUG,
  creators: EVERY_SLUG,
  areas: EVERY_SLUG,
  walks: EVERY_SLUG,
};

/**
 * Whether a URL has the shape of a page, whatever its slug. A new pick can make `/delhi/momos`
 * real, but nothing makes `/wp-admin/setup` or `/pune/momos` real, so only the first kind is
 * worth reloading the index for.
 */
export function couldBeAPage(segments: string[]): boolean {
  return isKnownPath(segments, ANY_PAGE);
}

/** Where a merged place's old URL now lives (/delhi/place/kept-slug), or null. */
export function redirectFor(segments: string[], index: PathIndex): string | null {
  const [a, b, c] = segments;
  if (segments.length !== 3 || b !== "place") return null;
  const target = index.redirects?.get(`${a}/${c}`);
  return target ? `/${a}/place/${target}` : null;
}
