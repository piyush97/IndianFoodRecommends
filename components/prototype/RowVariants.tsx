"use client";
// PROTOTYPE (wayfinder #156, "How should a compact place row look and behave?").
// Throwaway: three structurally different compact place rows, switchable with ?variant=A|B|C
// on any page that lists places (try /delhi/chole-bhature). No variant = today's row.
// Never shipped: PickList only mounts this outside production builds.
import Link from "next/link";
import { useEffect, useState } from "react";
import { cityBySlug } from "../../lib/cities";
import { directionsUrl } from "../../lib/public/links";
import type { PickCard } from "../../lib/public/queries";
import { CreatorAvatar } from "../CreatorAvatar";
import { ROUTE } from "../LidCode";
import { ArrowIcon } from "../PickList";

const VARIANTS = ["now", "A", "B", "C", "D", "E"] as const;
type Variant = (typeof VARIANTS)[number];
const NAMES: Record<Variant, string> = {
  now: "Today's row",
  A: "Ledger line",
  B: "Lid leads",
  C: "Faces and dishes",
  D: "Lid and faces",
  E: "Lid and faces, quieter",
};

function useVariant(): [Variant, (v: Variant) => void] {
  const [v, setV] = useState<Variant>("now");
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("variant");
    if (q && (VARIANTS as readonly string[]).includes(q)) setV(q as Variant);
  }, []);
  const set = (next: Variant) => {
    const url = new URL(window.location.href);
    if (next === "now") url.searchParams.delete("variant");
    else url.searchParams.set("variant", next);
    window.history.replaceState(null, "", url);
    setV(next);
  };
  return [v, set];
}

export function RowPrototype({
  cards,
  numbered,
  headingLevel,
  children,
}: {
  cards: PickCard[];
  numbered: boolean;
  headingLevel: 2 | 3;
  children: React.ReactNode;
}) {
  const [variant, setVariant] = useVariant();
  const Row =
    variant === "A" ? LedgerRow
    : variant === "B" ? LidRow
    : variant === "C" ? FacesRow
    : variant === "D" ? LidFacesRow
    : variant === "E" ? QuietLidFacesRow
    : null;
  // On a dish page every row repeats the same dish, so D and E drop the dish line there.
  const oneDish =
    cards.length > 1 && cards.every((c) => c.dishes.length === 1 && c.dishes[0] === cards[0].dishes[0]);
  return (
    <>
      {Row ? (
        <ol className="border-t-2 border-ink">
          {cards.map((card, i) => (
            <Row
              key={`${card.citySlug}-${card.placeSlug}`}
              card={card}
              rank={numbered ? i + 1 : null}
              headingLevel={headingLevel}
              showDishes={!oneDish}
            />
          ))}
        </ol>
      ) : (
        children
      )}
      <Switcher current={variant} onChange={setVariant} />
    </>
  );
}

type RowProps = { card: PickCard; rank: number | null; headingLevel: 2 | 3; showDishes?: boolean };

const placeHref = (c: PickCard) => `/${c.citySlug}/place/${c.placeSlug}`;
const dirHref = (c: PickCard) =>
  directionsUrl({
    name: c.placeName,
    locality: c.locality,
    city: cityBySlug(c.citySlug)?.name ?? c.citySlug,
    lat: c.lat,
    lng: c.lng,
    approx: c.approx,
  });
const creatorsWord = (n: number) => `${n} ${n === 1 ? "creator" : "creators"}`;
function dishLine(c: PickCard) {
  const shown = c.dishes.slice(0, 3).join(" · ");
  const more = c.dishes.length - 3;
  return more > 0 ? `${shown} · +${more} more` : shown;
}

/** Whole row is one link (stretched heading link); the Directions icon sits above it. */
const ROW = "relative border-b border-line has-[a.row-link:hover]:bg-cloth/60 has-[a.row-link:focus-visible]:outline-3 has-[a.row-link:focus-visible]:outline-ink has-[a.row-link:focus-visible]:-outline-offset-3";
const ROW_LINK = "row-link after:absolute after:inset-0 after:content-[''] focus-visible:outline-none";

function DirectionsIcon({ card }: { card: PickCard }) {
  return (
    <a
      href={dirHref(card)}
      target="_blank"
      rel="noopener noreferrer"
      data-umami-event="directions"
      data-umami-event-place={card.placeSlug}
      className="relative z-10 inline-grid size-11 shrink-0 place-items-center rounded-step shadow-[inset_0_0_0_1.5px_var(--color-ink)] hover:bg-cloth"
    >
      <ArrowIcon />
      <span className="sr-only">Directions to {card.placeName}, opens Google Maps</span>
    </a>
  );
}

