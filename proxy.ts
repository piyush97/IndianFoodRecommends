import { NextResponse, type NextFetchEvent, type NextRequest } from "next/server";
import { db } from "./db";
import {
  couldBeAPage,
  isKnownPath,
  redirectFor,
  loadFingerprint,
  loadIndex,
  type PathIndex,
} from "./lib/seo/known-paths";

// Next serves 200 when notFound() fires inside streamed content, so unknown slugs are
// answered here, before rendering starts. Every failure path lets the request through.
//
// The index is hundreds of KB and every database byte counts against Neon's network transfer, so
// it is downloaded rarely: a check compares a tiny fingerprint first, and only a changed
// fingerprint (or FULL_RELOAD_MS, a safety net for edits the fingerprint cannot see) downloads it.
const TTL_MS = 10 * 60_000; // an index this old is checked in the background
const RETRY_MS = 30_000; // the shortest gap between checks that an unknown path may force
const FULL_RELOAD_MS = 6 * 60 * 60_000;
type Cached = { at: number; fullAt: number; fingerprint: string; index: PathIndex };
let cached: Cached | null = null;
let loading: Promise<PathIndex | null> | null = null;

async function check(at: number): Promise<Cached> {
  // Read before the index: a change landing in between shows up as a difference on the next check.
  const fingerprint = await loadFingerprint(db);
  if (cached && cached.fingerprint === fingerprint && at - cached.fullAt < FULL_RELOAD_MS)
    return { ...cached, at };
  return { at, fullAt: at, fingerprint, index: await loadIndex(db) };
}

// One check at a time, shared by every request that needs it. A failure keeps the previous index.
function refresh(): Promise<PathIndex | null> {
  loading ??= check(Date.now())
    .then(
      (next) => (cached = next).index,
      (error) => {
        console.error("proxy: slug index failed, letting the request through", error);
        return cached?.index ?? null;
      },
    )
    .finally(() => {
      loading = null;
    });
  return loading;
}

async function index(force: boolean): Promise<PathIndex | null> {
  if (cached && Date.now() - cached.at < (force ? RETRY_MS : TTL_MS)) return cached.index;
  return refresh();
}

export async function proxy(request: NextRequest, event: NextFetchEvent) {
  let segments: string[];
  try {
    segments = request.nextUrl.pathname.split("/").filter(Boolean).map(decodeURIComponent);
  } catch {
    return NextResponse.rewrite(new URL("/404", request.url), { status: 404 }); // malformed %-escape
  }
  // An expired index still vouches for the pages it lists, and no new index can make a path that
  // is shaped like nothing a page: answer now, refresh after the response.
  if (cached && Date.now() - cached.at >= TTL_MS) {
    const listed = isKnownPath(segments, cached.index);
    if (listed || !couldBeAPage(segments)) {
      event.waitUntil(refresh());
      return listed
        ? pass(request, segments, cached.index)
        : NextResponse.rewrite(new URL("/404", request.url), { status: 404 });
    }
  }
  let known = await index(false);
  if (!known) return NextResponse.next();
  // A new page can appear between refreshes; recheck once before answering 404.
  // Only a URL shaped like a page can have appeared since the last check; junk never reloads anything.
  if (!isKnownPath(segments, known) && couldBeAPage(segments)) known = await index(true);
  if (!known) return NextResponse.next();
  if (isKnownPath(segments, known)) return pass(request, segments, known);
  return NextResponse.rewrite(new URL("/404", request.url), { status: 404 });
}

/** A known path renders, except a merged place's old URL, which moves for good (308). */
function pass(request: NextRequest, segments: string[], known: PathIndex) {
  const target = redirectFor(segments, known);
  return target ? NextResponse.redirect(new URL(target, request.url), 308) : NextResponse.next();
}

// _vercel/: Vercel Web Analytics posts page views to /_vercel/insights/*.
export const config = { matcher: ["/((?!_next/|_vercel/|api/|admin|.*\\..*).*)"] };
