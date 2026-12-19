"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import * as maplibregl from "maplibre-gl";

// v6 resolves its worker from import.meta.url, which breaks once bundled.
maplibregl.setWorkerUrl(new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).href);
import { useEffect, useRef, useState } from "react";
import { useIsDark } from "../lib/color-scheme";
import type { Bounds, MapFilter } from "../lib/public/spatial";
import { ROUTE } from "./LidCode";
import { corePoints, type MapPoint } from "./map-points";

// OpenFreeMap: OSM vector tiles, no API key, no usage limit. Same host for both schemes.
const STYLE = {
  light: "https://tiles.openfreemap.org/styles/liberty",
  dark: "https://tiles.openfreemap.org/styles/dark",
};

// WebGL styles and canvas accept resolved colours, not var() or light-dark() expressions, so
// read each one back from a probe element in the current scheme.
function resolveColor(value: string): string {
  const probe = document.createElement("span");
  probe.style.color = value;
  probe.hidden = true;
  document.body.append(probe);
  const color = getComputedStyle(probe).color;
  probe.remove();
  return color;
}

function routeColors(city: string) {
  const route = ROUTE[city] ?? ROUTE.delhi;
  return {
    bg: resolveColor(route.bg),
    fg: resolveColor(route.fg),
    paper: resolveColor("var(--color-paper)"),
    ink: resolveColor("var(--color-ink)"),
  };
}