/** A: one dense band. Name and rank, then area and dishes, mini lid and Directions on the right. */
function LedgerRow({ card, rank, headingLevel }: RowProps) {
  const H = headingLevel === 2 ? "h2" : "h3";
  const route = ROUTE[card.citySlug] ?? ROUTE.delhi;
  const n = card.creators.length;
  return (
    <li className={`${ROW} flex items-center gap-3 py-3`}>
      <div className="min-w-0 flex-1">
        <H className="type-lid truncate text-[1.3rem]">
          {rank && <span className="mr-1.5 align-[0.15em] text-xs text-muted tabular-nums">No.{rank}</span>}
          <Link href={placeHref(card)} className={ROW_LINK}>
            {card.placeName}
          </Link>
        </H>
        <p className="mt-0.5 truncate text-sm text-muted">
          {[card.locality, card.approx ? "approximate pin" : null, dishLine(card)].filter(Boolean).join(" · ")}
        </p>
      </div>
      <span
        aria-hidden="true"
        className="enamel type-lid grid min-w-11 place-items-center px-1.5 py-1 text-center"
        style={{ background: route.bg, color: route.fg }}
      >
        <span className="text-xl">{n}</span>
        <span className="text-[0.625rem] font-semibold tracking-normal normal-case">{route.code}</span>
      </span>
      <span className="sr-only">Picked by {creatorsWord(n)}.</span>
      <DirectionsIcon card={card} />
    </li>
  );
}

/** B: the lid tile leads at the left as the rank-and-count anchor; text follows. */
function LidRow({ card, rank, headingLevel }: RowProps) {
  const H = headingLevel === 2 ? "h2" : "h3";
  const route = ROUTE[card.citySlug] ?? ROUTE.delhi;
  const n = card.creators.length;
  return (
    <li className={`${ROW} flex items-start gap-3 py-3.5`}>
      <span
        aria-hidden="true"
        className="enamel type-lid grid w-16 shrink-0 place-items-center py-1.5 text-center"
        style={{ background: route.bg, color: route.fg }}
      >
        {rank && <span className="text-xs">No.{rank}</span>}
        <span className="text-3xl">{n}</span>
        <span className="text-[0.6875rem] font-semibold tracking-normal normal-case">
          {n === 1 ? "creator" : "creators"}
        </span>
      </span>
      <div className="min-w-0 flex-1 pt-0.5">
        <H className="type-lid text-[1.45rem]">
          {rank && <span className="sr-only">No.{rank} </span>}
          <Link href={placeHref(card)} className={ROW_LINK}>
            {card.placeName}
          </Link>
        </H>
        <p className="mt-1 text-sm text-muted">
          {card.locality}
          {card.approx && `${card.locality ? " · " : ""}approximate pin`}
        </p>
        {card.dishes.length > 0 && <p className="mt-0.5 text-sm">{dishLine(card)}</p>}
        <span className="sr-only">Picked by {creatorsWord(n)}.</span>
      </div>
      <DirectionsIcon card={card} />
    </li>
  );
}

/** C: proof first. Name, then the creators' faces with the count, then dishes; lid tile dropped. */
function FacesRow({ card, rank, headingLevel }: RowProps) {
  const H = headingLevel === 2 ? "h2" : "h3";
  const n = card.creators.length;
  const faces = card.creators.slice(0, 4);
  return (
    <li className={`${ROW} py-3.5`}>
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <H className="type-lid text-[1.45rem]">
            {rank && <span className="mr-1.5 align-[0.15em] text-xs text-muted tabular-nums">No.{rank}</span>}
            <Link href={placeHref(card)} className={ROW_LINK}>
              {card.placeName}
            </Link>
          </H>
          <p className="mt-1 text-sm text-muted">
            {card.locality}
            {card.approx && `${card.locality ? " · " : ""}approximate pin`}
          </p>
        </div>
        <DirectionsIcon card={card} />
      </div>
      <div className="mt-2 flex items-center gap-2">
        <span className="flex -space-x-1.5" aria-hidden="true">
          {faces.map((c) => (
            <span key={c.slug} className="rounded-full ring-2 ring-paper">
              <CreatorAvatar name={c.name} avatarUrl={c.avatarUrl} size={22} />
            </span>
          ))}
        </span>
        <span className="text-sm font-semibold tabular-nums">{creatorsWord(n)}</span>
        {card.dishes.length > 0 && <span className="min-w-0 truncate text-sm text-muted">· {dishLine(card)}</span>}
      </div>
    </li>
  );
}

/** Up to four faces and the first two names, "+N" for the rest. Names are text, so it reads aloud. */
function Faces({ card }: { card: PickCard }) {
  // One name plus "+N": two names were cut off mid-word at 360-390px.
  const shown = card.creators.slice(0, 1).map((c) => c.name);
  const rest = card.creators.length - shown.length;
  return (
    <p className="mt-1.5 flex min-w-0 items-center gap-2 text-sm">
      <span className="flex shrink-0 -space-x-1.5" aria-hidden="true">
        {card.creators.slice(0, 4).map((c) => (
          <span key={c.slug} className="rounded-full ring-2 ring-paper">
            <CreatorAvatar name={c.name} avatarUrl={c.avatarUrl} size={22} />
          </span>
        ))}
      </span>
      <span className="min-w-0 truncate font-semibold">
        {shown.join(", ")}
        {rest > 0 && (
          <span className="font-normal text-muted">
            {" "}+ {rest} {rest === 1 ? "other" : "others"}
          </span>
        )}
      </span>
    </p>
  );
}

