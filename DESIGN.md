# Design System: Indian Food Recommends

**Direction:** Dabba Lid Codes — a flat, left-aligned operating list for a phone in daylight, not a SaaS landing page. Same discipline as the PiyushMehta.com Evidence Ledger: flat surfaces, hairline borders, high-contrast neutrals, quiet technical metadata.

## Palette (`app/globals.css`)

| Role            | Token                           | Value                                                                                                                                                             |
| --------------- | ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Canvas          | `--color-paper`                 | `#f2eee5` (unbleached cotton, light only)                                                                                                                         |
| Field / hover   | `.field` / `--color-cloth`      | `#fbf9f4` / `#e8e2d4`                                                                                                                                             |
| Ink / secondary | `--color-ink` / `--color-muted` | `#1d1a16` (16.2:1 on paper) / `#5c554c` (6.0:1)                                                                                                                   |
| Hairline        | `--color-line`                  | `#cfc6b4`                                                                                                                                                         |
| Accent          | `--color-accent`                | `#b8361d` (Delhi vermilion, 5.3:1)                                                                                                                                |
| City routes     | `--color-route-*`               | Delhi `#b8361d`, Mumbai `#2a6b45`, Kolkata `#e2a823` (ink text), Hyderabad `#2e4a86`, Bengaluru `#6b3a7d`, Chennai `#1f6f78`, Lucknow `#7a4a1d`, Jaipur `#a8336a` |

One city, one colour: a route colour appears only on that city's tab, lid tiles and map pins — never decoration or status.

## Typography

- **Archivo variable**, one family in two voices. Lid voice: width 62%, weight 800, uppercase, line-height 0.95, zero tracking — headings, wordmark, city tabs, lid tiles, pins; never sentences or buttons.
- **Body:** Archivo normal width, 1.0625rem / 1.5, `text-rendering: geometricPrecision`.
- **Metadata:** tabular numerals for counts, ranks and timestamps; system monospace (`font-mono`) for code, URLs and raw technical strings.

## Surfaces, borders & layout

- Flat surfaces only: 1px `--color-line` hairlines and rules divide rows; 2px ink rules open lists and sections; inset 1.5px strokes read as enamel/field borders.
- Depth is tonal separation, never blur or offset shadows; no cards on public pages — rows are bands between rules.
- 4px corners on buttons, fields, tiles and map frames; 44px minimum targets; left-aligned single column, `max-w-3xl` (768px), 16px gutters, 32px section rhythm.
- List rank is the map pin: `No.N` in the heading is the same N on the pin; approximate pins use a dashed border and say "approximate pin" in text.

## Components

- **Buttons:** ink fill primary, 1.5px inset ink stroke secondary; 44px min height, 4px radius; hover darkens/fills cloth; focus 3px ink outline offset 2px.
- **Fields:** `#fbf9f4` fill, 1.5px line inset stroke, 4px radius; focus thickens stroke to 2.5px ink; vermilion caret.
- **Lid code:** city code, creator count, "creator(s)", optional video time; flat enamel fill + inset edge; `aria-hidden`, always paired with the same facts in words.
- **Icons:** 14–16px monochrome inline SVG strokes only where they aid scanning; no decorative emojis.

## Anti-slop bans

- No linear/radial gradients, purple/indigo washes, or `background-clip: text` gradient headings.
- No glowing `box-shadow` borders, drop shadows, or `backdrop-filter` / `backdrop-blur` glassmorphism.
- No centered SaaS hero over a 3-column icon-in-tinted-circle feature grid, no uniform rounded marketing cards, no thick colored side-border callout rails.
- No decorative emojis in headings, buttons, labels or nav; no buzzword copy — state what a control or panel does in plain words.
- No dark theme; no food or place photos (none are licensed).
