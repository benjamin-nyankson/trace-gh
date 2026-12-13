// Builds public/data/ghana-regions.geojson from the geoBoundaries gbOpen GHA ADM1 simplified file.
// Usage: node scripts/build-ghana-regions.mjs <path-to-geoBoundaries-GHA-ADM1_simplified.geojson>
// Provenance and licence: docs/data/ghana-regions.md. The output keeps only the region name and
// ISO 3166-2 code, rounds coordinates to 4 decimal places (about 11 m) and drops repeated points.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const EXPECTED_SHA256 = 'a4e3732bc0aff7799cc1d5cd4a71799d2b69705ca2d63e95785b9627dc11e33a';
const input = process.argv[2];
if (!input) {
  console.error('Usage: node scripts/build-ghana-regions.mjs <source.geojson>');
  process.exit(1);
}
const raw = readFileSync(input);
const hash = createHash('sha256').update(raw).digest('hex');
if (hash !== EXPECTED_SHA256) {
  console.error(`Source hash ${hash} does not match the reviewed file. Review the new file first.`);
  process.exit(1);
}

const round = (n) => Math.round(n * 1e4) / 1e4;
const ring = (r) => {
  const out = [];
  for (const [x, y] of r) {
    const p = [round(x), round(y)];
    const last = out[out.length - 1];
    if (!last || last[0] !== p[0] || last[1] !== p[1]) out.push(p);
  }
  return out;
};
const geometry = (g) => {
  if (g.type === 'Polygon') return { type: 'Polygon', coordinates: g.coordinates.map(ring) };
  if (g.type === 'MultiPolygon')
    return { type: 'MultiPolygon', coordinates: g.coordinates.map((p) => p.map(ring)) };
  throw new Error(`Unexpected geometry ${g.type}`);
};

const src = JSON.parse(raw.toString('utf8'));
const features = src.features
  .map((f) => ({
    type: 'Feature',
    properties: {
      iso: f.properties.shapeISO,
      name: String(f.properties.shapeName).replace(/ Region$/, ''),
    },
    geometry: geometry(f.geometry),
  }))
  .sort((a, b) => a.properties.iso.localeCompare(b.properties.iso));
if (features.length !== 16) throw new Error(`Expected 16 regions, got ${features.length}`);

const out = fileURLToPath(new URL('../public/data/ghana-regions.geojson', import.meta.url));
writeFileSync(out, JSON.stringify({ type: 'FeatureCollection', features }) + '\n');
process.stdout.write(`Wrote ${features.length} regions to ${out}\n`);
