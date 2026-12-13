import { NextRequest, type NextFetchEvent } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PathIndex } from "./lib/seo/known-paths";

const { loadIndex, loadFingerprint } = vi.hoisted(() => ({
  loadIndex: vi.fn<() => Promise<PathIndex>>(),
  loadFingerprint: vi.fn<() => Promise<string>>(),
}));
vi.mock("./db", () => ({ db: {} }));
vi.mock("./lib/seo/known-paths", async (importActual) => ({
  ...(await importActual<typeof import("./lib/seo/known-paths")>()),
  loadIndex,
  loadFingerprint,
}));

const TTL_MS = 10 * 60_000;
const RETRY_MS = 30_000;
const FULL_RELOAD_MS = 6 * 60 * 60_000;
/** What `loadFingerprint` answers; a test changes it to say "the data moved". */
let version = "v1";
const indexOf = (...dishes: string[]): PathIndex => ({
  places: new Set(),
  dishes: new Set(dishes),
  creators: new Set(),
  areas: new Set(),
});
const OLD = "/delhi/chole-bhature";
const NEW = "/delhi/momos";
const old = indexOf("delhi/chole-bhature");
const both = indexOf("delhi/chole-bhature", "delhi/momos");

function deferred() {
  let resolve!: (index: PathIndex) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<PathIndex>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

/** The response, or "pending" when the proxy is still waiting (only Date is faked, so this timer is real). */
const soon = (response: Promise<Response>) =>
  Promise.race([response, new Promise<"pending">((r) => setTimeout(() => r("pending"), 50))]);

/** A fresh module (its cache is module state) whose first request already loaded `old`. */
async function warm() {
  vi.resetModules();
  const { proxy } = await import("./proxy");
  const waitUntil = vi.fn<(promise: Promise<unknown>) => void>();
  const get = (path: string) =>
    proxy(new NextRequest(`http://localhost${path}`), { waitUntil } as unknown as NextFetchEvent);
  loadIndex.mockResolvedValueOnce(old);
  await get(OLD);
  return { get, waitUntil };
}

describe("proxy", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    loadIndex.mockReset();
    version = "v1";
    loadFingerprint.mockReset();
    loadFingerprint.mockImplementation(async () => version);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("sends a merged place's old URL to the place that stayed, permanently", async () => {
    vi.resetModules();
    const { proxy } = await import("./proxy");
    loadIndex.mockResolvedValueOnce({
      ...old,
      places: new Set(["delhi/sita-ram-diwan-chand"]),
      redirects: new Map([["delhi/sitaram-diwanchand", "sita-ram-diwan-chand"]]),
    });
    const event = { waitUntil: vi.fn() } as unknown as NextFetchEvent;
    const moved = await proxy(
      new NextRequest("http://localhost/delhi/place/sitaram-diwanchand"),
      event,
    );
    expect(moved.status).toBe(308);
    expect(moved.headers.get("location")).toBe("http://localhost/delhi/place/sita-ram-diwan-chand");
    const kept = await proxy(
      new NextRequest("http://localhost/delhi/place/sita-ram-diwan-chand"),
      event,
    );
    expect(kept.status).toBe(200);
  });

  it("awaits the load on the first request", async () => {
    vi.resetModules();
    const { proxy } = await import("./proxy");
    const load = deferred();
    loadIndex.mockReturnValueOnce(load.promise);
    const waitUntil = vi.fn();
    const response = proxy(new NextRequest(`http://localhost${NEW}`), {
      waitUntil,
    } as unknown as NextFetchEvent);
    expect(await soon(response)).toBe("pending");
    load.resolve(old);
    expect((await response).status).toBe(404);
    expect(loadIndex).toHaveBeenCalledTimes(1);
    expect(waitUntil).not.toHaveBeenCalled();
  });

  it("answers a known path from the stale index and refreshes in the background", async () => {
    const { get, waitUntil } = await warm();
    vi.advanceTimersByTime(TTL_MS + 1);
    version = "v2";
    const load = deferred();
    loadIndex.mockReturnValueOnce(load.promise);

    const response = await soon(get(OLD));
    expect(response).not.toBe("pending");
    expect((response as Response).headers.get("x-middleware-next")).toBe("1");
    await vi.waitFor(() => expect(loadIndex).toHaveBeenCalledTimes(2));
    expect(waitUntil).toHaveBeenCalledTimes(1);
    expect(waitUntil.mock.calls[0][0]).toBeInstanceOf(Promise);

    load.resolve(both);
    await waitUntil.mock.calls[0][0];
    expect((await get(NEW)).status).toBe(200);
    expect(loadIndex).toHaveBeenCalledTimes(2);
  });

  it("awaits a forced refresh for an unknown path and answers 404 only if still unknown", async () => {
    const { get, waitUntil } = await warm();
    vi.advanceTimersByTime(TTL_MS + 1);
    version = "v2";
    const load = deferred();
    loadIndex.mockReturnValueOnce(load.promise);

    const response = get(NEW);
    expect(await soon(response)).toBe("pending");
    load.resolve(old);
    expect((await response).status).toBe(404);
    expect(waitUntil).not.toHaveBeenCalled();

    // Inside RETRY_MS of that refresh a second unknown path does not check again.
    loadFingerprint.mockClear();
    expect((await get("/delhi/nope")).status).toBe(404);
    expect(loadIndex).toHaveBeenCalledTimes(2);
    expect(loadFingerprint).not.toHaveBeenCalled();
  });

  it("lets a path through when the forced refresh finds it", async () => {
    const { get } = await warm();
    vi.advanceTimersByTime(TTL_MS + 1);
    version = "v2";
    loadIndex.mockResolvedValueOnce(both);
    const response = await get(NEW);
    expect(response.status).toBe(200);
    expect(response.headers.get("x-middleware-next")).toBe("1");
  });

  it("starts one load for concurrent requests after expiry", async () => {
    const { get, waitUntil } = await warm();
    vi.advanceTimersByTime(TTL_MS + 1);
    version = "v2";
    const load = deferred();
    loadIndex.mockReturnValue(load.promise);

    const known = await Promise.all([soon(get(OLD)), soon(get(OLD))]);
    const unknown = get(NEW);
    expect(known).not.toContain("pending");
    expect(await soon(unknown)).toBe("pending");
    expect(loadIndex).toHaveBeenCalledTimes(2);
    expect(loadFingerprint).toHaveBeenCalledTimes(2);
    expect(waitUntil).toHaveBeenCalledTimes(2);

    load.resolve(both);
    expect((await unknown).status).toBe(200);
    expect(loadIndex).toHaveBeenCalledTimes(2);
  });

  it("keeps serving the old index when the background load rejects", async () => {
    const { get, waitUntil } = await warm();
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.advanceTimersByTime(TTL_MS + 1);
    version = "v2";
    loadIndex.mockRejectedValue(new Error("db down"));

    expect((await get(OLD)).status).toBe(200);
    expect(waitUntil).toHaveBeenCalledTimes(1);
    await expect(waitUntil.mock.calls[0][0]).resolves.toBe(old);
    expect(logged).toHaveBeenCalled();

    expect((await get(OLD)).status).toBe(200);
    expect((await get(NEW)).status).toBe(404);
  });

  it("keeps the index when a check finds the data unchanged, without downloading it again", async () => {
    const { get, waitUntil } = await warm();
    vi.advanceTimersByTime(TTL_MS + 1);

    expect((await get(OLD)).status).toBe(200);
    await waitUntil.mock.calls[0][0];
    expect(loadFingerprint).toHaveBeenCalledTimes(2);
    expect(loadIndex).toHaveBeenCalledTimes(1);

    // The check counts as a refresh: the next request inside TTL_MS neither checks nor downloads.
    expect((await get(OLD)).status).toBe(200);
    expect(waitUntil).toHaveBeenCalledTimes(1);
    expect(loadFingerprint).toHaveBeenCalledTimes(2);
  });

  it("downloads the index again after FULL_RELOAD_MS even when the data looks unchanged", async () => {
    const { get, waitUntil } = await warm();
    vi.advanceTimersByTime(FULL_RELOAD_MS + 1);
    loadIndex.mockResolvedValueOnce(both);

    expect((await get(OLD)).status).toBe(200);
    await waitUntil.mock.calls[0][0];
    expect(loadIndex).toHaveBeenCalledTimes(2);
    expect((await get(NEW)).status).toBe(200);
  });

  it("answers 404 for paths that could never be pages without waiting for the database", async () => {
    const { get, waitUntil } = await warm();
    const junk = ["/wp-admin/setup", "/pune/tandoori", "/delhi/place/a/b", "/delhi/walk/a/b"];
    loadFingerprint.mockClear();
    for (const path of junk) expect((await get(path)).status, path).toBe(404);
    expect(loadFingerprint).not.toHaveBeenCalled();

    // Once the index has expired the answer is still immediate; the check runs after the response.
    vi.advanceTimersByTime(TTL_MS + 1);
    const load = deferred();
    loadIndex.mockReturnValue(load.promise);
    version = "v2";
    for (const path of junk) expect(await soon(get(path)), path).not.toBe("pending");
    expect(waitUntil).toHaveBeenCalled();
    expect(loadFingerprint).toHaveBeenCalledTimes(1);
  });

  it("checks for a new page at most once per RETRY_MS, however many unknown paths arrive", async () => {
    const { get } = await warm();
    vi.advanceTimersByTime(RETRY_MS - 1);
    loadFingerprint.mockClear();
    expect((await get("/delhi/nope")).status).toBe(404);
    expect(loadFingerprint).not.toHaveBeenCalled();

    vi.advanceTimersByTime(2);
    expect((await get("/delhi/nope")).status).toBe(404);
    expect(loadFingerprint).toHaveBeenCalledTimes(1);
    expect((await get("/delhi/still-nope")).status).toBe(404);
    expect(loadFingerprint).toHaveBeenCalledTimes(1);
    expect(loadIndex).toHaveBeenCalledTimes(1);
  });
});
