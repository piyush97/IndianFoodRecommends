/**
 * Byte budgets for the database reads that run on every page build, cache miss and proxy refresh.
 * Neon bills network transfer (bytes leaving the database), and the free allowance is 5 GB a
 * month, so a read that quietly grows from 500 KB to 5 MB is a cost, not only a slow query.
 * `pnpm egress` measures these against a real database; each budget is about 1.5x what the read
 * cost on 2026-12-18 (3,415 visible picks, 2,731 places, 8 cities), so it trips as data grows
 * and someone decides whether to raise it or shrink the read.
 */
export const BUDGETS_BYTES = {
  "proxy fingerprint": 1_000,
  "proxy index": 280_000,
  "near-index cards": 1_100_000,
  "home (every city)": 340_000,
  "city (largest)": 490_000,
  "agree (largest)": 155_000,
  // Measured 2026-12-23 on a synthetic week: ~940 B per pick; 80 KB covers ~50 picks with headroom.
  "fresh (largest)": 80_000,
  sitemap: 760_000,
} as const;

export type Measurement = { name: string; bytes: number };
export type Reading = Measurement & { budget: number | null; over: boolean };

export function evaluate(measurements: Measurement[]): Reading[] {
  return measurements.map((m) => {
    const budget = (BUDGETS_BYTES as Record<string, number>)[m.name] ?? null;
    return { ...m, budget, over: budget !== null && m.bytes > budget };
  });
}

const kb = (bytes: number) => `${(bytes / 1024).toFixed(1)} KB`;

export function formatReport(readings: Reading[]): string {
  const width = Math.max(...readings.map((r) => r.name.length));
  const lines = readings.map(
    (r) =>
      `${r.name.padEnd(width)}  ${kb(r.bytes).padStart(10)}  ` +
      (r.budget === null ? "no budget" : `${r.over ? "OVER" : "ok  "} (budget ${kb(r.budget)})`),
  );
  return lines.join("\n");
}
