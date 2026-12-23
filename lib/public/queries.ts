import { FRESH_DAYS } from "../fresh";
import { and, eq, inArray, ne, sql, type SQL } from "drizzle-orm";
import { schema, type Db } from "../../db";
import type { Platform } from "./links";
import { CITIES } from "../cities";
import { compareCards, rankScore } from "./rank";
import type { DietFilter } from "../diet";
import { nearbyPlaces } from "../geo";
import { flaggedPlaces } from "../trust";

/** A place near another one; `meters` is null when either pin is only neighbourhood-level. */
export type NearbyCard = PickCard & { meters: number | null };

export type PickCard = {
  citySlug: string;
  placeSlug: string;
  placeName: string;
  locality: string | null;
  lat: number | null;
  lng: number | null;
  approx: boolean;
  /** Every creator, or only the first few once `forBrowser` trimmed it; see `creatorCount`. */
  creators: { slug: string; name: string; avatarUrl: string | null }[];
  /** Set by `forBrowser`, which trims `creators` to the faces a row shows. */
  creatorCount?: number;
  dishes: string[];
  /** Distinct videos that picked this place. */
  videos: number;
  /** The video moment that put the place on the list; `forBrowser` drops it. */
  proof?: { platform: Platform; externalId: string; tsSeconds: number | null; creator: string };
  score: number;
  /** Newest pick date for this place, YYYY-MM-DD. */
  pickedOn: string;
  /** Straight-line distance from an area search; approximate pins remain labelled. */
  distanceM?: number;
  /** "closed" only reaches a card on an eat list; every other path filters closed places out. */
  status: PlaceStatus;
  /** When an admin last changed `status`, ISO 8601. */
  statusChangedAt: string | null;
  /** Three or more distinct visitors reported it closed or moved and nobody has resolved that yet. */
  flagged: boolean;
  /** What the flagging reports say: "moved" only when every one of them says moved. */
  flagKind?: "closed" | "moved";
};

export type PlaceStatus = "open" | "closed" | "moved";

type City = { slug: string; name: string };

/** One visible pick: approved, from a creator who has not opted out. */
type Row = {
  placeId: number;
  tsSeconds: number | null;
  /** Only when `visibleRows` was asked for notes: the place page is the one reader. */
  note?: string | null;
  /** The video's publish date (midnight UTC), or when the pick was stored if that is unknown. */
  pickedAt: Date;
  platform: Platform;
  externalId: string;
  citySlug: string;
  creatorSlug: string;
  creatorName: string;
  creatorAvatarUrl: string | null;
  placeSlug: string;
  placeName: string;
  locality: string | null;
  lat: number | null;
  lng: number | null;
  approx: boolean;
  status: PlaceStatus;
  statusChangedAt: Date | null;
  dishSlug: string;
  dishName: string;
};

async function findCity(db: Db, slug: string): Promise<(City & { id: number }) | null> {
  const [city] = await db
    .select({ id: schema.cities.id, slug: schema.cities.slug, name: schema.cities.name })
    .from(schema.cities)
    .where(eq(schema.cities.slug, slug));
  return city ?? null;
}

const dietWhere = (diet?: DietFilter): SQL[] => (diet ? [eq(schema.dishes.diet, diet)] : []);

/**
 * Closed places are hidden unless `includeClosed`: only a place page and a shared list still show them.
 *
 * Every byte selected here crosses Neon's metered network once per row, and a city has thousands of
 * rows. So a row carries the creator's id, not their name and avatar URL (130 bytes, repeated on
 * every pick); those come from one small `creators` read for just the ids present.
 */
