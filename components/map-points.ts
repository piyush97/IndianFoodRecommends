import type { PickCard } from "../lib/public/queries";

export type MapPoint = {
  slug: string;
  name: string;
  lat: number;
  lng: number;
  approx: boolean;
  /** Position in the ranked list, so the pin and the row share a number. */
  rank?: number;
};

/** Places without coordinates get no pin. */
export function mapPoints(cards: PickCard[]): MapPoint[] {
  return cards.flatMap((c, i) =>
    c.lat === null || c.lng === null
      ? []
      : [
          {
            slug: c.placeSlug,
            name: c.placeName,
            lat: c.lat,
            lng: c.lng,
            approx: c.approx,
            rank: i + 1,
          },
        ],
  );
}

/** Pins further than this from the middle of a city's pins are left out of the opening view. */
const CORE_RADIUS_KM = 30;

/**
 * The pins the map should open on. A few places carry a far-off or wrong pin (a highway dhaba, a
 * geocode that landed in another state); fitting the view to every pin then shows half of India.
 * This keeps the pins within CORE_RADIUS_KM of the median pin. Every pin is still drawn.
 */
export function corePoints(points: MapPoint[]): MapPoint[] {
  if (points.length < 3) return points;
  const median = (xs: number[]) => {
    const s = [...xs].sort((a, b) => a - b);
    return s[Math.floor(s.length / 2)]!;
  };
  const lat0 = median(points.map((p) => p.lat));
  const lng0 = median(points.map((p) => p.lng));
  const kmPerLng = 111.32 * Math.cos((lat0 * Math.PI) / 180);
  const core = points.filter(
    (p) => Math.hypot((p.lat - lat0) * 110.57, (p.lng - lng0) * kmPerLng) <= CORE_RADIUS_KM,
  );
  return core.length > 0 ? core : points;
}
