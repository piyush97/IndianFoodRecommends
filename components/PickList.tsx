import Link from "next/link";
import { cityBySlug } from "../lib/cities";
import { creatorCount } from "../lib/public/for-browser";
import { directionsUrl } from "../lib/public/links";
import type { PickCard } from "../lib/public/queries";
import { CreatorAvatar } from "./CreatorAvatar";
import { ROUTE } from "./LidCode";
import { SaveButton } from "./SaveButton";
import { trustNotes } from "./TrustNotes";

/**
 * The compact place row (variant E, wayfinder #156). One row is one link to the place page; the
 * only other control is Directions. The slim lid tile carries the Creator count in the city's
 * colour, the faces show who picked it, and Watch, Save and the full creator list live on the
 * place page. Alerts (closed, reported) still show here: they change whether you should go.
 */
export function PickList({
  cards,
  emptyText,
  numbered = true,
  headingLevel = 3,
  distanceLabel = "from area centre",
  showDishes = true,
  saveable = false,
  firstRank = 1,
}: {
  cards: PickCard[];
  emptyText: string;
  numbered?: boolean;
  /** 2 when the list sits directly under the page h1, 3 under a section h2. */
  headingLevel?: 2 | 3;
  /** Where `distanceM` is measured from. */
  distanceLabel?: string;
  /** False on a dish page, where every row would repeat the same dish. */
  showDishes?: boolean;
  /** My list keeps Save on each row so people can take places off it. */
  saveable?: boolean;
  /** Rank of the first row, for later pages of a ranked list (/delhi/page/2 starts at No.21). */
  firstRank?: number;
}) {
  if (cards.length === 0) {
    return (
      <p className="border-y border-line py-6 text-muted" role="status">
        {emptyText}
      </p>
    );
  }
  return (
    <ol className="border-t border-ink">
      {cards.map((card, i) => (
        <PlaceRow
          key={`${card.citySlug}-${card.placeSlug}`}
          card={card}
          rank={numbered ? firstRank + i : null}
          headingLevel={headingLevel}
          distanceLabel={distanceLabel}
          showDishes={showDishes}
          saveable={saveable}
        />
      ))}
    </ol>
  );
}

function PlaceRow({
  card,
  rank,
  headingLevel,
  distanceLabel,
  showDishes,
  saveable,
}: {
  card: PickCard;
  rank: number | null;
  headingLevel: 2 | 3;
  distanceLabel: string;
  showDishes: boolean;
  saveable: boolean;
}) {
  const Heading = headingLevel === 2 ? "h2" : "h3";
  const route = ROUTE[card.citySlug] ?? ROUTE.delhi;
  const n = creatorCount(card);
  const area = [card.locality, card.approx ? "approximate pin" : null].filter(Boolean).join(" · ");
  const detail = [area, showDishes ? dishLine(card.dishes) : ""].filter(Boolean).join(" · ");
  const alert = card.status !== "open" || card.flagged ? trustNotes(card)[0] : undefined;
  const directions = directionsUrl({
    name: card.placeName,
    locality: card.locality,
    city: cityBySlug(card.citySlug)?.name ?? card.citySlug,
    lat: card.lat,
    lng: card.lng,
    approx: card.approx,
  });
  return (
    <li className="relative flex items-center gap-3 border-b border-line py-4 has-[a.row-link:hover]:bg-cloth/60 has-[a.row-link:focus-visible]:outline-3 has-[a.row-link:focus-visible]:-outline-offset-3 has-[a.row-link:focus-visible]:outline-ink">
      <span
        aria-hidden="true"
        className="enamel type-lid grid w-13 shrink-0 place-items-center self-start py-1.5 text-center"
        style={{ background: route?.bg, color: route?.fg }}
      >
        <span className="text-2xl">{n}</span>
        <span className="font-mono text-[0.625rem] font-medium tracking-normal">
          {n === 1 ? "creator" : "creators"}
        </span>
      </span>
      <div className="min-w-0 flex-1">
        <Heading className="type-lid text-[1.125rem] [overflow-wrap:anywhere]">
          {rank !== null && (
            <span className="mr-1.5 align-[0.1em] font-mono text-xs font-medium tracking-normal text-muted">
              No.{rank}
            </span>
          )}
          {/* The ::after stretches this link over the whole row, so a tap anywhere opens the place. */}
          <Link
            href={`/${card.citySlug}/place/${card.placeSlug}`}
            className="row-link no-underline after:absolute after:inset-0 after:content-[''] focus-visible:outline-none"
          >
            {card.placeName}
          </Link>
        </Heading>
        <span className="sr-only">
          Picked by {n} {n === 1 ? "creator" : "creators"}.
        </span>
        <Faces creators={card.creators} count={n} />
        {detail && <p className="mt-1 truncate text-sm text-muted">{detail}</p>}
        {alert && <p className="mt-1 text-sm font-semibold text-ink">{alert}</p>}
        {card.distanceM !== undefined && (
          <p className="mt-1 text-sm text-muted">
            {(card.distanceM / 1000).toFixed(1)} km {distanceLabel}
          </p>
        )}
        {saveable && (
          <div className="relative z-10 mt-2">
            <SaveButton slug={card.placeSlug} placeName={card.placeName} />
          </div>
        )}
      </div>
      <a
        href={directions}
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

function dishLine(dishes: string[]): string {
  const shown = dishes.slice(0, 3).join(" · ");
  const more = dishes.length - 3;
  return more > 0 ? `${shown} · +${more} more` : shown;
}

/** Up to four faces and the first name; "+ N others" for the rest. Names are text, so they read aloud. */
function Faces({ creators, count }: { creators: PickCard["creators"]; count: number }) {
  const [first] = creators;
  if (!first) return null;
  const rest = count - 1;
  return (
    <p className="mt-1.5 flex min-w-0 items-center gap-2 text-sm">
      <span className="flex shrink-0 -space-x-1.5" aria-hidden="true">
        {creators.slice(0, 4).map((c) => (
          <span key={c.slug} className="rounded-full ring-2 ring-paper">
            <CreatorAvatar name={c.name} avatarUrl={c.avatarUrl} size={22} />
          </span>
        ))}
      </span>
      <span className="min-w-0 truncate">
        <span className="font-semibold">{first.name}</span>
        {rest > 0 && (
          <span className="text-muted">
            {" "}
            + {rest} {rest === 1 ? "other" : "others"}
          </span>
        )}
      </span>
    </p>
  );
}

export function PlayIcon() {
  return (
    <svg aria-hidden="true" width="14" height="14" viewBox="0 0 14 14" fill="currentColor">
      <path d="M3 1.8v10.4a.6.6 0 0 0 .9.5l8.4-5.2a.6.6 0 0 0 0-1L3.9 1.3a.6.6 0 0 0-.9.5Z" />
    </svg>
  );
}

export function ArrowIcon() {
  return (
    <svg
      aria-hidden="true"
      width="14"
      height="14"
      viewBox="0 0 14 14"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M2.5 11.5 11.5 2.5M5 2.5h6.5V9" />
    </svg>
  );
}
