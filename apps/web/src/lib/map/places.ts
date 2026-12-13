import bbox from '@turf/bbox';
import type { Feature, FeatureCollection, MultiPolygon, Polygon } from 'geojson';
import type { Bounds } from './config';

export interface RegionProperties {
  /** ISO 3166-2 code, for example GH-AH. */
  iso: string;
  /** Region name without the word "Region", for example "Ashanti". */
  name: string;
}
export type RegionFeature = Feature<Polygon | MultiPolygon, RegionProperties>;
export type RegionCollection = FeatureCollection<Polygon | MultiPolygon, RegionProperties>;

/**
 * Regional capitals (public administrative facts). Search uses them only as aliases: choosing one
 * shows its whole region. There is no point dataset, so no place is pinpointed.
 */
export const REGIONAL_CAPITALS: Readonly<Record<string, string>> = {
  'GH-AA': 'Accra',
  'GH-AF': 'Goaso',
  'GH-AH': 'Kumasi',
  'GH-BE': 'Techiman',
  'GH-BO': 'Sunyani',
  'GH-CP': 'Cape Coast',
  'GH-EP': 'Koforidua',
  'GH-NE': 'Nalerigu',
  'GH-NP': 'Tamale',
  'GH-OT': 'Dambai',
  'GH-SV': 'Damongo',
  'GH-TV': 'Ho',
  'GH-UE': 'Bolgatanga',
  'GH-UW': 'Wa',
  'GH-WN': 'Sefwi Wiawso',
  'GH-WP': 'Sekondi-Takoradi',
};

export interface Place {
  id: string;
  /** "Ashanti Region" */
  label: string;
  /** "Regional capital: Kumasi" */
  detail: string;
  bounds: Bounds;
}

interface IndexedPlace extends Place {
  terms: string[];
}

export type PlaceIndex = readonly IndexedPlace[];

export function normalise(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function buildPlaceIndex(regions: RegionCollection): PlaceIndex {
  return regions.features
    .map((f) => {
      const { iso, name } = f.properties;
      const capital = REGIONAL_CAPITALS[iso];
      const [w, s, e, n] = bbox(f);
      return {
        id: iso,
        label: `${name} Region`,
        detail: capital ? `Regional capital: ${capital}` : 'Region',
        bounds: [w, s, e, n] as Bounds,
        terms: [normalise(name), ...(capital ? [normalise(capital)] : [])],
      };
    })
    .sort((a, b) => a.label.localeCompare(b.label));
}

/**
 * Public places only: Ghana's 16 regions and their capitals, searched locally. Nothing is sent to a
 * geocoding service, and phone numbers or personal details are never searchable.
 */
export function searchPlaces(index: PlaceIndex, query: string, limit = 8): Place[] {
  const q = normalise(query).replace(/ region$/, '');
  if (q.length === 0) return [];
  const scored: { place: IndexedPlace; score: number }[] = [];
  for (const place of index) {
    let score = 0;
    for (const term of place.terms) {
      if (term === q) score = Math.max(score, 3);
      else if (term.startsWith(q)) score = Math.max(score, 2);
      else if (term.includes(q)) score = Math.max(score, 1);
    }
    if (score > 0) scored.push({ place, score });
  }
  return scored
    .sort((a, b) => b.score - a.score || a.place.label.localeCompare(b.place.label))
    .slice(0, limit)
    .map(({ place: { id, label, detail, bounds } }) => ({ id, label, detail, bounds }));
}
