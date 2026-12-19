"use client";
import { usePathname } from "next/navigation";
import { cityBySlug } from "../lib/cities";
import { CityTabs } from "./CityTabs";
import { ROUTE } from "./LidCode";

/**
 * The header's city switch (wayfinder #157): one 44px button naming the city you are in, in its
 * route colour, that opens every city as a grid of lid tiles. Replaces a row of tabs that ran off
 * a 360px screen. The popover closes on Escape or a tap outside, with no script of ours.
 */
export function CityPicker({ active, here }: { active: string[]; here?: string }) {
  const city = here ? cityBySlug(here) : undefined;
  const route = city ? ROUTE[city.slug] : undefined;
  return (
    <div className="flex items-center gap-3">
      <button
        type="button"
        popoverTarget="city-picker"
        className={
          city
            ? "enamel type-lid inline-flex min-h-11 items-center gap-2 px-3 text-base"
            : "btn btn-line"
        }
        style={city ? { background: route?.bg, color: route?.fg } : undefined}
      >
        {city ? city.name : "Choose a city"}
        <svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12" fill="none">
          <path d="M2.5 4.5 6 8l3.5-3.5" stroke="currentColor" strokeWidth="1.8" />
        </svg>
        {city && <span className="sr-only">, change city</span>}
      </button>
      <div
        id="city-picker"
        popover="auto"
        className="m-auto w-[min(26rem,calc(100vw-2rem))] rounded-[var(--radius-step)] bg-paper p-4 text-ink border border-line-strong backdrop:bg-night/40 dark:backdrop:bg-night/70"
      >
        <p className="type-lid mb-3 text-xl">Choose a city</p>
        <CityTabs active={active} here={here} layout="grid" />
      </div>
    </div>
  );
}

/** Reads the URL, so it must sit inside a Suspense boundary. */
export function CurrentCityPicker({ active }: { active: string[] }) {
  return <CityPicker active={active} here={usePathname().split("/")[1]} />;
}
