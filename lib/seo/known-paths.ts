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

export async function loadIndex(db: Db): Promise<PathIndex> {
  const rows = (await db.execute(sql`
    select 'place' as kind, ci.slug || '/' || p.slug as slug, null as target
    from places p join cities ci on ci.id = p.city_id
    where exists (select 1 from recommendations r where r.place_id = p.id and r.status = 'approved')
    union
    select 'dish', ci.slug || '/' || d.slug, null
    from recommendations r
    join places p on p.id = r.place_id
    join cities ci on ci.id = p.city_id
    join dishes d on d.id = r.dish_id
    where r.status = 'approved'
    union
    select 'creator', slug, null from creators
    union select 'area',ci.slug || '/' || a.slug, null from areas a join cities ci on ci.id=a.city_id
    union select 'walk',ci.slug || '/' || w.slug, null from food_walks w join cities ci on ci.id=w.city_id
    union select 'redirect', ci.slug || '/' || pr.old_slug, p.slug
    from place_redirects pr join places p on p.id = pr.place_id join cities ci on ci.id = p.city_id
    union
    select 'count', ci.slug, count(distinct p.id)::text
    from places p join cities ci on ci.id = p.city_id
    where exists (select 1 from recommendations r where r.place_id = p.id and r.status = 'approved')
    group by ci.slug
  `)) as unknown as {
    kind: "place" | "dish" | "creator" | "area" | "walk" | "redirect" | "count";
    slug: string;
    target: string | null;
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
    creator: index.creators,
    area: index.areas,
    walk: index.walks!,
  };
  index.redirects = new Map();
  index.cityPlaces = new Map();
  for (const { kind, slug, target } of rows) {
    if (kind === "redirect") index.redirects.set(slug, target!);
    else if (kind === "count") index.cityPlaces.set(slug, Number(target));
    else bucket[kind].add(slug);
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
  if (segments.length === 2) return b === "walks" || b === "agree" || index.dishes.has(`${a}/${b}`);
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
