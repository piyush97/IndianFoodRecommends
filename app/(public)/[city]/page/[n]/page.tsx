import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { MORE_ROWS } from "../../../../../components/list-size";
import { PageHead } from "../../../../../components/PageHead";
import { PickList } from "../../../../../components/PickList";
import { Skeleton } from "../../../../../components/Skeleton";
import { CITIES } from "../../../../../lib/cities";
import { firstRowOfPage } from "../../../../../lib/seo/known-paths";
import { cachedCity } from "../../../data";
import { forBrowser } from "../../../../../lib/public/for-browser";

/**
 * More of a city's ranked list, so every place is one real link from the city page (wayfinder
 * #160). Page 1 is the city page itself, which shows the top INITIAL_ROWS; each later page shows
 * MORE_ROWS, the same step "Show more" takes in place when JavaScript runs.
 */
function pageRange(n: number): { start: number; end: number } {
  const start = firstRowOfPage(n);
  return { start, end: start + MORE_ROWS };
}

function parsePage(raw: string): number | null {
  return /^(?:[2-9]|[1-9]\d+)$/.test(raw) ? Number(raw) : null;
}

export async function generateMetadata({
  params,
}: PageProps<"/[city]/page/[n]">): Promise<Metadata> {
  const { city, n } = await params;
  const page = parsePage(n);
  const data = page ? await cachedCity(city) : null;
  if (!data || !page) return { title: "Not found", robots: { index: false } };
  return {
    title: `Food vlogger picks in ${data.city.name}, page ${page}`,
    description: `More places in ${data.city.name} recommended by food vloggers, ranked by how many of them picked each one.`,
    alternates: { canonical: `/${data.city.slug}/page/${page}` },
  };
}

export const instant = false;

export default async function CityListPage({ params }: PageProps<"/[city]/page/[n]">) {
  const { city, n } = await params;
  if (!CITIES.some((c) => c.slug === city) || parsePage(n) === null) notFound();
  return (
    <Suspense fallback={<Skeleton />}>
      <CityList params={params} />
    </Suspense>
  );
}

async function CityList({ params }: { params: PageProps<"/[city]/page/[n]">["params"] }) {
  const { city: slug, n } = await params;
  const page = parsePage(n)!;
  const data = await cachedCity(slug);
  if (!data) notFound();
  const { start, end } = pageRange(page);
  const cards = data.places.slice(start, end);
  if (cards.length === 0) notFound();
  const last = end >= data.places.length;
  return (
    <>
      <PageHead
        back={{ href: `/${slug}`, label: data.city.name }}
        title={`Food vlogger picks in ${data.city.name}`}
        sub={`Places ${start + 1} to ${start + cards.length} of ${data.places.length}, ranked by how many creators picked each one`}
      />
      <PickList cards={forBrowser(cards)} firstRank={start + 1} headingLevel={2} emptyText="" />
      <nav aria-label="More pages" className="flex flex-wrap gap-x-5">
        <Link
          className="inline-flex min-h-11 items-center font-semibold underline"
          href={page === 2 ? `/${slug}` : `/${slug}/page/${page - 1}`}
          rel="prev"
        >
          Previous places
        </Link>
        {!last && (
          <Link
            className="inline-flex min-h-11 items-center font-semibold underline"
            href={`/${slug}/page/${page + 1}`}
            rel="next"
          >
            More places
          </Link>
        )}
      </nav>
    </>
  );
}
