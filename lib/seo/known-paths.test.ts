import { readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { isKnownPath, STATIC_ROUTES, type PathIndex } from "./known-paths";

const index: PathIndex = {
  places: new Set(["delhi/chache-di-hatti"]),
  dishes: new Set(["delhi/chole-bhature"]),
  creators: new Set(["sadi-gaddi"]),
  areas: new Set(["delhi/kamla-nagar"]),
};
const known = (path: string) => isKnownPath(path.split("/").filter(Boolean), index);

describe("isKnownPath", () => {
  it("accepts real pages", () => {
    for (const path of [
      "/",
      "/delhi",
      "/delhi/chole-bhature",
      "/delhi/place/chache-di-hatti",
      "/delhi/area/kamla-nagar",
      "/delhi/agree",
      "/delhi/fresh",
      "/delhi/place/chache-di-hatti/opengraph-image-1a2b3c",
      "/creator/sadi-gaddi",
      "/creator/sadi-gaddi/kit",
      "/creator/sadi-gaddi/badge",
      "/about",
      "/search",
      "/submit",
      "/opengraph-image-9z",
    ])
      expect(known(path), path).toBe(true);
  });

  it("rejects unknown slugs and stray depth", () => {
    for (const path of [
      "/pune",
      "/delhi/pizza",
      "/mumbai/chole-bhature",
      "/delhi/place/nope",
      "/delhi/area/nope",
      "/delhi/area/kamla-nagar/extra",
      "/delhi/place/chache-di-hatti/extra",
      "/creator/nobody",
      "/creator/sadi-gaddi/a/b",
      "/about/team",
      "/delhi/chole-bhature/more/deep",
    ])
      expect(known(path), path).toBe(false);
  });

  it("accepts more of a city's ranked list from page 2 on", () => {
    expect(known("/delhi/page/2")).toBe(true);
    expect(known("/delhi/page/14")).toBe(true);
    expect(known("/delhi/page/1")).toBe(false);
    expect(known("/delhi/page/0")).toBe(false);
    expect(known("/delhi/page/02")).toBe(false);
    expect(known("/delhi/page/two")).toBe(false);
    expect(known("/delhi/page")).toBe(false);
    expect(known("/atlantis/page/2")).toBe(false);
  });

  it("stops at the city's last page once the index knows its place count", () => {
    // 20 on the city page, then 30 a page: 50 places end exactly on page 2.
    const counted: PathIndex = { ...index, cityPlaces: new Map([["delhi", 50]]) };
    const at = (path: string) => isKnownPath(path.split("/").filter(Boolean), counted);
    expect(at("/delhi/page/2")).toBe(true);
    expect(at("/delhi/page/3")).toBe(false);
    expect(at("/delhi/page/999")).toBe(false);
    const exact: PathIndex = { ...index, cityPlaces: new Map([["delhi", 51]]) };
    expect(isKnownPath(["delhi", "page", "3"], exact)).toBe(true);
    // A city the counts miss (a new one, before the next reload) keeps every page.
    expect(at("/mumbai/page/9")).toBe(true);
  });

  it("knows every top-level route directory", () => {
    const dirs = [...readdirSync("app/(public)"), ...readdirSync("app")]
      .filter((name) => !/[.[(_]/.test(name))
      .filter((name) => !["favicon"].includes(name));
    for (const dir of new Set(dirs))
      expect(STATIC_ROUTES, `add "${dir}" to STATIC_ROUTES`).toContain(dir);
  });
});
