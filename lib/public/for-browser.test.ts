import { describe, expect, it } from "vitest";
import { creatorCount, FACES, forBrowser } from "./for-browser";
import type { PickCard } from "./queries";

const creators = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ slug: `c${i}`, name: `Creator ${i}`, avatarUrl: null }));

const card = (n: number): PickCard => ({
  citySlug: "delhi",
  placeSlug: "sita-ram",
  placeName: "Sita Ram",
  locality: "Paharganj",
  lat: 28.64,
  lng: 77.21,
  approx: false,
  creators: creators(n),
  dishes: ["Chole Bhature"],
  videos: n,
  proof: { platform: "youtube", externalId: "x", tsSeconds: 12, creator: "Creator 0" },
  score: 3,
  pickedOn: "2026-12-01",
  status: "open",
  statusChangedAt: null,
  flagged: false,
});

describe("forBrowser", () => {
  it("keeps the faces a row shows and the full count", () => {
    const [out] = forBrowser([card(9)]);
    expect(out!.creators.map((c) => c.slug)).toEqual(creators(FACES).map((c) => c.slug));
    expect(creatorCount(out!)).toBe(9);
  });

  it("drops the proof video, which no list row shows", () => {
    expect(forBrowser([card(2)])[0]).not.toHaveProperty("proof");
  });

  it("leaves everything a row, the map or the distance sort reads", () => {
    const omit = (c: PickCard) =>
      Object.fromEntries(
        Object.entries(c).filter(([k]) => !["proof", "creators", "creatorCount"].includes(k)),
      );
    expect(omit(forBrowser([card(2)])[0]!)).toEqual(omit(card(2)));
  });
});

describe("creatorCount", () => {
  it("counts the creators list when nothing trimmed it", () => {
    expect(creatorCount(card(3))).toBe(3);
  });
});
