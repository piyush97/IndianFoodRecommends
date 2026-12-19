"use client";

import { useEffect } from "react";
import { syncAcrossTabs, toggleScheme } from "../lib/color-scheme";

/**
 * Two states: follow the system, or the opposite of it. Both labels are in the markup and CSS
 * shows the one for the scheme on screen, so the button is right before hydration and when the
 * system scheme changes.
 */
export function ThemeToggle() {
  useEffect(syncAcrossTabs, []);
  return (
    <button
      type="button"
      onClick={toggleScheme}
      className="inline-grid size-11 shrink-0 place-items-center rounded-[var(--radius-step)] hover:bg-cloth"
    >
      <span className="contents dark:hidden">
        <SunIcon />
        <span className="sr-only">Switch to dark theme</span>
      </span>
      <span className="hidden dark:contents">
        <MoonIcon />
        <span className="sr-only">Switch to light theme</span>
      </span>
    </button>
  );
}

function SunIcon() {
  return (
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none">
      <circle cx="10" cy="10" r="3.5" stroke="currentColor" strokeWidth="2" />
      <path
        d="M10 1.75v2M10 16.25v2M1.75 10h2M16.25 10h2M4.17 4.17l1.41 1.41M14.42 14.42l1.41 1.41M4.17 15.83l1.41-1.41M14.42 5.58l1.41-1.41"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

function MoonIcon() {
  return (
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none">
      <path
        d="M16.5 12.25A7 7 0 0 1 7.75 3.5a7 7 0 1 0 8.75 8.75Z"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
    </svg>
  );
}
