/**
 * Finds Duplicate places (GLOSSARY.md) that are clearly the same shop and merges each into the
 * record that stays. Dry run by default: prints the pairs. `--apply` merges them with
 * mergePlaces, which moves picks, keeps the old name as an alias and the old URL as a redirect.
 *
 * Clear-cut only (wayfinder #161, #162):
 *  A. Same OpenStreetMap shop (identical non-approximate osm_id) and similar names.
 *  B. Identical name once case, spaces and punctuation are ignored, at least one approximate pin,
 *     and pins within 500 m. Same-name records further apart may be branches and are left alone.
 * The record kept is the one with more creators, then an exact pin, then the older id.
 *
 * Looser look-alikes (two spellings, a dropped "Ji") need a person to say they are one shop.
 * `--pairs FILE` merges only the pairs listed there, one per line: `city from-slug into-slug`,
 * with `#` starting a comment. Each slug must exist in that city.
 *
 *   pnpm tsx --env-file=.env scripts/merge-duplicate-places.mts [--pairs FILE] [--apply]
 */
import { readFileSync } from "node:fs";
import { sql } from "drizzle-orm";
import { db, client } from "../db";
import { mergePlaces } from "../lib/review";
import { notifyRevalidate } from "../lib/revalidate-client";

type Pair = {
  city: string;
  tier: "A" | "B";
  from_id: number;
  from_name: string;
  from_creators: number;
  into_id: number;
  into_name: string;
  into_creators: number;
  metres: number;
};

const pairsAt = process.argv.indexOf("--pairs");
const rows = pairsAt > 0 ? await listedPairs(process.argv[pairsAt + 1]) : await clearCutPairs();

async function clearCutPairs(): Promise<Pair[]> {
  return (await db.execute(sql`
  with v as (
    select p.id, p.city_id, ci.slug city, p.name, p.osm_id, p.geom,
      coalesce(p.osm_id like 'approx:%', true) approx,
      regexp_replace(lower(p.name), '[^a-z0-9]', '', 'g') norm,
      (select count(distinct s.creator_id) from recommendations r join sources s on s.id = r.source_id
        where r.place_id = p.id and r.status = 'approved') creators
    from places p join cities ci on ci.id = p.city_id
  ), pairs as (
    select a.city,
      case when not a.approx and not b.approx and a.osm_id = b.osm_id then 'A' else 'B' end tier,
      a, b, round(ST_Distance(a.geom, b.geom))::int metres
    from v a join v b on a.city_id = b.city_id and a.id < b.id
    where (not a.approx and not b.approx and a.osm_id = b.osm_id and similarity(a.norm, b.norm) >= 0.5)
       or (a.norm = b.norm and length(a.norm) >= 5 and (a.approx or b.approx)
           and ST_DWithin(a.geom, b.geom, 500))
  )
  select city, tier, metres,
    (case when keep_a then (b).id else (a).id end) from_id,
    (case when keep_a then (b).name else (a).name end) from_name,
    (case when keep_a then (b).creators else (a).creators end)::int from_creators,
    (case when keep_a then (a).id else (b).id end) into_id,
    (case when keep_a then (a).name else (b).name end) into_name,
    (case when keep_a then (a).creators else (b).creators end)::int into_creators
  from (select *, ((a).creators, not (a).approx, -(a).id) >= ((b).creators, not (b).approx, -(b).id) keep_a
        from pairs) x
  order by city, into_name
`)) as unknown as Pair[];
}

/** Pairs a person checked, as `city from-slug into-slug` lines. Fails on any slug it cannot find. */
async function listedPairs(file: string | undefined): Promise<Pair[]> {
  if (!file) throw new Error("--pairs needs a file");
  const lines = readFileSync(file, "utf8")
    .split("\n")
    .map((l) => l.replace(/#.*/, "").trim())
    .filter(Boolean);
  const out: Pair[] = [];
  for (const line of lines) {
    const [city, from, into, extra] = line.split(/\s+/);
    if (!city || !from || !into || extra)
      throw new Error(`expected "city from-slug into-slug": ${line}`);
    if (from === into) throw new Error(`a place cannot merge into itself: ${line}`);
    const found = (await db.execute(sql`
      select p.slug, p.id, p.name,
        (select count(distinct s.creator_id) from recommendations r join sources s on s.id = r.source_id
          where r.place_id = p.id and r.status = 'approved')::int creators
      from places p join cities ci on ci.id = p.city_id
      where ci.slug = ${city} and p.slug in (${from}, ${into})
    `)) as unknown as { slug: string; id: number; name: string; creators: number }[];
    const a = found.find((r) => r.slug === from);
    const b = found.find((r) => r.slug === into);
    if (!a || !b) throw new Error(`not found in ${city}: ${!a ? from : into}`);
    const [{ metres }] = (await db.execute(sql`
      select coalesce(round(ST_Distance(a.geom, b.geom))::int, -1) metres
      from places a, places b where a.id = ${a.id} and b.id = ${b.id}
    `)) as unknown as { metres: number }[];
    out.push({
      city,
      tier: "B",
      metres,
      from_id: a.id,
      from_name: a.name,
      from_creators: a.creators,
      into_id: b.id,
      into_name: b.name,
      into_creators: b.creators,
    });
  }
  return out;
}

// A place can match two others; merge each record once, into a record that is not itself merged.
const merged = new Set<number>();
const plan = rows.filter((r) => {
  if (merged.has(r.from_id) || merged.has(r.into_id)) return false;
  merged.add(r.from_id);
  return true;
});

for (const r of plan)
  console.log(
    `${r.city.padEnd(10)} ${r.tier} ${String(r.metres).padStart(4)} m  ` +
      `${r.from_name} (#${r.from_id}, ${r.from_creators}) -> ${r.into_name} (#${r.into_id}, ${r.into_creators})`,
  );
console.log(`${plan.length} merges${process.argv.includes("--apply") ? "" : " (dry run)"}`);

if (process.argv.includes("--apply")) {
  for (const r of plan) await mergePlaces(db, r.from_id, r.into_id);
  console.log("applied");
  // Rankings and place pages change with the merge; the site refreshes them now, not in hours.
  console.log({ revalidated: await notifyRevalidate(["public"]) });
}
await client.end();
