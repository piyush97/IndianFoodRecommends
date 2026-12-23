import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { schema, type Db } from "../../db";
import { testDb, truncateAll } from "../../db/test-db";
import { freshCutoff, freshTitle, getFresh } from "./queries";

const handle = testDb();
const describeDb = handle ? describe : describe.skip;
const now = new Date("2026-11-06T00:00:00Z");

describe("fresh helpers", () => {
  it("cuts off windowDays before now, floored to the start of the UTC day", () => {
    expect(freshCutoff(now, 7).toISOString()).toBe("2026-10-30T00:00:00.000Z");
    expect(freshCutoff(now, 30).toISOString()).toBe("2026-10-07T00:00:00.000Z");
    // At midday, a video dated on the cutoff day is still inside the window.
    expect(freshCutoff(new Date("2026-11-06T12:00:00Z"), 7).toISOString()).toBe(
      "2026-10-30T00:00:00.000Z",
    );
  });

  it("titles with the live count and window, singular for one", () => {
    expect(freshTitle(3, "Delhi", 7)).toBe("3 new picks in Delhi in the last 7 days");
    expect(freshTitle(1, "Delhi", 7)).toBe("1 new pick in Delhi in the last 7 days");
  });
});

describeDb("getFresh", () => {
  const db = handle?.db as Db;

  beforeAll(async () => {
    await truncateAll(db);
    await db.insert(schema.cities).values([
      { slug: "delhi", name: "Delhi" },
      { slug: "mumbai", name: "Mumbai" },
      { slug: "jaipur", name: "Jaipur" },
    ]);
    await db.insert(schema.creators).values([
      { slug: "one", name: "One" },
      { slug: "two", name: "Two" },
      { slug: "gone", name: "Gone", optedOut: true },
    ]);
    await db.insert(schema.dishes).values([
      { slug: "chole-bhature", name: "Chole Bhature" },
      { slug: "lassi", name: "Lassi" },
    ]);
    await db.insert(schema.places).values([
      { slug: "fresh-place", name: "FRESH PLACE", cityId: 1 },
      { slug: "old-place", name: "OLD PLACE", cityId: 1 },
      { slug: "shut", name: "SHUT", cityId: 1, status: "closed" as const },
      { slug: "far", name: "FAR", cityId: 2 },
    ]);
    await db.insert(schema.sources).values([
      // On the cutoff day: still fresh.
      { platform: "youtube", externalId: "edge", creatorId: 1, publishedOn: "2026-10-30" },
      // Newest pick.
      { platform: "youtube", externalId: "new", creatorId: 2, publishedOn: "2026-11-05" },
      // One day before the cutoff.
      { platform: "youtube", externalId: "old", creatorId: 1, publishedOn: "2026-10-29" },
      // Opted-out creator, recent.
      { platform: "youtube", externalId: "ghost", creatorId: 3, publishedOn: "2026-11-05" },
      // Other city, recent.
      { platform: "youtube", externalId: "far", creatorId: 2, publishedOn: "2026-11-05" },
      // No publish date: the storage date decides. Inserted now, so fresh against a real `now`.
      { platform: "youtube", externalId: "undated", creatorId: 1 },
    ]);
    const ok = { status: "approved" as const };
    await db.insert(schema.recommendations).values([
      { ...ok, sourceId: 1, placeId: 1, dishId: 1, tsSeconds: 90 },
      { ...ok, sourceId: 2, placeId: 1, dishId: 2, tsSeconds: 120 },
      // Same video, place and dish at two moments: one pick, the earliest moment.
      { ...ok, sourceId: 2, placeId: 1, dishId: 1, tsSeconds: 200 },
      { ...ok, sourceId: 2, placeId: 1, dishId: 1, tsSeconds: 60 },
      // A momentless row for the same video/place/dish must not displace the timed one.
      // (The dedupe index coalesces NULL ts to -1, so only one null row fits per dish.)
      { ...ok, sourceId: 2, placeId: 1, dishId: 2 },
      { ...ok, sourceId: 6, placeId: 1, dishId: 1, tsSeconds: 30 },
      { ...ok, sourceId: 3, placeId: 2, dishId: 1 },
      { ...ok, sourceId: 4, placeId: 1, dishId: 1 },
      { ...ok, sourceId: 5, placeId: 4, dishId: 1 },
      // Pending and closed-place picks never reach the page.
      { status: "pending", sourceId: 2, placeId: 1, dishId: 1 },
      { ...ok, sourceId: 2, placeId: 3, dishId: 1 },
    ]);
  });

  afterAll(async () => {
    await handle?.close();
  });

  it("lists only approved, visible picks picked in the window, newest first", async () => {
    const data = await getFresh(db, "delhi", now);
    // The undated pick fell back to its real storage date, so it sorts first.
    expect(data?.picks.map((p) => p.externalId)).toEqual(["undated", "new", "new", "edge"]);
  });

  it("keeps the creator, dish, moment and picked date on each pick", async () => {
    const data = await getFresh(db, "delhi", now);
    expect(data?.picks[1]).toMatchObject({
      placeSlug: "fresh-place",
      creatorSlug: "two",
      dishName: "Chole Bhature",
      tsSeconds: 60,
      pickedOn: "2026-11-05",
    });
    expect(data?.picks[2]).toMatchObject({ dishName: "Lassi", tsSeconds: 120 });
    expect(data?.picks[3].pickedOn).toBe("2026-10-30");
  });

  it("keeps the cutoff-day pick when now is midday, not midnight", async () => {
    const data = await getFresh(db, "delhi", new Date("2026-11-06T12:00:00Z"));
    expect(data?.picks.map((p) => p.externalId)).toEqual(["undated", "new", "new", "edge"]);
  });

  it("falls back to the storage date when the video has no publish date", async () => {
    const data = await getFresh(db, "delhi", new Date());
    const undated = data?.picks.find((p) => p.externalId === "undated");
    expect(undated?.pickedOn).toBe(new Date().toISOString().slice(0, 10));
    // The dated picks from November 2026 are outside a window anchored at the real today.
    expect(data?.picks.map((p) => p.externalId)).toEqual(["undated"]);
  });

  it("scopes to the city, returns an empty list for a known city with no picks, and null for an unknown city", async () => {
    expect((await getFresh(db, "mumbai", now))?.picks.map((p) => p.externalId)).toEqual(["far"]);
    expect(await getFresh(db, "jaipur", now)).toEqual({
      city: { slug: "jaipur", name: "Jaipur" },
      picks: [],
      windowDays: 7,
    });
    expect(await getFresh(db, "nowhere", now)).toBeNull();
  });
});
