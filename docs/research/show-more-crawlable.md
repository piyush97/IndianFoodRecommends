# Which Show more pattern keeps every place crawlable?

Research for the wayfinder ticket "Which Show more pattern keeps every place crawlable?" (#160), checked on 2026-12-13.

## Answer

Use **paginated URLs with real links**, enhanced with JavaScript:

- Each city and dish page shows its top places, followed by a real `<a href>` "Show more" link to the next page of results.
- With JavaScript on, the link appends the next page in place, so it still feels like "Show more".
- Use a path segment (`/delhi/page/2`) rather than `?page=2`. In this app, reading `searchParams` makes a page render on every request instead of from the cache, which would undo the Neon fix.
- Keep every place in `sitemap.xml`, as it is today.

Do **not** rely on a button that reveals places only after a click, and do not ship the full list hidden in the HTML. The first is invisible to Google; the second brings back the 6 MB page.

## Findings

1. **Google does not click "Show more" buttons.** "Google's crawlers don't 'click' buttons and generally don't trigger JavaScript functions that require user actions to update the current page contents." Places revealed only after a button press are not discovered from that page. ([Pagination and incremental page loading](https://developers.google.com/search/docs/specialty/ecommerce/pagination-and-incremental-page-loading))
2. **Google follows `<a href>` links.** "Google generally crawls URLs found in the href attribute of `<a>` elements." Recommended pagination: link each page to the next with `<a href>`, give each page its own URL and its own canonical, and don't make page 1 the canonical for all. (same source)
3. **Fragments don't work as page numbers.** Google ignores text after `#`, so `#page=2` would not be followed. (same source)
4. **Filtered and re-sorted lists shouldn't be indexed.** Google advises against indexing URL variants that only filter or re-sort (for example `?diet=veg`, sort by distance). (same source)
5. **Content in the HTML but collapsed is indexed.** On mobile-first indexing you may move content "into accordions or tabs" as long as it is equivalent to desktop. However, "Google won't load content that requires user interactions (for example, swiping, clicking, or typing) to load." ([Mobile-first indexing best practices](https://developers.google.com/search/docs/crawling-indexing/mobile/mobile-sites-mobile-first-indexing))
6. **Infinite scroll needs persistent page URLs.** Each chunk needs a stable URL with absolute page numbers, sequential links, and the History API to update the address bar. ([Fix lazy-loaded content](https://developers.google.com/search/docs/crawling-indexing/javascript/lazy-loading))
7. **A sitemap helps but doesn't replace links.** Google suggests a sitemap "to help Google find all" items, alongside crawlable links. (pagination source above)

## What this means for this site

- **Every place is already in the sitemap.** On 2026-12-13, `sitemap.xml` listed 2,771 place URLs, 2,248 area URLs, 12 city URLs and dish URLs. Place pages are discoverable even when a city page shows only its top 10.
- **Today's 50-place cap is a crawl gap.** The client-side cap added in PR #154 renders only 50 places as links on `/delhi`. Places 51 onward are reachable only through the sitemap and dish and area pages. Paginated links would close that gap.
- **Diet and distance sorting should not get their own indexable URLs.** `?diet=` pages should point their canonical at the unfiltered page.
- **Page weight stays low.** Each paginated page carries one page of rows, so the list stays small for phones and for Neon transfer.
