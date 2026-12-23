/**
 * Reports how many bytes the hot public reads pull out of the database, and exits 1 when one is
 * over its budget (lib/egress.ts). Read-only: the session is opened with default_transaction_read_only,
 * so it is safe to point at production. Usage: `DATABASE_URL=... pnpm egress`.
 */
import net from "node:net";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { evaluate, formatReport, type Measurement } from "../lib/egress";
import {
  getAgree,
  getAllCards,
  getCity,
  getFresh,
  getHome,
  listActiveCities,
} from "../lib/public/queries";
import { loadFingerprint, loadIndex } from "../lib/seo/known-paths";
import { sitemapPaths } from "../lib/seo/sitemap";
import * as schema from "../db/schema";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("egress: DATABASE_URL is not set");
  process.exit(2);
}

// Count bytes arriving on the database socket. One connection, so the sum is this script's own.
const sockets: net.Socket[] = [];
const connect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function (this: net.Socket, ...args: unknown[]) {
  sockets.push(this);
  return (connect as (...a: unknown[]) => net.Socket).apply(this, args);
} as typeof net.Socket.prototype.connect;
const received = () => sockets.reduce((sum, s) => sum + s.bytesRead, 0);

const client = postgres(url, {
  max: 1,
  prepare: false,
  connection: { options: "-c default_transaction_read_only=on" },
});
const db = drizzle(client, { schema });

async function measure(name: string, read: () => Promise<unknown>): Promise<Measurement> {
  const before = received();
  await read();
  return { name, bytes: received() - before };
}

try {
  await client`select 1`; // connect first, so the handshake is not billed to the first read
  const cities = (await listActiveCities(db)).map((c) => c.slug);
  const measurements = [
    await measure("proxy fingerprint", () => loadFingerprint(db)),
    await measure("proxy index", () => loadIndex(db)),
    await measure("near-index cards", () => getAllCards(db)),
    await measure("home (every city)", () => Promise.all(cities.map((c) => getHome(db, c)))),
  ];
  // The biggest city and agree page, not the first: they are the ones that grow past a budget.
  const largest = async (name: string, read: (city: string) => Promise<unknown>) => {
    const each = [];
    for (const city of cities) each.push(await measure(name, () => read(city)));
    if (each.length === 0) return null; // no active cities yet (fresh seed)
    return each.reduce((a, b) => (b.bytes > a.bytes ? b : a));
  };
  for (const m of [
    await largest("city (largest)", (c) => getCity(db, c)),
    await largest("agree (largest)", (c) => getAgree(db, c)),
    await largest("fresh (largest)", (c) => getFresh(db, c)),
  ]) {
    if (m) measurements.push(m);
  }
  measurements.push(await measure("sitemap", () => sitemapPaths(db)));

  const readings = evaluate(measurements);
  console.log(formatReport(readings));
  if (readings.some((r) => r.over)) {
    console.error(
      "\negress: a read is over budget. Shrink it, or raise its budget in lib/egress.ts.",
    );
    process.exitCode = 1;
  }
} finally {
  await client.end();
}
