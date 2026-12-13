// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PickCard } from "../lib/public/queries";
import { ListMapToggle } from "./ListMapToggle";

// The map is a lazy MapLibre bundle; the list view never mounts it.
vi.mock("./PlaceMapLazy", () => ({ PlaceMapLazy: () => null }));

const card = (slug: string, lat: number | null = 28.6): PickCard => ({
  citySlug: "delhi",
  placeSlug: slug,
  placeName: slug.toUpperCase(),
  locality: null,
  lat,
  lng: lat === null ? null : 77.2,
  approx: false,
  creators: [{ slug: "alice", name: "Alice", avatarUrl: null }],
  dishes: ["Momos"],
  videos: 1,
  proof: { platform: "youtube", externalId: "v", tsSeconds: null, creator: "Alice" },
  score: 0,
  pickedOn: "2026-01-01",
  status: "open",
  statusChangedAt: null,
  flagged: false,
});

afterEach(cleanup);

describe("ListMapToggle", () => {
  it("builds the distance-sortable list from `cards` alone, so a page sends them once", () => {
    render(
      <ListMapToggle
        citySlug="delhi"
        cards={[card("a"), card("b"), card("c", null)]}
        nearMe={{ emptyText: "None" }}
      />,
    );
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
    expect(screen.getByRole("link", { name: "B" }).getAttribute("href")).toBe("/delhi/place/b");
    expect(screen.getByRole("button", { name: "Sort by distance from me" })).toBeTruthy();
  });

  it("shows the empty text when there are no cards", () => {
    render(<ListMapToggle citySlug="delhi" cards={[]} nearMe={{ emptyText: "No picks yet." }} />);
    expect(screen.getByRole("status").textContent).toBe("No picks yet.");
  });

  it("still renders a list passed by the page (walks have stops, not cards)", () => {
    render(<ListMapToggle citySlug="delhi" points={[]} list={<p>stops</p>} />);
    expect(screen.getByText("stops")).toBeTruthy();
  });
});
