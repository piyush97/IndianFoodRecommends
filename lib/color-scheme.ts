import { useSyncExternalStore } from "react";
import { SCHEME_KEY } from "./color-scheme-script";

export { SCHEME_KEY };

/**
 * Light/dark override. No stored value means "follow the system"; a stored `light` or `dark`
 * pins that scheme. The value lives in `<meta name="color-scheme">`, which globals.css maps to
 * the `color-scheme` property, so every `light-dark()` token follows it.
 */
export type Scheme = "light" | "dark";

const EVENT = "ifr:color-scheme";
const META = 'meta[name="color-scheme"]';
const SYSTEM_DARK = "(prefers-color-scheme: dark)";

export function parseScheme(raw: string | null | undefined): Scheme | null {
  return raw === "light" || raw === "dark" ? raw : null;
}

function systemScheme(): Scheme {
  return window.matchMedia?.(SYSTEM_DARK).matches ? "dark" : "light";
}

/**
 * The stored value after one toggle: the opposite of what is on screen, kept only when it
 * differs from the system. Matching the system clears the override instead of pinning it.
 */
export function nextStored(stored: Scheme | null, system: Scheme): Scheme | null {
  const target: Scheme = (stored ?? system) === "dark" ? "light" : "dark";
  return target === system ? null : target;
}

/** The scheme the page is drawn in right now. */
export function renderedScheme(): Scheme {
  return parseScheme(document.querySelector<HTMLMetaElement>(META)?.content) ?? systemScheme();
}

export function applyStored(stored: Scheme | null): void {
  const meta = document.querySelector<HTMLMetaElement>(META);
  if (meta) meta.content = stored ?? "light dark";
  window.dispatchEvent(new Event(EVENT));
}

export function toggleScheme(): void {
  const current = parseScheme(document.querySelector<HTMLMetaElement>(META)?.content);
  const next = nextStored(current, systemScheme());
  try {
    if (next) localStorage.setItem(SCHEME_KEY, next);
    else localStorage.removeItem(SCHEME_KEY);
  } catch {
    // Storage blocked: the page still switches, it just will not be remembered.
  }
  applyStored(next);
}

/** Follows a toggle made in another tab. Returns the unsubscribe function. */
export function syncAcrossTabs(): () => void {
  const onStorage = (event: StorageEvent) => {
    if (event.key === SCHEME_KEY || event.key === null) applyStored(parseScheme(event.newValue));
  };
  window.addEventListener("storage", onStorage);
  return () => window.removeEventListener("storage", onStorage);
}

function subscribe(onChange: () => void): () => void {
  const media = window.matchMedia?.(SYSTEM_DARK);
  window.addEventListener(EVENT, onChange);
  media?.addEventListener("change", onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    media?.removeEventListener("change", onChange);
  };
}

/** For code that cannot read CSS (WebGL map styles, canvas). CSS should use `light-dark()`. */
export function useIsDark(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => renderedScheme() === "dark",
    () => false,
  );
}
