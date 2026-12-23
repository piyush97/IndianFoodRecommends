import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ChipRow } from "../../../components/ChipRow";
import { ListMapToggle } from "../../../components/ListMapToggle";
import { DietFilter } from "../../../components/DietFilter";
import { PageHead } from "../../../components/PageHead";
import { Skeleton } from "../../../components/Skeleton";
import { CITIES } from "../../../lib/cities";
import { FRESH_DAYS } from "../../../lib/fresh";
import { parseDiet } from "../../../lib/diet";
import { cachedCity, cachedAreas } from "../data";
import { forBrowser } from "../../../lib/public/for-browser";

export async function generateMetadata({ params }: PageProps<"/[city]">): Promise<Metadata> {
  const { city } = await params;
  const data = await cachedCity(city);
  if (!data) return { title: "Not found", robots: { index: false } };
  return {
    title: `Food vlogger picks in ${data.city.name}`,
    description: `${data.places.length} places in ${data.city.name} recommended by food vloggers, ranked by how many of them picked each one.`,
    alternates: { canonical: `/${data.city.slug}` },
  };
}

// Allowed to block: params are read before Suspense for the 404 check below.
export const instant = false;

export default async function CityPage({ params, searchParams }: PageProps<"/[city]">) {
  // Static registry check before Suspense: unknown slugs get a real 404 status, no DB at build.
  const { city } = await params;
  if (!CITIES.some((c) => c.slug === city)) notFound();
  return (
    <Suspense fallback={<Skeleton />}>
      <City params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function City({
  params,
  searchParams,
}: {
  params: PageProps<"/[city]">["params"];
  searchParams: PageProps<"/[city]">["searchParams"];
}) {
  const { city: slug } = await params;
  const diet = parseDiet((await searchParams).diet);
  const [data, areas] = await Promise.all([cachedCity(slug, diet), cachedAreas(slug)]);
  if (!data) notFound();

  return (
    <>
      <PageHead
        title={`Food vlogger picks in ${data.city.name}`}
        sub={`${data.places.length} ${data.places.length === 1 ? "place" : "places"}, ranked by how many creators picked each one`}
      />
      {/* Wayfinder #158: what to eat and where, as one line each, before the ranked places. */}
      {data.dishes.length > 0 && (
        <section className="flex flex-col gap-1">
          <h2 className="text-sm font-semibold">What are you craving?</h2>
          <ChipRow
            label={`Dishes in ${data.city.name}`}
            items={data.dishes.map((d) => ({
              href: `/${slug}/${d.slug}`,
              name: d.name,
              count: d.picks,
            }))}
          />
        </section>
      )}
      <section className="flex flex-col gap-3">
        <h2 className="type-lid border-b border-ink pb-2 text-[1.5rem]">Most picked places</h2>
        <ListMapToggle
          key={diet ?? "all"}
          citySlug={data.city.slug}
          cards={forBrowser(data.places)}
          filter={{ diet }}
          heatmap={!diet}
          toolbar={
            <DietFilter
              compact
              current={diet}
              href={(d) => (d ? `/${data.city.slug}?diet=${d}` : `/${data.city.slug}`)}
            />
          }
          nearMe={{
            emptyText: `No ${diet ? `${diet} ` : ""}picks yet for ${data.city.name}.`,
            moreHref: diet ? undefined : `/${slug}/page/2`,
          }}
        />
      </section>
      {areas.length > 0 && (
        <section className="flex flex-col gap-1">
          <h2 className="text-sm font-semibold">Neighbourhoods</h2>
          <ChipRow
            label={`Neighbourhoods in ${data.city.name}`}
            items={areas.map((a) => ({ href: `/${slug}/area/${a.slug}`, name: a.name }))}
          />
        </section>
      )}
      <nav aria-label={`More in ${data.city.name}`} className="flex flex-wrap gap-x-5">
        <Link
          className="inline-flex min-h-11 items-center font-semibold underline"
          href={`/${slug}/agree`}
        >
          Places several creators agree on
        </Link>
        <Link
          className="inline-flex min-h-11 items-center font-semibold underline"
          href={`/${slug}/fresh`}
        >
          New picks in the last {FRESH_DAYS} days
        </Link>
        <Link
          className="inline-flex min-h-11 items-center font-semibold underline"
          href={`/${slug}/walks`}
        >
          Food walks
        </Link>
      </nav>
    </>
  );
}
