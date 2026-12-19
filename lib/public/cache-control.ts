/**
 * Cache-Control for public map and pick data from route handlers. The CDN keeps a response for six
 * hours and may serve it stale for a day while it refetches, so a busy map tile costs Neon a few
 * reads a day instead of one a minute. Picks change about once a day (the worker run), so a pin
 * can trail the list by up to six hours; `revalidateTag` does not reach these CDN copies.
 */
export const PUBLIC_DATA_CACHE = "public, s-maxage=21600, stale-while-revalidate=86400";
