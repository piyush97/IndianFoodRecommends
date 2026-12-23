"use client";
import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { FRESH_DAYS } from "../lib/fresh";
import type { PickCard } from "../lib/public/queries";
import { ChipRow } from "./ChipRow";
import { ROUTE } from "./LidCode";
import { PickList } from "./PickList";

export type HomeCityData = {
  city: { slug: string; name: string };
  dishes: { slug: string; name: string; picks: number }[];
  top: PickCard[];
  places: number;
};

const LAST_CITY = "ifr:last-city";

/**
 * The food-first part of the home page (wayfinder #159): pick a city, then see what people crave
 * there and the five most picked places. Every city's slice is in the page, so switching is
 * instant and works offline; the choice is remembered on this device only.
 */
function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}

export function HomeCity({ cities }: { cities: HomeCityData[] }) {
  // The server renders the most picked city; the browser then switches to the last one chosen.
  const saved = useSyncExternalStore(
    subscribe,
    () => localStorage.getItem(LAST_CITY),
    () => null,
  );
  const [picked, setPicked] = useState<string | null>(null);
  const slug = picked ?? saved;
  const home = cities.find((c) => c.city.slug === slug) ?? cities[0];
  if (!home) return null;
  return (
    <section className="flex flex-col gap-3" aria-labelledby="home-city">
      <h2 id="home-city" className="type-lid border-b border-ink pb-2 text-[1.5rem]">
        What are you craving?
      </h2>
      <div
        role="group"
        aria-label="City"
        className="-mx-4 flex gap-2 overflow-x-auto px-4 py-1 sm:mx-0 sm:flex-wrap sm:px-0"
      >
        {cities.map(({ city }) => {
          const on = city.slug === home.city.slug;
          const route = ROUTE[city.slug];
          return (
            <button
              key={city.slug}
              type="button"
              aria-pressed={on}
              onClick={() => {
                setPicked(city.slug);
                localStorage.setItem(LAST_CITY, city.slug);
              }}
              className={`type-lid inline-flex min-h-11 shrink-0 items-center px-3 text-base ${on ? "enamel" : "rounded-[var(--radius-step)] border border-line-strong text-ink hover:border-ink"}`}
              style={on ? { background: route?.bg, color: route?.fg } : undefined}
            >
              {city.name}
            </button>
          );
        })}
      </div>
      <ChipRow
        label={`Dishes in ${home.city.name}`}
        items={home.dishes.slice(0, 12).map((d) => ({
          href: `/${home.city.slug}/${d.slug}`,
          name: d.name,
          count: d.picks,
        }))}
      />
      <PickList
        cards={home.top.slice(0, 5)}
        headingLevel={3}
        emptyText={`No picks yet for ${home.city.name}.`}
      />
      <div className="flex flex-wrap gap-3">
        <Link href={`/${home.city.slug}`} className="btn btn-ink">
          All {home.places} places in {home.city.name}
        </Link>
        <Link href={`/${home.city.slug}/fresh`} className="btn btn-line">
          New picks in the last {FRESH_DAYS} days
        </Link>
      </div>
    </section>
  );
}
