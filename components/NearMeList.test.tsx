// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { PickCard } from "../lib/public/queries";
import { INITIAL_ROWS, NearMeList } from "./NearMeList";

const card = (n: number): PickCard => ({
  citySlug: "delhi",
  placeSlug: `place-${n}`,
  placeName: `Place ${n}`,
  locality: null,
  lat: 28.6,
  lng: 77.2,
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
const cards = (n: number) => Array.from({ length: n }, (_, i) => card(i + 1));
const rows = () => document.querySelectorAll("main ol > li, ol > li");

afterEach(cleanup);

describe("NearMeList", () => {
  it("shows every row when there are few enough, with no button", () => {
    render(<NearMeList cards={cards(INITIAL_ROWS)} citySlug="delhi" emptyText="None" />);
    expect(rows()).toHaveLength(INITIAL_ROWS);
    expect(screen.queryByRole("button", { name: /Show all/ })).toBeNull();
  });

  it("starts with the most picked rows and reveals the rest on request", () => {
    const total = INITIAL_ROWS + 25;
    render(<NearMeList cards={cards(total)} citySlug="delhi" emptyText="None" />);
    expect(rows()).toHaveLength(INITIAL_ROWS);
    expect(screen.getByRole("link", { name: "Place 1" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: `Place ${total}` })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: `Show all ${total} places` }));
    expect(rows()).toHaveLength(total);
    expect(screen.getByRole("link", { name: `Place ${total}` })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Show all/ })).toBeNull();
    // Focus lands on the confirmation so a keyboard user is not sent back to the top of the page.
    expect(document.activeElement?.textContent).toBe(`Showing all ${total} places.`);
  });

  it("starts short again when a different set of cards arrives, such as a diet filter", () => {
    const { rerender } = render(
      <NearMeList cards={cards(INITIAL_ROWS + 5)} citySlug="delhi" emptyText="None" />,
    );
    fireEvent.click(screen.getByRole("button", { name: /Show all/ }));
    expect(rows()).toHaveLength(INITIAL_ROWS + 5);
    rerender(<NearMeList cards={cards(INITIAL_ROWS + 9)} citySlug="delhi" emptyText="None" />);
    expect(rows()).toHaveLength(INITIAL_ROWS);
    expect(
      screen.getByRole("button", { name: `Show all ${INITIAL_ROWS + 9} places` }),
    ).toBeTruthy();
  });
});