async function visibleRows(
  db: Db,
  opts: { includeClosed?: boolean; notes?: boolean },
  ...filters: SQL[]
): Promise<Row[]> {
  const r = schema.recommendations;
  const s = schema.sources;
  const c = schema.creators;
  const p = schema.places;
  const d = schema.dishes;
  const rows = await db
    .select({
      placeId: p.id,
      tsSeconds: r.tsSeconds,
      ...(opts.notes && { note: r.note }),
      pickedAt:
        sql<Date>`coalesce(${s.publishedOn}::timestamp at time zone 'UTC', ${r.createdAt})`.mapWith(
          r.createdAt,
        ),
      platform: s.platform,
      externalId: s.externalId,
      citySlug: schema.cities.slug,
      creatorId: s.creatorId,
      placeSlug: p.slug,
      placeName: p.name,
      locality: p.locality,
      lat: p.lat,
      lng: p.lng,
      approx: sql<boolean>`coalesce(${p.osmId} like 'approx:%', false)`,
      status: p.status,
      statusChangedAt: p.statusChangedAt,
      dishSlug: d.slug,
      dishName: d.name,
    })
    .from(r)
    .innerJoin(s, eq(s.id, r.sourceId))
    .innerJoin(c, eq(c.id, s.creatorId))
    .innerJoin(p, eq(p.id, r.placeId))
    .innerJoin(d, eq(d.id, r.dishId))
    .innerJoin(schema.cities, eq(schema.cities.id, p.cityId))
    .where(
      and(
        eq(r.status, "approved"),
        eq(c.optedOut, false),
        opts.includeClosed ? undefined : ne(p.status, "closed"),
        ...filters,
      ),
    )
    .orderBy(r.id);
  const creators = await creatorsById(
    db,
    rows.map((row) => row.creatorId),
  );
  return rows.map(({ creatorId, ...row }) => {
    const creator = creators.get(creatorId)!;
    return {
      ...row,
      creatorSlug: creator.slug,
      creatorName: creator.name,
      creatorAvatarUrl: creator.avatarUrl,
    };
  });
}

type CreatorFace = { slug: string; name: string; avatarUrl: string | null };

/** Name and avatar for each creator id, in one query. */
async function creatorsById(db: Db, ids: number[]): Promise<Map<number, CreatorFace>> {
  const wanted = [...new Set(ids)];
  if (wanted.length === 0) return new Map();
  const c = schema.creators;
  const rows = await db
    .select({ id: c.id, slug: c.slug, name: c.name, avatarUrl: c.avatarUrl })
    .from(c)
    .where(sql`${c.id} = any(${`{${wanted.map((id) => Math.trunc(id)).join(",")}}`}::int[])`);
  return new Map(rows.map(({ id, ...face }) => [id, face]));
}

/** Groups rows by place, ranked by `compareCards`. `flags` comes from one `flaggedPlaces` call. */
function toCards(
  rows: Row[],
  now: Date,
  flags: Map<number, "closed" | "moved"> = new Map(),
): PickCard[] {
  const byPlace = new Map<string, Row[]>();
  for (const row of rows) byPlace.set(row.placeSlug, [...(byPlace.get(row.placeSlug) ?? []), row]);

  const cards = [...byPlace.values()].map((group): PickCard => {
    const first = group[0];
    const creators = new Map(
      group.map((g) => [
        g.creatorSlug,
        { slug: g.creatorSlug, name: g.creatorName, avatarUrl: g.creatorAvatarUrl },
      ]),
    );
    const newest = new Date(Math.max(...group.map((g) => g.pickedAt.getTime())));
    const proof = group.find((g) => g.tsSeconds !== null) ?? first;
    return {
      citySlug: first.citySlug,
      placeSlug: first.placeSlug,
      placeName: first.placeName,
      locality: first.locality,
      lat: first.lat,
      lng: first.lng,
      approx: first.approx,
      creators: [...creators.values()],
      dishes: [...new Set(group.map((g) => g.dishName))],
      videos: new Set(group.map((g) => g.externalId)).size,
      proof: {
        platform: proof.platform,
        externalId: proof.externalId,
        tsSeconds: proof.tsSeconds,
        creator: proof.creatorName,
      },
      score: rankScore(creators.size, newest, now),
      pickedOn: newest.toISOString().slice(0, 10),
      status: first.status,
      statusChangedAt: first.statusChangedAt?.toISOString() ?? null,
      flagged: flags.has(first.placeId),
      ...(flags.has(first.placeId) && { flagKind: flags.get(first.placeId) }),
    };
  });
  return cards.sort(compareCards);
}

/** `toCards` with visitor flags for every place in `rows`, read in a single query. */
async function cardsWithFlags(db: Db, rows: Row[], now: Date): Promise<PickCard[]> {
  const flags = await flaggedPlaces(db, [...new Set(rows.map((r) => r.placeId))], now);
  return toCards(rows, now, flags);
}

function countBy<K extends string>(rows: Row[], key: (r: Row) => K) {
  const counts = new Map<K, number>();
  for (const row of rows) counts.set(key(row), (counts.get(key(row)) ?? 0) + 1);
  return counts;
}

