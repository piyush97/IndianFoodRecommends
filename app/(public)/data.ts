import { cacheLife, cacheTag } from "next/cache";
import { db } from "../../db";
import type { DietFilter } from "../../lib/diet";
import { inRequestOrder, listCacheKey } from "../../lib/list-params";
import { forBrowser } from "../../lib/public/for-browser";
import { getArea, getSpatialPicks, listAreas, getWalks } from "../../lib/public/spatial";
import {
  getAgree,
  getAllCards,
  getCity,
  getCreator,
  getDishInCity,
  getFresh,
  getHome,
  getListCards,
  getPlace,
  listActiveCities,
  listCreators,
  placeRedirect,
} from "../../lib/public/queries";

// Cached reads for public pages. Every entry carries the `public` tag so the
// worker can refresh everything after a run with one revalidateTag call.
//
// Lifetimes are "days": the data only changes when the worker runs (daily, then it revalidates
// `public`), an admin acts (revalidates `public`) or a report flags a place (the report route
// revalidates). With "hours" every entry was re-read from Neon up to 24 times a day for nothing.
//
// The big per-city reads use `"use cache: remote"`: `"use cache"` keeps entries in each serverless
// instance's memory, so every cold instance re-read them from Neon (hundreds of KB each, billed
// as network transfer). A remote entry is shared by all instances. The small per-page reads
// (one place, one dish, one creator) stay in memory: a remote lookup would cost more than they do.

export async function cachedCities() {
  "use cache";
  cacheLife("days");
  cacheTag("public");
  return listActiveCities(db);
}

export async function cachedHome(city: string) {
  "use cache: remote";
  cacheLife("days");
  cacheTag("public", `city:${city}`);
  return getHome(db, city);
}

export async function cachedCity(city: string, diet?: DietFilter) {
  "use cache: remote";
  cacheLife("days");
  cacheTag("public", `city:${city}`);
  // Trimmed before caching: the page only ever sends `forBrowser` cards, and a remote entry is
  // billed per 8 KB read and written.
  const data = await getCity(db, city, undefined, diet);
  return data && { ...data, places: forBrowser(data.places) };
}

export async function cachedAgree(city: string) {
  "use cache: remote";
  cacheLife("days");
  cacheTag("public", `city:${city}`);
  return getAgree(db, city);
}

export async function cachedFresh(city: string) {
  "use cache: remote";
  // Hours, not days: the window moves with the clock, so a day-old entry can claim picks
  // are fresh when they are not. The worker still revalidates `public` after each run.
  cacheLife("hours");
  cacheTag("public", `city:${city}`);
  return getFresh(db, city);
}

export async function cachedDish(city: string, dish: string) {
  "use cache";
  cacheLife("days");
  cacheTag("public", `city:${city}`, `dish:${dish}`);
  return getDishInCity(db, city, dish);
}

export async function cachedPlace(city: string, slug: string) {
  "use cache";
  cacheLife("days");
  cacheTag("public", `city:${city}`, `place:${slug}`);
  return getPlace(db, city, slug);
}

export async function cachedPlaceRedirect(city: string, slug: string) {
  "use cache";
  cacheLife("days");
  cacheTag("public", `city:${city}`, `place:${slug}`);
  return placeRedirect(db, city, slug);
}

export async function cachedCreator(slug: string, dish?: string) {
  "use cache";
  cacheLife("days");
  cacheTag("public", `creator:${slug}`);
  return getCreator(db, slug, dish);
}
export async function cachedCreators() {
  "use cache";
  cacheLife("days");
  cacheTag("public");
  return listCreators(db);
}

export async function cachedAreas(city: string) {
  "use cache: remote";
  cacheLife("days");
  cacheTag("public", `city:${city}`);
  return listAreas(db, city);
}

export async function cachedWalks(city: string, slug?: string) {
  "use cache";
  cacheLife("days");
  cacheTag("public", `city:${city}`);
  return getWalks(db, city, slug);
}

export async function cachedArea(city: string, slug: string) {
  "use cache";
  cacheLife("days");
  cacheTag("public", `city:${city}`);
  const area = await getArea(db, city, slug);
  return area ? { area, places: await getSpatialPicks(db, city, { area: slug }) } : null;
}

/** `key` is `listCacheKey(slugs)`: sorted and deduped, so permutations share one entry. */
async function cachedListByKey(key: string) {
  "use cache";
  const slugs = key.split(",").filter(Boolean);
  cacheLife("minutes");
  cacheTag("public", ...slugs.map((s) => `place:${s}`));
  return getListCards(db, slugs);
}

/** Cards for `slugs` (already through `parseListParam`) in the requested order; the order is applied outside the cache. */
export async function cachedList(slugs: string[]) {
  return inRequestOrder(await cachedListByKey(listCacheKey(slugs)), slugs);
}

export async function cachedAllCards() {
  "use cache: remote";
  cacheLife("days");
  cacheTag("public");
  return forBrowser(await getAllCards(db));
}
