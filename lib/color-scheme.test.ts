// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  SCHEME_KEY,
  applyStored,
  nextStored,
  parseScheme,
  renderedScheme,
  toggleScheme,
} from "./color-scheme";

function stubSystem(dark: boolean) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      matches: dark && query === "(prefers-color-scheme: dark)",
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
}

const meta = () => document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]')!;

beforeEach(() => {
  document.head.innerHTML = '<meta name="color-scheme" content="light dark">';
});

afterEach(() => {
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe("parseScheme", () => {
  it("accepts only light and dark", () => {
    expect(parseScheme("light")).toBe("light");
    expect(parseScheme("dark")).toBe("dark");
    expect(parseScheme("light dark")).toBeNull();
    expect(parseScheme("")).toBeNull();
    expect(parseScheme(null)).toBeNull();
  });
});

describe("nextStored", () => {
  it("stores the opposite of the system when following it", () => {
    expect(nextStored(null, "light")).toBe("dark");
    expect(nextStored(null, "dark")).toBe("light");
  });

  it("clears the override when the target matches the system", () => {
    expect(nextStored("dark", "light")).toBeNull();
    expect(nextStored("light", "dark")).toBeNull();
  });

  it("flips a stored value the system has since caught up with", () => {
    // Stored dark, then the OS turned dark too: the page shows dark, so the target is light.
    expect(nextStored("dark", "dark")).toBe("light");
  });
});

describe("toggleScheme", () => {
  it("pins dark on a light system, then returns to the system default", () => {
    stubSystem(false);
    toggleScheme();
    expect(localStorage.getItem(SCHEME_KEY)).toBe("dark");
    expect(meta().content).toBe("dark");
    expect(renderedScheme()).toBe("dark");

    toggleScheme();
    expect(localStorage.getItem(SCHEME_KEY)).toBeNull();
    expect(meta().content).toBe("light dark");
    expect(renderedScheme()).toBe("light");
  });

  it("pins light on a dark system", () => {
    stubSystem(true);
    expect(renderedScheme()).toBe("dark");
    toggleScheme();
    expect(localStorage.getItem(SCHEME_KEY)).toBe("light");
    expect(meta().content).toBe("light");
  });

  it("still switches the page when storage throws", () => {
    stubSystem(false);
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    toggleScheme();
    expect(meta().content).toBe("dark");
    vi.restoreAllMocks();
  });
});

describe("applyStored", () => {
  it("writes the meta and announces the change", () => {
    const heard = vi.fn();
    window.addEventListener("ifr:color-scheme", heard);
    applyStored("dark");
    expect(meta().content).toBe("dark");
    applyStored(null);
    expect(meta().content).toBe("light dark");
    expect(heard).toHaveBeenCalledTimes(2);
    window.removeEventListener("ifr:color-scheme", heard);
  });
});
