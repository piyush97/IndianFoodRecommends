import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { CityPicker, CurrentCityPicker } from "../../components/CityPicker";
import { ListLink } from "../../components/ListLink";
import { ThemeToggle } from "../../components/ThemeToggle";
import { cachedCities } from "./data";

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  const optOut = process.env.NEXT_PUBLIC_OPTOUT_EMAIL;
  return (
    <>
      {/* Wayfinder #157: one row for the name, search and My list; one for the city. */}
      <header className="flex flex-col gap-1 pt-2 pb-2">
        <div className="flex flex-wrap items-center justify-between gap-x-2">
          <Link
            href="/"
            className="type-lid min-h-11 content-center text-lg leading-none tracking-tight no-underline"
          >
            Indian Food <span className="text-muted">Recommends</span>
          </Link>
          <div className="flex items-center gap-x-1">
            <Link
              href="/search"
              className="inline-grid size-11 shrink-0 place-items-center rounded-[var(--radius-step)] hover:bg-cloth"
            >
              <SearchIcon />
              <span className="sr-only">Search</span>
            </Link>
            <ThemeToggle />
            <ListLink />
          </div>
        </div>
        <Suspense fallback={<CityPicker active={[]} />}>
          <CityNav />
        </Suspense>
      </header>
      <main className="flex min-h-[100dvh] flex-1 flex-col gap-8 pt-4 pb-12">{children}</main>
      <footer className="flex flex-col gap-2 border-t border-ink py-6 text-sm text-muted">
        <p className="text-ink">
          Every pick links to the food vlogger&apos;s own video. Places rank by how many different
          creators recommend them.
        </p>
        <p className="flex flex-wrap gap-x-4">
          <Link href="/about" className="inline-flex min-h-11 items-center underline">
            About and creator opt-out
          </Link>
          <Link href="/submit" className="inline-flex min-h-11 items-center underline">
            Suggest a pick
          </Link>
        </p>
        <p>
          {optOut ? (
            <>
              Creators can ask us to remove their picks:{" "}
              <a href={`mailto:${optOut}`} className="underline">
                {optOut}
              </a>
            </>
          ) : (
            "Creators: see the about page to have your picks removed."
          )}
        </p>
      </footer>
    </>
  );
}

/** Cities with picks are links; the rest of the registry shows as "soon". */
async function CityNav() {
  await connection();
  return <CurrentCityPicker active={(await cachedCities()).map((c) => c.slug)} />;
}

function SearchIcon() {
  return (
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none">
      <circle cx="8.5" cy="8.5" r="5.75" stroke="currentColor" strokeWidth="2" />
      <path d="m13 13 4.5 4.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