/** Cities with at least one visible pick, in registry order. */
export async function listActiveCities(db: Db) {
  const r = schema.recommendations;
  const s = schema.sources;
  const c = schema.creators;
  const p = schema.places;
  const d = schema.dishes;
  // This repeats the visibleRows filter so the whole count is one aggregate; change both together.
  const rows = await db
    .select({
      slug: schema.cities.slug,
      name: schema.cities.name,
      picks: sql<number>`count(*)::int`,
    })
    .from(r)
    .innerJoin(s, eq(s.id, r.sourceId))
    .innerJoin(c, eq(c.id, s.creatorId))
    .innerJoin(p, eq(p.id, r.placeId))
    .innerJoin(d, eq(d.id, r.dishId))
    .innerJoin(schema.cities, eq(schema.cities.id, p.cityId))
    .where(and(eq(r.status, "approved"), eq(c.optedOut, false), ne(p.status, "closed")))
    .groupBy(schema.cities.slug, schema.cities.name);
  const order = CITIES.map((c) => c.slug);
  return rows.sort((a, b) => order.indexOf(a.slug) - order.indexOf(b.slug));
}

/** Picks per dish, most first; the city page's dish chips. */
function dishCounts(rows: Row[]) {
  const names = new Map(rows.map((r) => [r.dishSlug, r.dishName]));
  return [...countBy(rows, (r) => r.dishSlug)]
    .map(([slug, picks]) => ({ slug, name: names.get(slug)!, picks }))
    .sort((a, b) => b.picks - a.picks || a.name.localeCompare(b.name));
}

/** How many places the home page shows per city before "see all". */
const HOME_TOP = 6;

/**
 * The home page's summary of a city: dish and creator counts, how many places and agreed places it
 * has, and its top places. Everything but the top cards is counted in SQL, and the top is chosen
 * there too, so this reads a few KB instead of every pick in the city (Delhi's are 600 KB).
 */
export async function getHome(db: Db, citySlug: string, now = new Date(), diet?: DietFilter) {
  const city = await findCity(db, citySlug);
  if (!city) return null;
  // The `v` CTE repeats the visibleRows filter; change both together.
  const visible = sql`
    with v as (
      select p.id as place_id, s.creator_id, s.external_id, d.slug as dish_slug, d.name as dish_name,
        coalesce(p.osm_id like 'approx:%', false) as approx,
        coalesce(s.published_on::timestamp at time zone 'UTC', r.created_at) as picked_at
      from recommendations r
      join sources s on s.id = r.source_id
      join creators c on c.id = s.creator_id
      join places p on p.id = r.place_id
      join dishes d on d.id = r.dish_id
      where r.status = 'approved' and c.opted_out = false and p.status <> 'closed'
        and p.city_id = ${city.id} ${diet ? sql`and d.diet = ${diet}` : sql``}
    )`;
  const counts = (await db.execute(sql`${visible}
    select 'dish' as kind, dish_slug as key, max(dish_name) as name, count(*)::int as n
      from v group by dish_slug
    union all select 'creator', creator_id::text, null, count(*)::int from v group by creator_id
    union all select 'places', null, null, count(distinct place_id)::int from v
    union all select 'agree', null, null, count(*)::int from (
      select place_id from v group by place_id having count(distinct creator_id) >= 2) agreed
  `)) as unknown as { kind: string; key: string | null; name: string | null; n: number }[];
  // rankScore and compareCards up to the place name, in SQL. rank() gives ties one rank, so every
  // place tied with the last one shown comes back and compareCards breaks the tie below.
  const top = (await db.execute(sql`${visible},
    per_place as (
      select place_id, count(distinct creator_id) as creators, max(picked_at) as newest,
        count(distinct external_id) as videos, count(distinct dish_name) as dishes, bool_or(approx) as approx
      from v group by place_id
    ),
    scored as (
      select place_id, videos, dishes, approx, (newest at time zone 'UTC')::date as picked_on,
        creators * 10 + case
          when extract(epoch from (${now.toISOString()}::timestamptz - newest)) <= 30 * 86400 then 5
          when extract(epoch from (${now.toISOString()}::timestamptz - newest)) <= 90 * 86400 then 3
          when extract(epoch from (${now.toISOString()}::timestamptz - newest)) <= 365 * 86400 then 1
          else 0 end as score
      from per_place
    )
    select place_id from (
      select place_id, rank() over (order by score desc, videos desc, dishes desc, approx, picked_on desc) as rk
      from scored
    ) ranked where rk <= ${HOME_TOP}
  `)) as unknown as { place_id: number }[];

  const topRows = top.length
    ? await visibleRows(
        db,
        {},
        inArray(
          schema.places.id,
          top.map((t) => t.place_id),
        ),
        ...dietWhere(diet),
      )
    : [];
  const faces = await creatorsById(
    db,
    counts.filter((c) => c.kind === "creator").map((c) => Number(c.key)),
  );
  const total = (kind: string) => counts.find((c) => c.kind === kind)?.n ?? 0;
  return {
    city: { slug: city.slug, name: city.name },
    dishes: counts
      .filter((c) => c.kind === "dish")
      .map((c) => ({ slug: c.key!, name: c.name!, picks: c.n }))
      .sort((a, b) => b.picks - a.picks || a.name.localeCompare(b.name)),
    creators: counts
      .filter((c) => c.kind === "creator")
      .map((c) => ({ ...faces.get(Number(c.key))!, picks: c.n }))
      .sort((a, b) => b.picks - a.picks || a.name.localeCompare(b.name)),
    top: (await cardsWithFlags(db, topRows, now)).slice(0, HOME_TOP),
    places: total("places"),
    agreeCount: total("agree"),
  };
}

