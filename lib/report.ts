import { createHash } from "node:crypto";
import { and, count, eq, gt, gte, inArray, isNotNull, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { schema, type Db } from "../db";
import { FLAG_DAYS, FLAG_MIN } from "./trust";

export const ReportInput = z.object({
  placeId: z.number().int().positive().max(2_147_483_647),
  kind: z.enum(["closed", "moved", "wrong-info", "other"]),
  message: z.string().trim().max(500).optional(),
});
export type ReportInput = z.infer<typeof ReportInput>;

const PER_MINUTE = 5;

/** We keep only a salted hash so reports can be rate limited without storing IPs. */
export function hashIp(ip: string, salt: string): string {
  return createHash("sha256").update(`${ip}|${salt}`).digest("hex");
}

export async function createReport(
  db: Db,
  raw: unknown,
  ipHash: string,
  now = new Date(),
): Promise<{ ok: true; flagged: boolean } | { ok: false; status: 400 | 404 | 429 }> {
  const parsed = ReportInput.safeParse(raw);
  if (!parsed.success) return { ok: false, status: 400 };
  const input = parsed.data;

  // Serialise per IP hash so parallel requests cannot all pass the count check.
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${ipHash}))`);
    const [recent] = await tx
      .select({ n: count() })
      .from(schema.reports)
      .where(
        and(
          eq(schema.reports.ipHash, ipHash),
          gte(schema.reports.createdAt, new Date(now.getTime() - 60_000)),
        ),
      );
    if (recent.n >= PER_MINUTE) return { ok: false, status: 429 } as const;

    const [place] = await tx
      .select({ id: schema.places.id })
      .from(schema.places)
      .where(eq(schema.places.id, input.placeId));
    if (!place) return { ok: false, status: 404 } as const;

    // Distinct visitors with an open closed/moved report: the same rule as `flaggedPlaces`.
    const flaggers = async () => {
      const [row] = await tx
        .select({ n: sql<number>`count(distinct ${schema.reports.ipHash})::int` })
        .from(schema.reports)
        .where(
          and(
            eq(schema.reports.placeId, input.placeId),
            inArray(schema.reports.kind, ["closed", "moved"]),
            isNotNull(schema.reports.ipHash),
            isNull(schema.reports.resolvedAt),
            gt(schema.reports.createdAt, new Date(now.getTime() - FLAG_DAYS * 86_400_000)),
          ),
        );
      return row.n;
    };
    const flags = input.kind === "closed" || input.kind === "moved";
    const before = flags ? await flaggers() : 0;
    await tx.insert(schema.reports).values({
      placeId: input.placeId,
      kind: input.kind,
      message: input.message || null,
      ipHash,
      createdAt: now,
    });
    // `flagged`: this report is the one that turns the place's warning on, so cached lists must
    // be refreshed now rather than when they next expire.
    return {
      ok: true,
      flagged: flags && before < FLAG_MIN && (await flaggers()) >= FLAG_MIN,
    } as const;
  });
}
