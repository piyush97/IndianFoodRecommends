// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { PickCard } from "../lib/public/queries";
import { INITIAL_ROWS, MORE_ROWS, NearMeList } from "./NearMeList";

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
  it("shows every row when there are few enough, with no Show more", () => {
    render(<NearMeList cards={cards(INITIAL_ROWS)} citySlug="delhi" emptyText="None" />);
    expect(rows()).toHaveLength(INITIAL_ROWS);
    expect(screen.queryByText(/Show more places/)).toBeNull();
  });

  it("starts with the most picked rows and adds more in place on request", () => {
    const total = INITIAL_ROWS + MORE_ROWS + 5;
    render(<NearMeList cards={cards(total)} citySlug="delhi" emptyText="None" />);
    expect(rows()).toHaveLength(INITIAL_ROWS);
    expect(screen.getByRole("link", { name: "Place 1" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: `Place ${total}` })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /Show more places/ }));
    expect(rows()).toHaveLength(INITIAL_ROWS + MORE_ROWS);
    // Focus lands on the count so a keyboard user is not sent back to the top of the page.
    expect(document.activeElement?.textContent).toBe(
      `Showing ${INITIAL_ROWS + MORE_ROWS} of ${total} places.`,
    );
    fireEvent.click(screen.getByRole("button", { name: /Show more places/ }));
    expect(rows()).toHaveLength(total);
    expect(screen.queryByText(/Show more places/)).toBeNull();
  });

  it("makes Show more a real link to the next page, so crawlers reach every place", () => {
    const total = INITIAL_ROWS + 5;
    render(
      <NearMeList
        cards={cards(total)}
        citySlug="delhi"
        emptyText="None"
        moreHref="/delhi/page/2"
      />,
    );
    const more = screen.getByRole("link", { name: /Show more places/ });
    expect(more.getAttribute("href")).toBe("/delhi/page/2");
    fireEvent.click(more);
    expect(rows()).toHaveLength(total);
  });

  it("starts short again when a different set of cards arrives, such as a diet filter", () => {
    const { rerender } = render(
      <NearMeList cards={cards(INITIAL_ROWS + 5)} citySlug="delhi" emptyText="None" />,
    );
    fireEvent.click(screen.getByRole("button", { name: /Show more places/ }));
    expect(rows()).toHaveLength(INITIAL_ROWS + 5);
    rerender(<NearMeList cards={cards(INITIAL_ROWS + 9)} citySlug="delhi" emptyText="None" />);
    expect(rows()).toHaveLength(INITIAL_ROWS);
    expect(screen.getByRole("button", { name: /Show more places\s*9 left/ })).toBeTruthy();
  });
});
