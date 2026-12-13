# Ghana region boundaries: provenance and licence

File: `apps/web/public/data/ghana-regions.geojson` (16 features, served from the app's own origin).

| Item | Value |
|---|---|
| Source | geoBoundaries gbOpen, Ghana ADM1 (regions), simplified geometry |
| Metadata API | https://www.geoboundaries.org/api/current/gbOpen/GHA/ADM1/ |
| Boundary ID | GHA-ADM1-69750345, build date Nov 02, 2026, boundary year 2021 |
| Upstream data | OpenStreetMap (geoBoundaries `boundarySource`), source update 19 Jan 2023 |
| Licence (geoBoundaries metadata) | Creative Commons Attribution-ShareAlike 2.0; licence source https://www.openstreetmap.org/copyright |
| Source file SHA-256 | `a4e3732bc0aff7799cc1d5cd4a71799d2b69705ca2d63e95785b9627dc11e33a` |
| Downloaded and checked | 2026-12-12 |

Because the geometry derives from OpenStreetMap, it is used under OpenStreetMap's terms (ODbL), with
attribution "© OpenStreetMap contributors" and "geoBoundaries" shown on every map. Derived copies of
this file keep the same licence (share-alike).

## Processing

`node apps/web/scripts/build-ghana-regions.mjs <downloaded simplified file>`:

- refuses any source file whose SHA-256 differs from the reviewed one above;
- keeps only `iso` (ISO 3166-2, for example `GH-AH`) and `name` (the region name without "Region");
- rounds coordinates to 4 decimal places (about 11 m) and drops repeated points;
- checks that there are exactly 16 regions and sorts them by ISO code.

The 16 regions match Ghana's administrative regions since the 2018 reorganisation. The outlines are
for orientation only: they are not an authoritative legal boundary, and no incident or person is
ever placed in a region from a phone number prefix (IMPLEMENTATION.md, Mapping).

## Regional capitals used by search

`apps/web/src/lib/map/places.ts` lists each region's capital as a search alias (public
administrative facts). Choosing a capital shows its whole region; there is no point dataset, so no
place is pinpointed.