function areaLine(card: PickCard) {
  return [card.locality, card.approx ? "approximate pin" : null].filter(Boolean).join(" · ");
}

/** D: B's lid on the left (rank, count, "creators") plus C's faces; area, then dishes off dish pages. */
function LidFacesRow({ card, rank, headingLevel, showDishes = true }: RowProps) {
  const H = headingLevel === 2 ? "h2" : "h3";
  const route = ROUTE[card.citySlug] ?? ROUTE.delhi;
  const n = card.creators.length;
  const area = areaLine(card);
  return (
    <li className={`${ROW} flex items-start gap-3 py-3.5`}>
      <span
        aria-hidden="true"
        className="enamel type-lid grid w-16 shrink-0 place-items-center py-1.5 text-center"
        style={{ background: route.bg, color: route.fg }}
      >
        {rank && <span className="text-xs">No.{rank}</span>}
        <span className="text-3xl">{n}</span>
        <span className="text-[0.6875rem] font-semibold tracking-normal normal-case">
          {n === 1 ? "creator" : "creators"}
        </span>
      </span>
      <div className="min-w-0 flex-1">
        <H className="type-lid text-[1.4rem]">
          {rank && <span className="sr-only">No.{rank} </span>}
          <Link href={placeHref(card)} className={ROW_LINK}>
            {card.placeName}
          </Link>
        </H>
        <span className="sr-only">Picked by {creatorsWord(n)}.</span>
        <Faces card={card} />
        {area && <p className="mt-1 truncate text-sm text-muted">{area}</p>}
        {showDishes && card.dishes.length > 0 && (
          <p className="mt-0.5 truncate text-sm text-muted">{dishLine(card)}</p>
        )}
      </div>
      <DirectionsIcon card={card} />
    </li>
  );
}

/** E: D with less ink. Rank back in the heading, a slimmer lid, a borderless Directions icon. */
function QuietLidFacesRow({ card, rank, headingLevel, showDishes = true }: RowProps) {
  const H = headingLevel === 2 ? "h2" : "h3";
  const route = ROUTE[card.citySlug] ?? ROUTE.delhi;
  const n = card.creators.length;
  const area = areaLine(card);
  return (
    <li className={`${ROW} flex items-center gap-3 py-4`}>
      <span
        aria-hidden="true"
        className="enamel type-lid grid w-13 shrink-0 place-items-center self-start py-1.5 text-center"
        style={{ background: route.bg, color: route.fg }}
      >
        <span className="text-2xl">{n}</span>
        <span className="text-[0.625rem] font-semibold tracking-normal normal-case">
          {n === 1 ? "creator" : "creators"}
        </span>
      </span>
      <div className="min-w-0 flex-1">
        <H className="type-lid text-[1.35rem]">
          {rank && (
            <span className="mr-1.5 align-[0.15em] text-xs text-muted tabular-nums">No.{rank}</span>
          )}
          <Link href={placeHref(card)} className={ROW_LINK}>
            {card.placeName}
          </Link>
        </H>
        <span className="sr-only">Picked by {creatorsWord(n)}.</span>
        <Faces card={card} />
        {(area || (showDishes && card.dishes.length > 0)) && (
          <p className="mt-1 truncate text-sm text-muted">
            {[area, showDishes ? dishLine(card) : null].filter(Boolean).join(" · ")}
          </p>
        )}
      </div>
      <a
        href={dirHref(card)}
        target="_blank"
        rel="noopener noreferrer"
        data-umami-event="directions"
        data-umami-event-place={card.placeSlug}
        className="relative z-10 inline-grid size-11 shrink-0 place-items-center rounded-step text-ink hover:bg-cloth"
      >
        <ArrowIcon />
        <span className="sr-only">Directions to {card.placeName}, opens Google Maps</span>
      </a>
    </li>
  );
}

function Switcher({ current, onChange }: { current: Variant; onChange: (v: Variant) => void }) {
  const i = VARIANTS.indexOf(current);
  const step = (d: number) => onChange(VARIANTS[(i + d + VARIANTS.length) % VARIANTS.length]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest("input, textarea, select, [contenteditable]")) return;
      if (e.key === "ArrowLeft") step(-1);
      if (e.key === "ArrowRight") step(1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  return (
    <div className="fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-1 rounded-full bg-[#0b57d0] p-1 text-sm font-semibold text-white shadow-lg">
      <button type="button" onClick={() => step(-1)} className="size-10 rounded-full hover:bg-white/20" aria-label="Previous variant">
        ←
      </button>
      <span className="min-w-40 text-center">
        PROTOTYPE {current === "now" ? "" : `${current}: `}
        {NAMES[current]}
      </span>
      <button type="button" onClick={() => step(1)} className="size-10 rounded-full hover:bg-white/20" aria-label="Next variant">
        →
      </button>
    </div>
  );
}
