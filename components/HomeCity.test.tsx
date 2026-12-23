// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { HomeCity, type HomeCityData } from "./HomeCity";

afterEach(cleanup);

const city = (slug: string, name: string, places: number): HomeCityData => ({
  city: { slug, name },
  dishes: [],
  top: [],
  places,
});

describe("HomeCity", () => {
  it("links to the selected city's fresh picks and to all its places", () => {
    render(<HomeCity cities={[city("delhi", "Delhi", 42), city("mumbai", "Mumbai", 3)]} />);
    const fresh = screen.getByRole("link", { name: "New picks in the last 7 days" });
    expect(fresh.getAttribute("href")).toBe("/delhi/fresh");
    expect(screen.getByRole("link", { name: "All 42 places in Delhi" }).getAttribute("href")).toBe(
      "/delhi",
    );
  });

  it("retargets the fresh link when another city is selected", () => {
    render(<HomeCity cities={[city("delhi", "Delhi", 42), city("mumbai", "Mumbai", 3)]} />);
    fireEvent.click(screen.getByRole("button", { name: "Mumbai" }));
    expect(
      screen.getByRole("link", { name: "New picks in the last 7 days" }).getAttribute("href"),
    ).toBe("/mumbai/fresh");
  });
});
