import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { ChipRow } from "../../components/ChipRow";
import { CityTabs } from "../../components/CityTabs";
import { HomeCity } from "../../components/HomeCity";
import { HomeNearMe } from "../../components/HomeNearMe";
import { SearchBar } from "../../components/SearchBar";
import { Skeleton } from "../../components/Skeleton";
import { cachedCities, cachedHome } from "./data";
import { forBrowser } from "../../lib/public/for-browser";

/**
 * Food first (wayfinder #159): search, then a city's cravings and top five places, then every
 * city as a tile. Replaces eight full city lists (15,000px on a phone) with about three screens.
 */
export default function Home() {
  return (
    <>
      <section className="flex flex-col gap-3">
        <h1 className="type-lid text-[2.5rem] sm:text-[3.6rem]">Where food vloggers say to eat</h1>
        <p className="max-w-prose text-muted">
          Ranked by how many creators picked each place, with the video moment.
        </p>
        <SearchBar />
      </section>
      <Suspense fallback={<Skeleton />}>
        <HomeLists />
      </Suspense>
    </>
  );
}

async function HomeLists() {
  // Request time only: builds never need the database; the data stays cached for hours.
  await connection();
  const cities = await cachedCities();
  if (cities.length === 0) return <p className="text-muted">No picks yet.</p>;
  const homes = (await Promise.all(cities.map((c) => cachedHome(c.slug)))).filter(
    (h) => h !== null,
  );
  // Most picked city first, so a first visit opens on the city with the most to show.
  const byPicks = [...homes].sort((a, b) => b.places - a.places);
  const creators = mergeCreators(homes);

  return (
    <>
      <HomeCity
        cities={byPicks.map((h) => ({
          city: h.city,
          dishes: h.dishes.slice(0, 12),
          top: forBrowser(h.top.slice(0, 5)),
          places: h.places,
        }))}
      />
      <HomeNearMe />
      <section className="flex flex-col gap-3">
        <h2 className="type-lid border-b-2 border-ink pb-2 text-[2rem]">Cities</h2>
        <CityTabs active={cities.map((c) => c.slug)} layout="grid" />
      </section>
      <section className="flex flex-col gap-3">
        <h2 className="type-lid border-b-2 border-ink pb-2 text-[2rem]">Creators</h2>
        <ChipRow
          label="Most active creators"
          items={creators.slice(0, 12).map((c) => ({
            href: `/creator/${c.slug}`,
            name: c.name,
            count: c.picks,
          }))}
        />
        <Link
          href="/creators"
          className="inline-flex min-h-11 items-center self-start font-semibold underline decoration-line underline-offset-4 hover:decoration-ink"
        >
          All {creators.length} creators
        </Link>
      </section>
    </>
  );
}

function mergeCreators(homes: { creators: { slug: string; name: string; picks: number }[] }[]) {
  const all = new Map<string, { slug: string; name: string; picks: number }>();
  for (const h of homes) {
    for (const c of h.creators) {
      const prev = all.get(c.slug);
      all.set(c.slug, { ...c, picks: (prev?.picks ?? 0) + c.picks });
    }
  }
  return [...all.values()].sort((a, b) => b.picks - a.picks || a.name.localeCompare(b.name));
}
