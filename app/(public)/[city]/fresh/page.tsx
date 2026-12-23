import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CreatorAvatar } from "../../../../components/CreatorAvatar";
import { PageHead } from "../../../../components/PageHead";
import { Skeleton } from "../../../../components/Skeleton";
import { cityBySlug } from "../../../../lib/cities";
import { formatTs, sourceUrl } from "../../../../lib/public/links";
import { freshTitle } from "../../../../lib/public/queries";
import { cachedFresh } from "../../data";

type Props = PageProps<"/[city]/fresh">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { city } = await params;
  if (!cityBySlug(city)) return { title: "Not found", robots: { index: false } };
  const data = await cachedFresh(city);
  if (!data) return { title: "Not found", robots: { index: false } };
  return {
    title: freshTitle(data.picks.length, data.city.name, data.windowDays),
    description: `Picks from food creators in ${data.city.name} from the last ${data.windowDays} days, with what each creator ordered and the video moment.`,
    alternates: { canonical: `/${data.city.slug}/fresh` },
    ...(data.picks.length === 0 && { robots: { index: false, follow: true } }),
  };
}

async function Fresh({ params }: Props) {
  const { city } = await params;
  if (!cityBySlug(city)) notFound();
  const data = await cachedFresh(city);
  if (!data) notFound();
  const { picks } = data;
  return (
    <>
      <PageHead
        back={{ href: `/${data.city.slug}`, label: data.city.name }}
        title={freshTitle(picks.length, data.city.name, data.windowDays)}
        sub="Newest first. Each row is one creator's pick: the dish and the moment in their video. Places picked again still show here."
      />
      {picks.length ? (
        <ol className="border-t border-ink">
          {picks.map((p) => {
            const ts = formatTs(p.tsSeconds);
            return (
              <li
                key={`${p.platform}|${p.externalId}|${p.placeSlug}|${p.dishName}`}
                className="border-b border-line py-4"
              >
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <h2 className="type-lid text-[1.125rem]">
                    <Link
                      href={`/${data.city.slug}/place/${p.placeSlug}`}
                      className="inline-flex min-h-11 items-center decoration-2 underline-offset-4 hover:underline"
                    >
                      {p.placeName}
                    </Link>
                  </h2>
                  {(p.locality || p.approx) && (
                    <p className="text-sm text-muted">
                      {p.locality}
                      {p.approx && <span>{p.locality ? " · " : ""}approximate pin</span>}
                    </p>
                  )}
                  <p className="font-mono text-xs text-muted">{p.pickedOn}</p>
                </div>
                <p className="mt-1.5 text-sm">
                  <Link
                    href={`/creator/${p.creatorSlug}`}
                    className="inline-flex min-h-11 items-center gap-2 font-semibold underline"
                  >
                    <CreatorAvatar name={p.creatorName} avatarUrl={p.creatorAvatarUrl} size={24} />
                    {p.creatorName}
                  </Link>
                  {" picked "}
                  <a
                    href={sourceUrl(p.platform, p.externalId, p.tsSeconds)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-11 items-center font-semibold underline"
                    data-umami-event="watch"
                    data-umami-event-place={p.placeSlug}
                  >
                    {p.dishName}
                    {ts ? ` at ${ts}` : ""}
                    <span className="sr-only">
                      {" "}
                      in {p.creatorName}&apos;s video, opens{" "}
                      {p.platform === "youtube" ? "YouTube" : "Instagram"}
                    </span>
                  </a>
                </p>
              </li>
            );
          })}
        </ol>
      ) : (
        <p role="status" className="border-y border-line py-6 text-muted">
          No new picks in {data.city.name} in the last {data.windowDays} days. The city page still
          shows every approved pick.
        </p>
      )}
    </>
  );
}

export default function FreshPage(props: Props) {
  return (
    <Suspense fallback={<Skeleton />}>
      <Fresh {...props} />
    </Suspense>
  );
}
