"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { MapPoint } from "./map-points";
import { mapPoints } from "./map-points";
import type { PickCard } from "../lib/public/queries";
import type { Bounds, MapFilter } from "../lib/public/spatial";
import { NearMeList } from "./NearMeList";
import { PickList } from "./PickList";
import { PlaceMapLazy as PlaceMap } from "./PlaceMapLazy";

const tab =
  "focus-visible:outline-offset-[-3px] min-h-11 px-3 text-sm font-bold uppercase tracking-wide";

/**
 * Map first (wayfinder #158): a short map fitted to the city sits above the list, and "List"
 * hides it. The list is always in the page, so the map is never the only way to reach a place.
 */
export function ListMapToggle({
  list,
  nearMe,
  points,
  citySlug,
  cards,
  filter,
  heatmap = false,
  toolbar,
  defaultView = "map",
}: {
  /** A server-rendered list. Its props travel to the browser in addition to `cards`. */
  list?: React.ReactNode;
  /**
   * Show `cards` as the distance-sortable list instead of `list`. The page sends `cards` once and
   * the list and the pins are built from them here; passing `list` and `points` as well sends a
   * city's cards to the browser two more times.
   */
  nearMe?: { emptyText: string; headingLevel?: 2 | 3; showDishes?: boolean; moreHref?: string };
  /** Filters shown on the same row as the Map / List switch (diet). */
  toolbar?: React.ReactNode;
  defaultView?: "list" | "map";
  /** Pins when there are no `cards` (a walk); otherwise they are built from `cards`. */
  points?: MapPoint[];
  citySlug: string;
  cards?: PickCard[];
  filter?: MapFilter;
  heatmap?: boolean;
}) {
  const [view, setView] = useState<"list" | "map">(defaultView);
  const [bounds, setBounds] = useState<Bounds | null>(null);
  const onBounds = useCallback((b: Bounds) => setBounds(b), []);
  const [result, setResult] = useState<PickCard[] | null>(null);
  const allPoints = useMemo(() => points ?? mapPoints(cards ?? []), [points, cards]);
  const shownPoints = useMemo(() => (result ? mapPoints(result) : allPoints), [result, allPoints]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  async function search() {
    if (!bounds) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setPending(true);
    setError("");
    const params = new URLSearchParams({ city: citySlug, bbox: bounds.join(",") });
    for (const [k, v] of Object.entries(filter ?? {})) if (v) params.set(k, v);
    try {
      const res = await fetch(`/api/places?${params}`, { signal: controller.signal });
      const body = await res.json();
      if (!res.ok || !Array.isArray(body.cards))
        throw new Error("Could not search this area. Please retry.");
      setResult(body.cards);
    } catch (error) {
      if (!controller.signal.aborted)
        setError(error instanceof Error ? error.message : "Could not search this area.");
    } finally {
      if (!controller.signal.aborted) setPending(false);
    }
  }
  const listBody = result ? (
    <PickList
      cards={result}
      headingLevel={nearMe?.headingLevel ?? 2}
      emptyText="No picks in this map area."
      showDishes={nearMe?.showDishes}
    />
  ) : nearMe && cards ? (
    <NearMeList cards={cards} citySlug={citySlug} {...nearMe} />
  ) : (
    list
  );
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div
          role="group"
          aria-label="View"
          className="inline-flex rounded-[var(--radius-step)] shadow-[inset_0_0_0_1.5px_var(--color-ink)]"
        >
          {(["map", "list"] as const).map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={view === v}
              onClick={() => setView(v)}
              className={`${tab} ${view === v ? "bg-ink text-paper" : "text-ink hover:bg-cloth"}`}
            >
              {v === "list" ? "List" : "Map"}
            </button>
          ))}
        </div>
        {toolbar}
      </div>
      {view === "map" && shownPoints.length > 0 && (
        <>
          <PlaceMap
            points={shownPoints}
            citySlug={citySlug}
            filter={filter}
            onBounds={cards ? onBounds : undefined}
            heatmap={heatmap}
            height={300}
          />
          {cards && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              {result ? (
                <button
                  type="button"
                  className="btn btn-line"
                  onClick={() => {
                    request.current?.abort();
                    setPending(false);
                    setResult(null);
                    setError("");
                  }}
                >
                  Show the whole city again
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn-line"
                  disabled={!bounds || pending}
                  onClick={search}
                  aria-busy={pending}
                >
                  {pending ? "Searching area…" : "Search this area"}
                </button>
              )}
              <p role="status" className="text-sm text-muted empty:hidden">
                {error ||
                  (result
                    ? `${result.length} picks in view${result.length >= 300 ? "; zoom in for fewer" : ""}.`
                    : "")}
              </p>
            </div>
          )}
        </>
      )}
      {listBody}
    </div>
  );
}
