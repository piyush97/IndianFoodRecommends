import { describe, expect, it } from "vitest";
import type { PickCard } from "../lib/public/queries";
import { corePoints, mapPoints, type MapPoint } from "./map-points";

const card = (slug: string, lat: number | null, lng: number | null, approx = false): PickCard => ({
  citySlug: "delhi",
  placeSlug: slug,
  placeName: slug.toUpperCase(),
  locality: null,
  lat,
  lng,
  approx,
  creators: [],
  dishes: [],
  videos: 1,
  proof: { platform: "youtube", externalId: "x", tsSeconds: null, creator: "c" },
  score: 0,
  pickedOn: "2026-01-01",
  status: "open",
  statusChangedAt: null,
  flagged: false,
});

describe("mapPoints", () => {
  it("drops places without coordinates and keeps the approx flag", () => {
    expect(
      mapPoints([card("b", null, null), card("a", 28.6, 77.2, true), card("c", 28.7, null)]),
    ).toEqual([{ slug: "a", name: "A", lat: 28.6, lng: 77.2, approx: true, rank: 2 }]);
  });
});

describe("corePoints", () => {
  const pt = (slug: string, lat: number, lng: number): MapPoint => ({
    slug,
    name: slug,
    lat,
    lng,
    approx: false,
  });

  it("drops a pin hundreds of kilometres from the rest of the city", () => {
    const delhi = [
      pt("a", 28.65, 77.23),
      pt("b", 28.63, 77.21),
      pt("c", 28.7, 77.1),
      pt("d", 28.55, 77.25),
    ];
    const nepal = pt("far", 27.7, 85.3);
    expect(corePoints([...delhi, nepal]).map((p) => p.slug)).toEqual(["a", "b", "c", "d"]);
  });

  it("keeps every pin of a city that spreads across its suburbs", () => {
    const ncr = [pt("cp", 28.63, 77.22), pt("gurgaon", 28.46, 77.03), pt("noida", 28.57, 77.32)];
    expect(corePoints(ncr)).toHaveLength(3);
  });

  it("leaves one or two pins alone", () => {
    const two = [pt("a", 28.6, 77.2), pt("b", 19.07, 72.87)];
    expect(corePoints(two)).toEqual(two);
  });
});
