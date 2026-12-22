const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/**
 * Returns `url` only when it names a Postgres on this machine. Tests, the e2e seed and the e2e
 * server call this so they can never read from or write to Neon: integration tests truncate
 * tables, and every e2e page load would spend the free plan's transfer quota.
 */
export function requireLocalDbUrl(url: string | undefined, name: string): string {
  if (!url) throw new Error(`${name} is not set; point it at a local Postgres`);
  let host: string | undefined;
  try {
    host = new URL(url).hostname;
  } catch {
    host = undefined;
  }
  if (!host || !LOCAL_HOSTS.has(host))
    throw new Error(`${name} is not a local Postgres (host: ${host ?? "unparseable"})`);
  return url;
}
