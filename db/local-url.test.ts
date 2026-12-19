import { describe, expect, it } from "vitest";
import { requireLocalDbUrl } from "./local-url";

describe("requireLocalDbUrl", () => {
  it("accepts localhost, 127.0.0.1 and ::1", () => {
    for (const url of [
      "postgres://postgres:postgres@localhost:5432/ifr",
      "postgres://postgres:postgres@127.0.0.1:5432/ifr_e2e",
      "postgres://postgres:postgres@[::1]:5432/ifr_test",
    ])
      expect(requireLocalDbUrl(url, "TEST")).toBe(url);
  });

  it("refuses a missing URL", () => {
    expect(() => requireLocalDbUrl(undefined, "DATABASE_URL")).toThrow(/DATABASE_URL is not set/);
    expect(() => requireLocalDbUrl("", "DATABASE_URL")).toThrow(/DATABASE_URL is not set/);
  });

  it("refuses Neon and any other remote host", () => {
    for (const url of [
      "postgres://u:p@ep-x-pooler.c-5.ap-southeast-1.aws.neon.tech/neondb?sslmode=require",
      "postgres://u:p@db.example.com:5432/ifr",
      "postgres://u:p@localhost.neon.tech/ifr",
    ])
      expect(() => requireLocalDbUrl(url, "DATABASE_URL")).toThrow(/not a local Postgres/);
  });

  it("refuses an unparseable URL", () => {
    expect(() => requireLocalDbUrl("not a url", "DATABASE_URL")).toThrow(/not a local Postgres/);
  });

  it("does not echo credentials in the error", () => {
    expect(() => requireLocalDbUrl("postgres://u:secret@db.neon.tech/x", "X")).toThrow(
      expect.objectContaining({ message: expect.not.stringContaining("secret") }),
    );
  });
});
