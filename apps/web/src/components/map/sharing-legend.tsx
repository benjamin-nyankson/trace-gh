import type { LegendItem } from './map-legend';

/** Legend for maps of authorised shared locations (Overview, Live Tracking). */
export const SHARING_LEGEND: readonly LegendItem[] = [
  {
    key: 'mine',
    label: 'My device (sharing)',
    swatch: (
      <span aria-hidden="true" className="inline-block size-2.5 rounded-full bg-primary-fg" />
    ),
  },
  {
    key: 'shared',
    label: 'Shared with me',
    swatch: <span aria-hidden="true" className="inline-block size-2.5 rounded-full bg-accent-fg" />,
  },
  {
    key: 'stale',
    label: 'Stale (not live)',
    swatch: <span aria-hidden="true" className="inline-block size-2.5 rounded-full bg-muted" />,
  },
  {
    key: 'accuracy',
    label: 'Accuracy circle',
    swatch: (
      <span
        aria-hidden="true"
        className="inline-block size-3 rounded-full border border-dashed border-muted"
      />
    ),
  },
];