export default function PlaceMap({
  points,
  citySlug,
  height = 420,
  onBounds,
  filter,
  heatmap = false,
}: {
  points: MapPoint[];
  citySlug: string;
  height?: number;
  onBounds?: (bounds: Bounds) => void;
  filter?: MapFilter;
  heatmap?: boolean;
}) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const [initial] = useState(points);
  const [error, setError] = useState("");
  const [density, setDensity] = useState(false);
  const [densityNote, setDensityNote] = useState("");
  const dark = useIsDark();
  const styleUrl = dark ? STYLE.dark : STYLE.light;
  const appliedStyle = useRef(styleUrl);
  // Bumped when the map style is swapped, which drops every added source, layer and image.
  const [styleRev, setStyleRev] = useState(0);

  useEffect(() => {
    if (!container.current || !initial.length) return;
    // Open on the city itself: a few far-off pins would otherwise zoom out to half of India.
    const fit = corePoints(initial);
    const map = new maplibregl.Map({
      container: container.current,
      style: appliedStyle.current,
      center: [fit[0]!.lng, fit[0]!.lat],
      zoom: 13,
      renderWorldCopies: false,
      attributionControl: { compact: true },
    });
    mapRef.current = map;
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }));
    const moved = () => {
      const b = map.getBounds();
      onBounds?.([
        Math.max(-180, b.getWest()),
        Math.max(-90, b.getSouth()),
        Math.min(180, b.getEast()),
        Math.min(90, b.getNorth()),
      ]);
    };
    map.on("moveend", moved);
    map.on("error", (event) => {
      console.error("place map", event.error);
      setError("Map tiles could not load. Use the list below or switch to List.");
    });
    map.once("load", () =>
      container.current
        ?.querySelector(".maplibregl-compact-show")
        ?.classList.remove("maplibregl-compact-show"),
    );
    if (fit.length > 1) {
      const bounds = new maplibregl.LngLatBounds();
      for (const p of fit) bounds.extend([p.lng, p.lat]);
      map.fitBounds(bounds, {
        padding: { top: 56, right: 72, bottom: 64, left: 48 },
        maxZoom: 15,
        duration: 0,
      });
    }
    moved();
    return () => {
      mapRef.current = null;
      map.remove();
    };
  }, [initial, citySlug, onBounds]);

  // Light/dark toggle: swap the base map, then let the effects below add their layers again.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || appliedStyle.current === styleUrl) return;
    appliedStyle.current = styleUrl;
    const reload = () => setStyleRev((n) => n + 1);
    map.once("style.load", reload);
    // diff: false rebuilds the style, so "style.load" fires (a diff would drop layers silently).
    map.setStyle(styleUrl, { diff: false });
    return () => {
      map.off("style.load", reload);
    };
  }, [styleUrl]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const route = routeColors(citySlug);
    if (points.length > 300) {
      const render = () => {
        const params = new URLSearchParams({ city: citySlug });
        for (const [key, value] of Object.entries(filter ?? {})) if (value) params.set(key, value);
        map.addSource("picks", {
          type: "vector",
          tiles: [`${location.origin}/api/tiles/{z}/{x}/{y}?${params}`],
          maxzoom: 18,
        });
        for (const approx of [false, true]) {
          const canvas = document.createElement("canvas");
          canvas.width = 88;
          canvas.height = 88;
          const ctx = canvas.getContext("2d")!;
          ctx.fillStyle = approx ? route.paper : route.bg;
          ctx.strokeStyle = route.bg;
          ctx.lineWidth = 4;
          if (approx) ctx.setLineDash([8, 5]);
          ctx.beginPath();
          ctx.roundRect(2, 2, 84, 84, 12);
          ctx.fill();
          ctx.stroke();
          if (map.hasImage(`pick-${approx}`)) map.removeImage(`pick-${approx}`);
          map.addImage(`pick-${approx}`, ctx.getImageData(0, 0, 88, 88), { pixelRatio: 2 });
        }
        map.addLayer({
          id: "pick-tiles",
          type: "symbol",
          source: "picks",
          "source-layer": "picks",
          layout: {
            "icon-image": ["concat", "pick-", ["to-string", ["get", "approx"]]],
            "text-field": [
              "to-string",
              [
                "coalesce",
                [
                  "get",
                  ["get", "slug"],
                  ["literal", Object.fromEntries(points.map((p) => [p.slug, p.rank ?? ""]))],
                ],
                "",
              ],
            ],
            // OpenFreeMap serves Noto Sans glyphs only; the default font stack 404s.
            "text-font": ["Noto Sans Bold"],
            "text-size": 16,
            "text-optional": true,
            "icon-allow-overlap": false,
            "text-allow-overlap": false,
          },
          paint: { "text-color": ["case", ["get", "approx"], route.ink, route.fg] },
        });
      };
      // "load" fires once per map; after a style swap (styleRev > 0) the new style is ready.
      if (map.isStyleLoaded() || styleRev > 0) render();
      else map.once("load", render);
      const popup = (event: maplibregl.MapMouseEvent) => {
        const feature = map.queryRenderedFeatures(event.point, { layers: ["pick-tiles"] })[0];
        if (!feature) return;
        const link = document.createElement("a");
        link.href = `/${citySlug}/place/${encodeURIComponent(String(feature.properties.slug))}`;
        link.textContent = String(feature.properties.name);
        link.className = "font-medium underline";
        const body = document.createElement("div");
        body.append(link);
        if (feature.properties.approx) {
          const note = document.createElement("p");
          note.textContent = "Dashed pin: approximate location (neighbourhood)";
          body.append(note);
        }
        new maplibregl.Popup().setLngLat(event.lngLat).setDOMContent(body).addTo(map);
      };
      map.on("click", "pick-tiles", popup);
      return () => {
        map.off("load", render);
        map.off("click", "pick-tiles", popup);
        if (mapRef.current !== map) return;
        if (map.getLayer("pick-tiles")) map.removeLayer("pick-tiles");
        if (map.getSource("picks")) map.removeSource("picks");
      };
    }
    const markers = points.map((p) => {
      const link = document.createElement("a");
      link.href = `/${citySlug}/place/${p.slug}`;
      link.textContent = p.rank ? `${p.rank}. ${p.name}` : p.name;
      link.className = "font-medium underline";
      const body = document.createElement("div");
      body.append(link);
      if (p.approx) {
        const note = document.createElement("p");
        note.textContent = "Dashed pin: approximate location (neighbourhood)";
        body.append(note);
      }
      const pin = document.createElement("button");
      pin.type = "button";
      pin.textContent = p.rank ? String(p.rank) : "";
      pin.className = "enamel type-lid grid size-11 place-items-center text-base tabular-nums";
      pin.style.background = p.approx ? "var(--color-paper)" : route.bg;
      pin.style.color = p.approx ? "var(--color-ink)" : route.fg;
      // Starts with the visible number, so voice control ("click 3") and the label agree.
      pin.setAttribute(
        "aria-label",
        `${p.rank ? `${p.rank}. ` : ""}${p.name}${p.approx ? ", approximate location" : ""}`,
      );
      if (p.approx) {
        pin.style.boxShadow = "none";
        pin.style.border = `2px dashed ${route.bg}`;
      }
      return new maplibregl.Marker({ element: pin })
        .setLngLat([p.lng, p.lat])
        .setPopup(new maplibregl.Popup({ offset: 24 }).setDOMContent(body))
        .addTo(map);
    });
    return () => {
      for (const marker of markers) marker.remove();
    };
  }, [points, citySlug, filter, styleRev]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !density) return;
    const controller = new AbortController();
    let disposed = false;
    let render: (() => void) | undefined;
    fetch(`/api/heatmap?${new URLSearchParams({ city: citySlug })}`, { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error("Food density is temporarily unavailable.");
        return res.json();
      })
      .then((data) => {
        if (disposed) return;
        if (!Array.isArray(data.features))
          throw new Error("Food density is temporarily unavailable.");
        setDensityNote(
          data.features.length
            ? "Darker cells contain more creator picks. Approximate pins may share an area centre."
            : "Food density is not available for this city yet.",
        );
        render = () => {
          if (disposed) return;
          map.addSource("density", { type: "geojson", data });
          map.addLayer(
            {
              id: "food-density",
              type: "fill",
              source: "density",
              paint: {
                "fill-color": routeColors(citySlug).bg,
                "fill-opacity": ["interpolate", ["linear"], ["get", "count"], 1, 0.15, 8, 0.6],
                "fill-outline-color": routeColors(citySlug).bg,
              },
            },
            map.getLayer("pick-tiles") ? "pick-tiles" : undefined,
          );
        };
        // "load" fires once per map; after a style swap (styleRev > 0) the style is ready.
        if (map.isStyleLoaded() || styleRev > 0) render();
        else map.once("load", render);
      })
      .catch((error) => {
        if (!controller.signal.aborted)
          setDensityNote(
            error instanceof Error ? error.message : "Food density is temporarily unavailable.",
          );
      });
    return () => {
      disposed = true;
      controller.abort();
      if (render) map.off("load", render);
      if (mapRef.current !== map) return;
      if (map.getLayer("food-density")) map.removeLayer("food-density");
      if (map.getSource("density")) map.removeSource("density");
    };
  }, [density, citySlug, styleRev]);

  if (!initial.length)
    return <p className="text-muted">None of these places has a map location yet.</p>;
  return (
    <>
      <div
        ref={container}
        role="region"
        aria-label="Map of places. Arrow keys pan; plus and minus zoom. The list has the same places."
        style={{ height }}
        className="w-full overflow-hidden rounded-[var(--radius-step)] border border-line"
      />
      {heatmap && (
        <div className="flex flex-col gap-2">
          <button
            type="button"
            className="btn btn-line self-start"
            aria-pressed={density}
            onClick={() => {
              setDensityNote("");
              setDensity(!density);
            }}
          >
            {density ? "Hide food density" : "Show food density"}
          </button>
          {density && (
            <p role="status" className="text-sm text-muted">
              {densityNote || "Loading food density…"}
            </p>
          )}
        </div>
      )}
      {error && (
        <p role="status" className="text-sm text-muted">
          {error}
        </p>
      )}
    </>
  );
}
