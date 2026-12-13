// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { PickCard } from "../lib/public/queries";
import { PickList } from "./PickList";

afterEach(cleanup);

const card = (over: Partial<PickCard> = {}): PickCard => ({
  citySlug: "delhi",
  placeSlug: "p",
  placeName: "Place",
  locality: "Paharganj",
  lat: 28.6,
  lng: 77.2,
  approx: false,
  creators: [
    { slug: "alice", name: "Alice", avatarUrl: "https://yt3.googleusercontent.com/avatar" },
    { slug: "bob", name: "Bob", avatarUrl: null },
    { slug: "cara", name: "Cara", avatarUrl: null },
  ],
  dishes: ["Chole Bhature", "Lassi", "Aloo Tikki", "Kulfi"],
  videos: 3,
  proof: { platform: "youtube", externalId: "v", tsSeconds: 754, creator: "Alice" },
  score: 0,
  pickedOn: "2026-01-01",
  status: "open",
  statusChangedAt: null,
  flagged: false,
  ...over,
});

const row = () => screen.getByRole("listitem");

describe("PickList compact row", () => {
  it("links the place name to its page and numbers the row", () => {
    render(<PickList cards={[card()]} emptyText="none" />);
    const link = screen.getByRole("link", { name: "Place" });
    expect(link.getAttribute("href")).toBe("/delhi/place/p");
    expect(within(row()).getByText("No.1")).toBeTruthy();
  });

  it("shows the creator count on the lid and one creator name with the rest counted", () => {
    render(<PickList cards={[card()]} emptyText="none" />);
    expect(within(row()).getByText("3")).toBeTruthy();
    expect(within(row()).getByText("creators")).toBeTruthy();
    expect(within(row()).getByText("Alice")).toBeTruthy();
    expect(within(row()).getByText(/\+ 2 others/)).toBeTruthy();
    expect(within(row()).queryByText("Bob")).toBeNull();
  });

  it("says creator, singular, for one creator", () => {
    render(<PickList cards={[card({ creators: [card().creators[0]!] })]} emptyText="none" />);
    expect(within(row()).getByText("creator")).toBeTruthy();
    expect(within(row()).queryByText(/others?/)).toBeNull();
  });

  it("shows the area and up to three dishes, counting the rest", () => {
    render(<PickList cards={[card()]} emptyText="none" />);
    expect(
      within(row()).getByText("Paharganj · Chole Bhature · Lassi · Aloo Tikki · +1 more"),
    ).toBeTruthy();
  });

  it("hides dishes on a dish page, where every row is the same dish", () => {
    render(<PickList cards={[card()]} emptyText="none" showDishes={false} />);
    expect(within(row()).getByText("Paharganj")).toBeTruthy();
    expect(within(row()).queryByText(/Chole Bhature/)).toBeNull();
  });

  it("labels an approximate pin", () => {
    render(<PickList cards={[card({ approx: true })]} emptyText="none" />);
    expect(within(row()).getByText(/Paharganj · approximate pin/)).toBeTruthy();
  });

  it("keeps one Directions link and moves Watch and Save to the place page", () => {
    render(<PickList cards={[card()]} emptyText="none" />);
    const dir = screen.getByRole("link", { name: "Directions to Place, opens Google Maps" });
    expect(dir.getAttribute("href")).toContain("google.com/maps");
    expect(screen.queryByRole("link", { name: /Watch/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Save/ })).toBeNull();
    expect(within(row()).getAllByRole("link")).toHaveLength(2);
  });

  it("keeps Save on rows when the list asks for it, as My list does", () => {
    render(<PickList cards={[card()]} emptyText="none" saveable />);
    expect(screen.getByRole("button", { name: /^Save\s*Place to my list$/ })).toBeTruthy();
  });

  it("still warns about a closed or reported place", () => {
    render(
      <PickList
        cards={[card({ status: "closed", statusChangedAt: "2026-03-01T00:00:00Z" })]}
        emptyText="none"
      />,
    );
    expect(within(row()).getByText(/^Closed/)).toBeTruthy();
  });

  it("shows distance when the list is sorted by it", () => {
    render(<PickList cards={[card({ distanceM: 1234 })]} emptyText="none" distanceLabel="away" />);
    expect(within(row()).getByText("1.2 km away")).toBeTruthy();
  });

  it("shows the empty text when there are no cards", () => {
    render(<PickList cards={[]} emptyText="Nothing yet" />);
    expect(screen.getByRole("status").textContent).toBe("Nothing yet");
  });
});
