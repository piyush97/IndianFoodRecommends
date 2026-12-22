import { describe, expect, it } from "vitest";
import { databaseUrl } from "./url";

describe("databaseUrl", () => {
  it("prefers the new Neon project's NEWDB_DATABASE_URL", () => {
    expect(
      databaseUrl({ NEWDB_DATABASE_URL: "postgres://new", DATABASE_URL: "postgres://old" }),
    ).toBe("postgres://new");
  });

  it("falls back to DATABASE_URL (local, CI, workers)", () => {
    expect(databaseUrl({ DATABASE_URL: "postgres://old" })).toBe("postgres://old");
  });

  it("ignores an empty NEWDB_DATABASE_URL", () => {
    expect(databaseUrl({ NEWDB_DATABASE_URL: "", DATABASE_URL: "postgres://old" })).toBe(
      "postgres://old",
    );
  });

  it("is undefined when neither is set", () => {
    expect(databaseUrl({})).toBeUndefined();
  });
});
