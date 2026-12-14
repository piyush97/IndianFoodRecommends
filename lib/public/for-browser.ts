import type { PickCard } from "./queries";

/** Faces a list row shows (components/PickList.tsx). */
export const FACES = 4;

/**
 * A card as the browser needs it for list rows, the map and the distance sort. A city page hands
 * every place to the client, so per-card bytes multiply: the full creator list and the proof
 * video were most of /delhi's HTML, and no list row shows either.
 */
export function forBrowser(cards: PickCard[]): PickCard[] {
  return cards.map((card) => {
    const trimmed: PickCard = {
      ...card,
      creators: card.creators.slice(0, FACES),
      creatorCount: creatorCount(card),
    };
    delete trimmed.proof;
    return trimmed;
  });
}

/** Distinct creators behind a card, whether or not forBrowser trimmed its list. */
export function creatorCount(card: Pick<PickCard, "creators" | "creatorCount">): number {
  return card.creatorCount ?? card.creators.length;
}
