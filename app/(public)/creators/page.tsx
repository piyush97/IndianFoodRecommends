import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { CreatorAvatar } from "../../../components/CreatorAvatar";
import { Skeleton } from "../../../components/Skeleton";
import { cachedCreators } from "../data";

export const metadata: Metadata = {
  title: "Creators",
};

export default function CreatorsPage() {
  return (
    <Suspense fallback={<Skeleton />}>
      <Creators />
    </Suspense>
  );
}

async function Creators() {
  // Request time only: builds never need the database; the list stays cached for hours.
  await connection();
  const creators = await cachedCreators();

  return (
    <>
      <h1 className="type-lid text-[2.6rem] sm:text-[3.2rem]">Creators</h1>
      {creators.length === 0 ? (
        <p className="text-muted">No creators yet.</p>
      ) : (
        <ul className="border-t-2 border-ink">
          {creators.map((creator) => (
            <li key={creator.slug} className="border-b border-line">
              <Link
                href={`/creator/${creator.slug}`}
                className="flex min-h-12 items-center gap-3 py-2 font-semibold no-underline hover:underline"
              >
                <CreatorAvatar name={creator.name} avatarUrl={creator.avatarUrl} size={48} />
                <span className="min-w-0 flex-1">{creator.name}</span>
                <span className="shrink-0 text-sm font-normal text-muted tabular-nums">
                  {creator.picks} {creator.picks === 1 ? "pick" : "picks"}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
