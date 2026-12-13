// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildPlaceIndex, type RegionCollection } from '@/lib/map/places';
import { useUiStore } from '@/stores/ui-store';
import { MapControls } from './map-controls';
import { MapLayerList } from './map-layers';
import { PlaceSearch } from './place-search';

// Tests run from apps/web (the package root).
const regions = JSON.parse(
  readFileSync(resolve(process.cwd(), 'public/data/ghana-regions.geojson'), 'utf8'),
) as RegionCollection;
const index = buildPlaceIndex(regions);

afterEach(() => {
  cleanup();
  useUiStore.setState({ mapLayers: { regions: true, roads: true }, mapBaseOffline: false });
});

describe('PlaceSearch', () => {
  it('lists matching regions and selects with the keyboard', async () => {
    const onSelect = vi.fn();
    render(<PlaceSearch index={index} onSelect={onSelect} />);
    const box = screen.getByRole('combobox', { name: 'Search places' });
    await userEvent.type(box, 'kuma');
    const list = screen.getByRole('listbox', { name: 'Matching places' });
    expect(within(list).getByRole('option', { name: /Ashanti Region/ })).toBeTruthy();
    expect(box.getAttribute('aria-expanded')).toBe('true');
    await userEvent.keyboard('{Enter}');
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: 'GH-AH' }));
    expect(box.getAttribute('aria-expanded')).toBe('false');
  });

  it('moves the active option with the arrow keys', async () => {
    render(<PlaceSearch index={index} onSelect={vi.fn()} />);
    const box = screen.getByRole('combobox', { name: 'Search places' });
    await userEvent.type(box, 'upper');
    const options = screen.getAllByRole('option');
    expect(options).toHaveLength(2);
    expect(box.getAttribute('aria-activedescendant')).toBe(options[0]?.id);
    await userEvent.keyboard('{ArrowDown}');
    expect(box.getAttribute('aria-activedescendant')).toBe(options[1]?.id);
    expect(options[1]?.getAttribute('aria-selected')).toBe('true');
  });

  it('says when nothing matches and never searches numbers', async () => {
    render(<PlaceSearch index={index} onSelect={vi.fn()} />);
    await userEvent.type(screen.getByRole('combobox', { name: 'Search places' }), '0241234567');
    expect(screen.queryAllByRole('option')).toHaveLength(0);
    expect(screen.getByText(/Search covers public places only/)).toBeTruthy();
  });

  it('is disabled until the place list has loaded', () => {
    render(<PlaceSearch index={undefined} onSelect={vi.fn()} />);
    expect(screen.getByRole('combobox', { name: 'Search places' })).toHaveProperty(
      'disabled',
      true,
    );
  });
});

describe('MapLayerList', () => {
  it('toggles regions and roads in the shared UI store', async () => {
    render(<MapLayerList />);
    const roads = screen.getByRole('checkbox', { name: 'Roads' });
    expect(roads).toHaveProperty('checked', true);
    await userEvent.click(roads);
    expect(useUiStore.getState().mapLayers.roads).toBe(false);
    await userEvent.click(screen.getByRole('checkbox', { name: 'Regions' }));
    expect(useUiStore.getState().mapLayers.regions).toBe(false);
  });

  it('keeps satellite and terrain disabled with the reason announced', () => {
    render(<MapLayerList />);
    const sat = screen.getByRole('checkbox', { name: 'Satellite' });
    expect(sat).toHaveProperty('disabled', true);
    expect(sat.getAttribute('aria-describedby')).toBeTruthy();
    expect(screen.getByText(/no free licensed satellite imagery/)).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: 'Terrain' })).toHaveProperty('disabled', true);
  });

  it('disables roads while the base map is offline', () => {
    useUiStore.setState({ mapBaseOffline: true });
    render(<MapLayerList />);
    expect(screen.getByRole('checkbox', { name: 'Roads' })).toHaveProperty('disabled', true);
    expect(screen.getByText(/while the base map is offline/)).toBeTruthy();
  });
});

describe('MapControls', () => {
  it('labels the full-screen button by state and turns the compass with the map', () => {
    const { rerender } = render(
      <MapControls
        onZoomIn={vi.fn()}
        onZoomOut={vi.fn()}
        onResetBearing={vi.fn()}
        onResetView={vi.fn()}
        onFullscreen={vi.fn()}
      />,
    );
    expect(screen.getByRole('button', { name: 'Full screen' })).toBeTruthy();
    rerender(
      <MapControls
        onZoomIn={vi.fn()}
        onZoomOut={vi.fn()}
        onResetBearing={vi.fn()}
        onResetView={vi.fn()}
        onFullscreen={vi.fn()}
        fullscreen
        bearing={90}
      />,
    );
    expect(screen.getByRole('button', { name: 'Exit full screen' })).toBeTruthy();
    const needle = screen.getByRole('button', { name: 'Reset north' }).querySelector('svg');
    expect(needle?.getAttribute('style')).toContain('rotate(-135deg)');
  });
});
