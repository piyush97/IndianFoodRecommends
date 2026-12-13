import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { schema, type Db } from "../../db";
import { testDb, truncateAll } from "../../db/test-db";
import { loadFingerprint, loadIndex } from "./known-paths";

const handle = testDb();
const describeDb = handle ? describe : describe.skip;

describeDb("loadFingerprint", () => {
  const db = handle?.db as Db;
  const recs = schema.recommendations;

  beforeAll(async () => {
    await truncateAll(db);
    await db.insert(schema.cities).values({ slug: "delhi", name: "Delhi" });
    await db.insert(schema.creators).values({ slug: "one", name: "One" });
    await db.insert(schema.dishes).values({ slug: "momos", name: "Momos" });
    await db.insert(schema.places).values({ slug: "a", name: "A", cityId: 1 });
    await db
      .insert(schema.sources)
      .values({ platform: "youtube", externalId: "v1", creatorId: 1, publishedOn: "2026-11-01" });
    await db.insert(recs).values([
      { status: "approved", sourceId: 1, placeId: 1, dishId: 1, tsSeconds: 1 },
      { status: "pending", sourceId: 1, placeId: 1, dishId: 1, tsSeconds: 2 },
    ]);
  });

  afterAll(async () => {
    await truncateAll(db);
    await handle?.close();
  });

  it("stays the same while nothing changes and is far smaller than the index", async () => {
    const first = await loadFingerprint(db);
    expect(await loadFingerprint(db)).toBe(first);
    expect(first.length).toBeLessThan(100);
  });

  it("changes when a place appears", async () => {
    const before = await loadFingerprint(db);
    await db.insert(schema.places).values({ slug: "b", name: "B", cityId: 1 });
    expect(await loadFingerprint(db)).not.toBe(before);
  });

  it("changes when a pick is approved, so its page is not served a 404", async () => {
    const before = await loadFingerprint(db);
    await db.update(recs).set({ status: "approved" }).where(eq(recs.tsSeconds, 2));
    expect(await loadFingerprint(db)).not.toBe(before);
    expect((await loadIndex(db)).places.has("delhi/a")).toBe(true);
  });

  it("changes when one pick is approved as another is rejected, though the count is the same", async () => {
    await db.update(recs).set({ status: "pending" }).where(eq(recs.tsSeconds, 2));
    const before = await loadFingerprint(db);
    await db.update(recs).set({ status: "rejected" }).where(eq(recs.tsSeconds, 1));
    await db.update(recs).set({ status: "approved" }).where(eq(recs.tsSeconds, 2));
    expect(await loadFingerprint(db)).not.toBe(before);
  });

  it("changes when a place is merged and lists the old URL as a redirect", async () => {
    const before = await loadFingerprint(db);
    await db.insert(schema.placeRedirects).values({ oldSlug: "a-old", placeId: 1 });
    expect(await loadFingerprint(db)).not.toBe(before);
    const index = await loadIndex(db);
    expect(index.redirects?.get("delhi/a-old")).toBe("a");
    expect(index.places.has("delhi/a")).toBe(true);
  });
});
