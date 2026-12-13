import { describe, expect, it } from "vitest";
import { BUDGETS_BYTES, evaluate, formatReport } from "./egress";

describe("evaluate", () => {
  it("flags only the reads that exceed their budget", () => {
    const readings = evaluate([
      { name: "proxy fingerprint", bytes: BUDGETS_BYTES["proxy fingerprint"] },
      { name: "sitemap", bytes: BUDGETS_BYTES.sitemap + 1 },
      { name: "something new", bytes: 9_999_999 },
    ]);
    expect(readings.map((r) => r.over)).toEqual([false, true, false]);
    expect(readings[2].budget).toBeNull();
  });
});

describe("formatReport", () => {
  it("prints one aligned line per read and marks the ones over budget", () => {
    const text = formatReport(
      evaluate([
        { name: "sitemap", bytes: 100 * 1024 },
        { name: "proxy index", bytes: 2_000_000 },
      ]),
    );
    const [first, second] = text.split("\n");
    expect(first).toContain("100.0 KB");
    expect(first).toContain("ok");
    expect(second).toContain("OVER");
    expect(first.indexOf("KB")).toBe(second.indexOf("KB"));
  });
});