/** Headline for `/[city]/agree`; `n` is the live count of agreed places. */
export function agreeTitle(n: number, city: string): string {
  return `${n} ${city} ${n === 1 ? "place" : "places"} that more than one food creator recommends`;
}

/** A place two or more distinct creators picked. */
export const isAgreed = (card: PickCard) => card.creators.length >= 2;

export type AgreeCreator = PickCard["creators"][number] & {
  picks: { dish: string; platform: Platform; externalId: string; tsSeconds: number | null }[];
};

/** Places in a city that 2+ distinct creators picked: most creators first, then `compareCards`. */
export async function getAgree(db: Db, citySlug: string, now = new Date()) {
  const city = await findCity(db, citySlug);
  if (!city) return null;
  // Only places two or more creators picked: the database drops the rest, since this page is
  // 110 KB of a city's 567 KB of rows and every byte read counts against Neon's network transfer.
  // The subquery repeats the visibleRows filter; change both together.
  const rows = await visibleRows(
    db,
    {},
    eq(schema.places.cityId, city.id),
    sql`${schema.places.id} in (
      select r2.place_id from recommendations r2
      join sources s2 on s2.id = r2.source_id
      join creators c2 on c2.id = s2.creator_id
      where r2.status = 'approved' and c2.opted_out = false and r2.dish_id is not null
      group by r2.place_id having count(distinct s2.creator_id) >= 2)`,
  );
  const cards = (await cardsWithFlags(db, rows, now)).sort(
    (a, b) => b.creators.length - a.creators.length || compareCards(a, b),
  );
  const places = cards.map((card) => ({
    ...card,
    creators: card.creators.map((c): AgreeCreator => {
      const mine = rows.filter((r) => r.placeSlug === card.placeSlug && r.creatorSlug === c.slug);
      const picks = new Map(
        mine.map((r) => [
          `${r.externalId}|${r.dishName}`,
          {
            dish: r.dishName,
            platform: r.platform,
            externalId: r.externalId,
            tsSeconds: r.tsSeconds,
          },
        ]),
      );
      return { ...c, picks: [...picks.values()] };
    }),
  }));
  return { city: { slug: city.slug, name: city.name }, places };
}

export { FRESH_DAYS };

