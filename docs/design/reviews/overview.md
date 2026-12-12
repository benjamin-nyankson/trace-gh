# Design review: Overview (screen 05)

- **Date:** 2026-12-12
- **Export reviewed:** `docs/design/exports/Overview/TraceGH Overview.html`, plus `data/ghana-regions.json` and `.thumbnail`
- **Reviewed by:** the agent, against `CLAUDE_DESIGN_BRIEF.md` sections 1–4 and 10, DESIGN.md and `design-reference.jpeg`
- **Method:** read the HTML and data in full. Rendered the page in headless Chrome from a local server, at 1440 (dark and light), 1024 (dark) and a true 390px viewport (dark and light, via an iframe, because headless Chrome on Windows will not make a window narrower than about 500px). Also rendered the new-user, loading, error and offline states. Contrast ratios were computed from the export's own tokens.
- **Verdict:** the direction is good and close to the reference. Fix items 1–5 below, and carry the same fixes into the remaining screens. The Phase 4 approval itself waits until every screen exists.

## What passes

- **Reference fidelity:**
  - 220px sidebar, which collapses to 64px below 1280px and becomes a drawer below 768px
  - Header with date, theme toggle and Filters
  - Six KPI cards
  - Map at about two thirds of the middle row, with two stacked right panels
  - Four bottom panels
  - Navy surfaces with a green selected state
- **Ghana:** all 16 regions, attribution shown, scale bar, controls top-left (zoom, north, reset to Ghana, fullscreen), legend bottom-right. Satellite and Terrain are disabled with the agreed tooltip.
- **Safety rules:**
  - The map subtitle says "Phone numbers are never placed on this map".
  - The allocation chart says "Not current carrier" and cites the dataset.
  - Report labels are neutral ("allegations, not proof").
  - Regional aggregates under 10 show "Not enough data", and the attribution says report regions are volunteered.
  - Stale points look different (dashed, muted, "Last update 6 min ago, not live").
  - Every point shows accuracy and capture time.
  - The persistent sharing bar has Stop sharing, behind a confirmation dialog that returns focus afterwards.
  - Alerts are labelled "no locations".
  - Numbers are masked, every metric carries a Demo tag, and the Admin group only appears for moderator or admin roles.
- **States:** default, new user, no active shares, loading (skeletons), API error (with request ID and Retry) and offline (banner, shared locations hidden).
- **Accessibility:**
  - Visible focus rings, skip link, Esc closes the dialog, point card and drawer.
  - Map points are reachable by keyboard with labels.
  - Reduced motion is respected, including the countdown slowing to once a minute.
  - Touch targets are 44px on mobile, and status always has text plus an icon.
- **Contrast:** all of these meet WCAG AA, computed from the export's tokens.

  | Theme | Pair | Ratio |
  |---|---|---|
  | Dark | muted on surface | 5.9 |
  | Dark | green text | 7.2 |
  | Dark | blue text | 5.8 |
  | Dark | amber | 7.9 |
  | Dark | red | 5.5 |
  | Dark | white on green button | 5.3 |
  | Light | muted | 7.6 |
  | Light | green | 7.1 |
  | Light | blue | 6.7 |
  | Light | amber | 4.9 |
  | Light | red | 6.5 |

  The designer split primary and accent into fill colours (#1F7A4D, #2472C0) and text colours (#3CCB7F, #5AA5EC) in the dark theme, and lightened danger text to #F87171. Keep that split.
- **Mobile at 390px:** no horizontal overflow, single column, map 360px tall, and the donut becomes a stacked bar.
- **Theme:** dark by default, and the choice is remembered (localStorage in the prototype).

## Fix before the other screens are generated

1. **KPI labels are truncated** at 1440 and 390 ("My looku…", "Saved his…", "Enrolle…") because the DEMO tag takes the space. Show the full label: move the Demo tag below the value or into the header subtitle once, or let the label wrap to two lines.
2. **Map labels collide.** City labels overlap point labels (Kumasi with "Kofi · Pixel 7", and Takoradi, Cape Coast and "Esi · iPhone 12"). Ghana also sits small, with empty space to the left at 1440. Hide city labels near points, or offset them, and let Ghana fill the map frame. On mobile the legend covers about half the map: make it collapsible and closed by default below 768px.
3. **The right rail cuts content mid-row** at 1440: the third session card and the fourth activity row are sliced. Show only as many items as fit, followed by a "View all" link, or make the scrolling obvious.
4. **Text wraps awkwardly:** the donut legend ("No / reports") at 1440, and the allocation subtitle breaks "NCA-NNP-2021-11" across lines. Let the legend use the panel width and keep dataset ids on one line.
5. **Remove "Accra (approx. from IP)"** from the "New sign-in" activity. It is location inferred from an IP address. We have no licensed GeoIP source, and the project rules forbid inferring location. Show the browser and OS only ("Chrome on Windows").

## Minor (fix when convenient)

6. **Offline:** the sharing bar's Stop sharing button looks active, but it can't reach the server while offline. Show it disabled with "Reconnect to stop sharing", or explain what happens.
7. **New user:** the map legend still lists point styles although no points can appear. Show only the region and aggregate entries.

## Decisions for the project owner

- **Roads layer:** the designer shows Roads as disabled ("no free licensed road data"). Free OpenStreetMap-based vector tiles normally include roads, and the tile source is chosen in Phase 5. Recommendation: keep it disabled in the designs and enable it in Phase 5 if the chosen free tile source allows.

## Prototype-only parts that will not carry into the app

- **External scripts and fonts:** the prototype loads d3 and Lucide from unpkg and Inter from Google Fonts. The app installs these through pnpm and self-hosts Inter, which keeps the strict CSP and avoids third-party requests.
- **Map rendering:** the d3 SVG map stands in for MapLibre GL, which is the required map library and arrives in Phase 5.
- **Demo-only controls:** the "Preview" state and role selector, and the randomised location timestamps.
- **Boundary data:** `data/ghana-regions.json` is attributed to geoBoundaries gbOpen GHA ADM1 (CC BY-SA 2.0) and simplified to three decimal places. Its licence, share-alike obligations and source version must be checked in Phase 5 before any boundary file is used in the app. It will not be copied in as is.

## Revision 2 (2026-12-12): `TraceGH Overview (standalone).html`

- **Rendered at:** 1440 (dark, light, offline), 1024 (dark) and a true 390px viewport (dark default, light new-user).
- **Format:** the standalone file bundles d3, Lucide and the boundary data inline. Only Google Fonts is still fetched from outside.

| Item | Result |
|---|---|
| 1 KPI labels | FIXED: full labels; DEMO tag moved below the value |
| 2 Map labels / legend | FIXED: city labels hidden near device points; Ghana fills more of the frame; legend collapsible and closed on mobile |
| 3 Right rail | FIXED: whole items only, with "View all 3" / "View all 5" |
| 4 Wrapping | FIXED: donut legend now full-width under the chart; dataset id kept on one line |
| 5 IP location | FIXED: "Chrome · Windows" only |
| 6 Offline Stop | FIXED: disabled, labelled "Reconnect to stop sharing" |
| 7 New-user legend | FIXED: no point legend is shown |

Remaining nits, to handle during implementation (no redesign needed):

- **1440px:** the Active sharing panel shows one session card with empty space below it; a compact card would fit two. The "My Galaxy A14" point label touches the legend's edge.
- **390px:** the "Esi · iPhone 12" and "Takoradi" labels overlap the scale bar, and the empty-map note covers the northern city labels.

**Verdict:** the Overview design is accepted as the reference for the other screens. The Phase 4 approval still needs all 23 screens.
