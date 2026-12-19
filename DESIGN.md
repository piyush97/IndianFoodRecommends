---
name: Indian Food Recommends
analyzedBy: getdesign.md
source: "https://getdesign.md/design-md/ghost"
license: "getdesign.md License — https://getdesign.md/license"
# Distilled from a third-party analysis of Ghost's design language; not affiliated with Ghost.
---

# Design System: Indian Food Recommends

**Direction:** Ghost's type and palette applied to a phone-first ranked list: bold tight Inter headlines, white canvas, Ghost black controls, slate secondary text, one lime accent. Left-aligned and flat; not a marketing page. A dark scheme mirrors it for night use.

## Palette (`app/globals.css`)

| Role                    | Token                                    | Value                                                                                                                                                               |
| ----------------------- | ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Canvas / field          | `--color-paper` / `--color-field`        | light `#ffffff` / `#ffffff`; dark `#15171a` / `#1b1e22`                                                                                                             |
| Hover / quiet fill      | `--color-cloth`                          | light `#f3f4f6`; dark `#22262b`                                                                                                                                     |
| Ink / hover             | `--color-ink` / `--color-ink-hover`      | light `#15171a` (18.0:1) / `#2c2f35`; dark `#f3f4f6` (16.3:1) / `#d1d5db`                                                                                           |
| Secondary text          | `--color-muted`                          | light `#475569` (7.6:1); dark `#94a3b8` (7.0:1)                                                                                                                     |
| Hairline / control line | `--color-line` / `--color-line-strong`   | light `#e5e7eb` / `#d1d5db`; dark `#2c3036` / `#3f444c`                                                                                                             |
| Fixed white / black     | `--color-snow` / `--color-night`         | `#ffffff` / `#15171a` in both schemes: text on route tiles, the video facade                                                                                        |
| Accent                  | `--color-accent` on `--color-accent-ink` | lime `#d1ff19`, ink text only (15.4:1); never text on white                                                                                                         |
| Admin warning           | `--color-danger` / `--color-danger-soft` | light `#d73228` / `#fef2f2`; dark `#f87171` / `#2b1615`                                                                                                             |
| City routes             | `--color-route-*`                        | Delhi `#b8361d`, Mumbai `#2a6b45`, Kolkata `#e2a823` (night text), Hyderabad `#2e4a86`, Bengaluru `#6b3a7d`, Chennai `#1f6f78`, Lucknow `#7a4a1d`, Jaipur `#a8336a` |

One city, one colour: a route colour appears only on that city's tab, lid tiles and map pins. Lime marks at most one element per screen (video play tile, creator badge count, text selection).

## Light and dark

- Scheme-dependent tokens are `light-dark()` pairs in `app/globals.css`; route colours, lime, snow and night do not change. Text on a route tile uses snow or night, never paper or ink, so it does not flip.
- The page follows the system scheme. The header toggle pins the opposite one; toggling back removes the stored choice (`lib/color-scheme.ts`). The choice lives in `<meta name="color-scheme">`, which CSS maps to `color-scheme`; use the `dark:` variant for non-colour changes, never a JS class.
- The map uses OpenFreeMap `liberty` in light and `dark` in dark. Map controls stay white in both.

## Typography

- **Inter variable** with `cv10 cv11 ss01 ss03`. Headlines (`.type-lid`): weight 700, line-height 1.05, tracking -0.025em, sentence case.
- **Scale:** page H1 2.25rem → 3rem from 640px; secondary H1 2rem; section H2 1.5rem over a 1px ink rule; row heading 1.125rem; body 1rem / 1.5; controls 0.875rem semibold.
- **Kicker** (`.type-kicker`): 12px bold uppercase, 0.1em tracking, muted. The only uppercase text.
- **Metadata:** `font-mono` (`ui-monospace, Menlo`) for ranks (`No.N`), lid tile codes and labels, timestamps and raw URLs; tabular numerals everywhere.

## Surfaces, borders & layout

- Flat white canvas; sections separate with a 1px ink rule over the heading and 1px `--color-line` row dividers.
- Controls use a 1px `--color-line-strong` border that turns ink on hover. No shadows, no gradients, no blur.
- Radius: 6px on buttons, fields, chips, tiles and the map frame; 12px on map pin images; full circle only on avatars.
- Left-aligned single column, `max-w-3xl` (768px), 16px gutters, 8px spacing base, 32px between sections; 44px minimum targets.
- Rank is the pin: `No.N` in the row heading is the same N on the map pin. Approximate pins have a dashed route-colour border and say "approximate pin".

## Components

- **Buttons:** `.btn-ink` filled with ink, paper text, 14px semibold (primary; inverts in dark). `.btn-line` white with a 1px control line (secondary). `.btn-accent` lime with ink text, at most one per screen.
- **Fields:** white, 1px control line, 6px radius; focus is a 2px ink outline.
- **Segments (List/Map, diet, search filters):** one bordered group; active is ink-filled, inactive is muted text with a grey hover.
- **Lid tile:** flat route colour, bold count, mono city code and "creator(s)" label, optional mono timestamp. `aria-hidden`; the same facts appear in words beside it.
- **Icons:** 14–20px monochrome inline SVG strokes only where they aid scanning.

## Anti-slop bans (kept over Ghost)

Ghost's marketing patterns are excluded here. No centered 96px hero, colour bands, product-frame bleeds, gradients (forecast panel, pricing fade), shadow ladder, pill chips, rounded plan cards, Georgia pull quotes or per-page pink/amber accents. Also no `backdrop-filter`, glowing borders, gradient text, decorative emojis, thick side-border rails, or buzzword copy. State what a control does.
