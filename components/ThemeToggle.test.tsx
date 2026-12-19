// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SCHEME_KEY } from "../lib/color-scheme";
import { ThemeToggle } from "./ThemeToggle";

const meta = () => document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]')!;

beforeEach(() => {
  document.head.innerHTML = '<meta name="color-scheme" content="light dark">';
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
  );
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe("ThemeToggle", () => {
  it("renders both actions so CSS can show the one that fits the scheme", () => {
    render(<ThemeToggle />);
    const button = screen.getByRole("button");
    expect(button.textContent).toContain("Switch to dark theme");
    expect(button.textContent).toContain("Switch to light theme");
  });

  it("pins dark on a light system, then returns to following the system", () => {
    render(<ThemeToggle />);
    fireEvent.click(screen.getByRole("button"));
    expect(meta().content).toBe("dark");
    expect(localStorage.getItem(SCHEME_KEY)).toBe("dark");
    fireEvent.click(screen.getByRole("button"));
    expect(meta().content).toBe("light dark");
    expect(localStorage.getItem(SCHEME_KEY)).toBeNull();
  });

  it("follows a change made in another tab", () => {
    render(<ThemeToggle />);
    window.dispatchEvent(new StorageEvent("storage", { key: SCHEME_KEY, newValue: "dark" }));
    expect(meta().content).toBe("dark");
    window.dispatchEvent(new StorageEvent("storage", { key: SCHEME_KEY, newValue: null }));
    expect(meta().content).toBe("light dark");
  });
});