export function freshCutoff(now: Date, days: number): Date {
  // `publishedOn` is a date, so `pickedAt` is midnight UTC. Floor to the start of that UTC day,
  // or a video dated on the cutoff day would drop out at any time after midnight.
  const d = new Date(now.getTime() - days * 86_400_000);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

/** Headline for `/[city]/fresh`; `n` is the live count of picks in the window. */
export function freshTitle(n: number, city: string, days: number): string {
  return `${n} new ${n === 1 ? "pick" : "picks"} in ${city} in the last ${days} ${days === 1 ? "day" : "days"}`;
}

export type FreshPick = {
  placeSlug: string;
  placeName: string;
  locality: string | null;
  approx: boolean;
  creatorSlug: string;
  creatorName: string;
  creatorAvatarUrl: string | null;
  dishName: string;
  platform: Platform;
  externalId: string;
  tsSeconds: number | null;
  /** Video publish date (midnight UTC), or the storage date, YYYY-MM-DD. */
  pickedOn: string;
};

/**
 * Individual picks from the last `days`, newest first. One row per pick, not per place: a place
 * already on the ranked list still shows when a creator picks it again, with that creator's own
 * dish and video moment. `visibleRows` already drops pending, opted-out and closed picks.
 */
export async function getFresh(
  db: Db,
  citySlug: string,
  now = new Date(),
  days: number = FRESH_DAYS,
) {
  const city = await findCity(db, citySlug);
  if (!city) return null;
  const cutoff = freshCutoff(now, days);
  // Filter in SQL: a city has thousands of rows, and this page only needs one week of them.
  const rows = await visibleRows(
    db,
    {},
    eq(schema.places.cityId, city.id),
    // ISO string, not a Date: postgres-js would serialise a Date in the server's local time.
    sql`coalesce(${schema.sources.publishedOn}::timestamp at time zone 'UTC', ${schema.recommendations.createdAt}) >= ${cutoff.toISOString()}::timestamptz`,
  );
  // One row per video, place and dish: `recs_dedupe_uk` allows several moments for the same
  // dish, but the list shows one pick. Keep the earliest moment.
  const byKey = new Map<string, FreshPick>();
  for (const r of rows) {
    const pick: FreshPick = {
      placeSlug: r.placeSlug,
      placeName: r.placeName,
      locality: r.locality,
      approx: r.approx,
      creatorSlug: r.creatorSlug,
      creatorName: r.creatorName,
      creatorAvatarUrl: r.creatorAvatarUrl,
      dishName: r.dishName,
      platform: r.platform,
      externalId: r.externalId,
      tsSeconds: r.tsSeconds,
      pickedOn: r.pickedAt.toISOString().slice(0, 10),
    };
    // `sources` is unique on (platform, external_id), so the key needs both.
    const key = `${r.platform}|${r.externalId}|${r.placeSlug}|${r.dishSlug}`;
    const kept = byKey.get(key);
    if (
      !kept ||
      (pick.tsSeconds !== null && (kept.tsSeconds === null || pick.tsSeconds < kept.tsSeconds))
    ) {
      byKey.set(key, pick);
    }
  }
  const picks = [...byKey.values()].sort(
    (a, b) =>
      b.pickedOn.localeCompare(a.pickedOn) ||
      a.placeName.localeCompare(b.placeName) ||
      a.dishName.localeCompare(b.dishName) ||
      a.externalId.localeCompare(b.externalId),
  );
  return { city: { slug: city.slug, name: city.name }, picks, windowDays: days };
}

export async function getCity(db: Db, citySlug: string, now = new Date(), diet?: DietFilter) {
  const city = await findCity(db, citySlug);
  if (!city) return null;
  const rows = await visibleRows(db, {}, eq(schema.places.cityId, city.id), ...dietWhere(diet));
  return {
    city: { slug: city.slug, name: city.name },
    dishes: dishCounts(rows),
    places: await cardsWithFlags(db, rows, now),
  };
}

export async function getDishInCity(db: Db, citySlug: string, dishSlug: string, now = new Date()) {
  const city = await findCity(db, citySlug);
  if (!city) return null;
  const [dish] = await db
    .select({ slug: schema.dishes.slug, name: schema.dishes.name })
    .from(schema.dishes)
    .where(eq(schema.dishes.slug, dishSlug));
  if (!dish) return null;
  const rows = await visibleRows(
    db,
    {},
    eq(schema.places.cityId, city.id),
    eq(schema.dishes.slug, dishSlug),
  );
  return {
    city: { slug: city.slug, name: city.name },
    dish,
    places: await cardsWithFlags(db, rows, now),
    creatorCount: new Set(rows.map((r) => r.creatorSlug)).size,
  };
}

/**
 * Places picked for any of these dishes (search merges "Chole Bhature" with
 * "Desi Ghee Chole Bhature"), ranked by distinct creators across them.
 */
export async function getDishPicks(
  db: Db,
  dishSlugs: string[],
  now = new Date(),
  diet?: DietFilter,
) {
  if (dishSlugs.length === 0) return [];
  return cardsWithFlags(
    db,
    await visibleRows(db, {}, inArray(schema.dishes.slug, dishSlugs), ...dietWhere(diet)),
    now,
  );
}

/** Ranked cards for the given places (any city); hidden or unknown slugs drop out. */
export async function getPlaceCards(
  db: Db,
  placeSlugs: string[],
  now = new Date(),
  diet?: DietFilter,
  dishSlugs?: string[],
) {
  if (placeSlugs.length === 0) return [];
  const rows = await visibleRows(
    db,
    {},
    inArray(schema.places.slug, placeSlugs),
    ...dietWhere(diet),
    ...(dishSlugs ? [inArray(schema.dishes.slug, dishSlugs)] : []),
  );
  return cardsWithFlags(db, rows, now);
}

/** Every visible place as a card, for the on-device near-me index. */
export async function getAllCards(db: Db, now: Date = new Date()): Promise<PickCard[]> {
  return cardsWithFlags(db, await visibleRows(db, {}), now);
}

/**
 * Shared-list cards in the order of `slugs`. Unknown, unapproved and opted-out places are simply
 * absent. A place closed after it was saved or shared stays, labelled closed.
 */
export async function getListCards(
  db: Db,
  slugs: string[],
  now: Date = new Date(),
): Promise<PickCard[]> {
  const wanted = [...new Set(slugs)].slice(0, 30);
  if (wanted.length === 0) return [];
  const rows = await visibleRows(db, { includeClosed: true }, inArray(schema.places.slug, wanted));
  return (await cardsWithFlags(db, rows, now)).sort(
    (a, b) => wanted.indexOf(a.placeSlug) - wanted.indexOf(b.placeSlug),
  );
}

/** Other places with approved picks within 1.5 km of a pin, nearest first. */
async function nearbyCards(
  db: Db,
  place: { slug: string; lat: number | null; lng: number | null; approx: boolean },
  now: Date,
): Promise<NearbyCard[]> {
  if (place.lat === null || place.lng === null) return [];
  const near = await nearbyPlaces(db, {
    lat: place.lat,
    lng: place.lng,
    radiusKm: 1.5,
    limit: 8,
    exceptSlug: place.slug,
  });
  const cards = await getPlaceCards(
    db,
    near.map((n) => n.slug),
    now,
  );
  const metres = new Map(near.map((n) => [n.slug, n.meters]));
  return (
    cards
      .map((card): NearbyCard => {
        // A neighbourhood-level pin has no real distance, so show none.
        const m = place.approx || card.approx ? null : Math.round(metres.get(card.placeSlug) ?? 0);
        return { ...card, meters: m };
      })
      // Pins in one neighbourhood share a point, so there the picks decide; elsewhere distance does.
      .sort(
        (a, b) =>
          (metres.get(a.placeSlug) ?? 0) - (metres.get(b.placeSlug) ?? 0) || b.score - a.score,
      )
      .slice(0, 5)
  );
}

export async function getPlace(db: Db, citySlug: string, placeSlug: string, now = new Date()) {
  const city = await findCity(db, citySlug);
  if (!city) return null;
  // Direct links and shared pages keep working after a place closes, so this one includes closed.
  const rows = await visibleRows(
    db,
    { includeClosed: true, notes: true },
    eq(schema.places.cityId, city.id),
    eq(schema.places.slug, placeSlug),
  );
  if (rows.length === 0) return null;
  const first = rows[0];
  const flags = await flaggedPlaces(db, [first.placeId], now);
  // Kept out of visibleRows: only this page needs these, and list queries should not carry them.
  const [details] = await db
    .select({
      openingWeek: schema.places.openingWeek,
      googlePlaceId: schema.places.googlePlaceId,
      lastVerified: schema.places.lastVerified,
    })
    .from(schema.places)
    .where(eq(schema.places.id, first.placeId));
  const newest = new Date(Math.max(...rows.map((r) => r.pickedAt.getTime())));

  const creatorsPerDish = new Map<string, { slug: string; name: string; creators: Set<string> }>();
  for (const row of rows) {
    const entry = creatorsPerDish.get(row.dishSlug) ?? {
      slug: row.dishSlug,
      name: row.dishName,
      creators: new Set<string>(),
    };
    entry.creators.add(row.creatorSlug);
    creatorsPerDish.set(row.dishSlug, entry);
  }

  return {
    city: { slug: city.slug, name: city.name },
    place: {
      id: first.placeId,
      slug: first.placeSlug,
      name: first.placeName,
      locality: first.locality,
      lat: first.lat,
      lng: first.lng,
      approx: first.approx,
      lastVerified: details?.lastVerified ?? null,
      status: first.status,
      statusChangedAt: first.statusChangedAt?.toISOString() ?? null,
      flagged: flags.has(first.placeId),
      flagKind: flags.get(first.placeId),
      pickedOn: newest.toISOString().slice(0, 10),
      // "none" marks a lookup that found no confident match.
      googlePlaceId: details?.googlePlaceId === "none" ? null : (details?.googlePlaceId ?? null),
      openingWeek: details?.openingWeek ?? null,
    },
    nearby: await nearbyCards(
      db,
      {
        slug: first.placeSlug,
        lat: first.lat,
        lng: first.lng,
        approx: first.approx,
      },
      now,
    ),
    dishes: [...creatorsPerDish.values()]
      .map((d) => ({ slug: d.slug, name: d.name, creators: d.creators.size }))
      .sort((a, b) => b.creators - a.creators || a.name.localeCompare(b.name)),
    proofs: rows.map((r) => ({
      platform: r.platform,
      externalId: r.externalId,
      tsSeconds: r.tsSeconds,
      note: r.note ?? null,
      creator: { slug: r.creatorSlug, name: r.creatorName },
      dish: r.dishName,
    })),
  };
}

/** Public creators with at least one visible pick, most picks first, then by name. */
export async function listCreators(db: Db) {
  const r = schema.recommendations;
  const s = schema.sources;
  const c = schema.creators;
  const p = schema.places;
  const rows = await db
    .select({
      slug: c.slug,
      name: c.name,
      avatarUrl: c.avatarUrl,
      picks: sql<number>`count(*)::int`,
    })
    .from(r)
    .innerJoin(s, eq(s.id, r.sourceId))
    .innerJoin(c, eq(c.id, s.creatorId))
    .innerJoin(p, eq(p.id, r.placeId))
    .where(and(eq(r.status, "approved"), eq(c.optedOut, false), ne(p.status, "closed")))
    .groupBy(c.slug, c.name, c.avatarUrl);
  return rows.sort((a, b) => b.picks - a.picks || a.name.localeCompare(b.name));
}

export async function getCreator(db: Db, slug: string, dishSlug?: string, now = new Date()) {
  const [creator] = await db
    .select({
      slug: schema.creators.slug,
      name: schema.creators.name,
      ytChannelId: schema.creators.ytChannelId,
      avatarUrl: schema.creators.avatarUrl,
      igHandle: schema.creators.igHandle,
      optedOut: schema.creators.optedOut,
    })
    .from(schema.creators)
    .where(eq(schema.creators.slug, slug));
  if (!creator || creator.optedOut) return null;

  const rows = await visibleRows(db, {}, eq(schema.creators.slug, slug));
  const dishes = [...new Map(rows.map((r) => [r.dishSlug, r.dishName]))]
    .map(([s, name]) => ({ slug: s, name }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const shown = dishSlug ? rows.filter((r) => r.dishSlug === dishSlug) : rows;

  return {
    creator: {
      slug: creator.slug,
      name: creator.name,
      ytChannelId: creator.ytChannelId,
      avatarUrl: creator.avatarUrl,
      igHandle: creator.igHandle,
    },
    dishes,
    picks: await cardsWithFlags(db, shown, now),
    total: rows.length,
  };
}

/** Where a merged place's old URL now points: the kept place's slug, in the same city. */
export async function placeRedirect(db: Db, citySlug: string, oldSlug: string) {
  const [row] = await db
    .select({ slug: schema.places.slug })
    .from(schema.placeRedirects)
    .innerJoin(schema.places, eq(schema.places.id, schema.placeRedirects.placeId))
    .innerJoin(schema.cities, eq(schema.cities.id, schema.places.cityId))
    .where(and(eq(schema.placeRedirects.oldSlug, oldSlug), eq(schema.cities.slug, citySlug)));
  return row?.slug ?? null;
}
