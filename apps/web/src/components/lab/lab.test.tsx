// @vitest-environment jsdom
import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SIMULATION_WATERMARK } from '@tracegh/constants';
import { initialPlayback, playbackReducer, tickIntervalMs } from '@/lib/simulation/playback';
import { TelecomLabPreview } from './telecom-lab-preview';

function devicePositions(): string[] {
  const devices = screen.getByTestId('lab-devices');
  return Array.from(devices.querySelectorAll('g[data-label]')).map(
    (g) =>
      `${g.getAttribute('data-label') ?? ''}@${g.getAttribute('data-x') ?? ''},${g.getAttribute('data-y') ?? ''}`,
  );
}

describe('playback reducer', () => {
  it('steps, clamps at the end, resets to tick 0 and validates speed', () => {
    let state = initialPlayback(3);
    state = playbackReducer(state, { type: 'step' });
    expect(state.tick).toBe(1);
    state = playbackReducer(
      playbackReducer(playbackReducer(state, { type: 'step' }), { type: 'step' }),
      { type: 'step' },
    );
    expect(state.tick).toBe(3);
    state = playbackReducer({ ...state, playing: true }, { type: 'advance' });
    expect(state).toMatchObject({ tick: 3, playing: false });
    state = playbackReducer(state, { type: 'play' });
    expect(state).toMatchObject({ tick: 0, playing: true });
    state = playbackReducer(state, { type: 'reset' });
    expect(state).toMatchObject({ tick: 0, playing: false });
    expect(playbackReducer(state, { type: 'speed', speed: 3 as never }).speed).toBe(1);
    expect(playbackReducer(state, { type: 'speed', speed: 4 }).speed).toBe(4);
    expect(tickIntervalMs(1)).toBe(500);
    expect(tickIntervalMs(4)).toBe(125);
  });
});

// Rendering every tick of an SVG in jsdom is slow when the whole workspace runs in parallel.
describe('TelecomLabPreview', { timeout: 30_000 }, () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('labels everything as synthetic', () => {
    render(<TelecomLabPreview />);
    expect(screen.getByRole('note', { name: 'Synthetic simulation' }).textContent).toContain(
      SIMULATION_WATERMARK,
    );
    expect(screen.getByTestId('lab-watermark').textContent).toContain('SIMULATION');
    const map = screen.getByTestId('lab-map');
    expect(within(map).getByText('SYNTHETIC')).toBeTruthy();
    expect(within(map).getByText(/not to any real scale/)).toBeTruthy();
    expect(
      screen.getByRole('img', {
        name: /Synthetic simulation, tick 0 of 120: 5 fictional towers and 4 fictional devices/,
      }),
    ).toBeTruthy();
  });

  it('plays, steps and resets to exactly the same run', async () => {
    const user = userEvent.setup({ advanceTimers: (ms) => vi.advanceTimersByTime(ms) });
    render(<TelecomLabPreview />);
    const start = devicePositions();

    await user.click(screen.getByRole('button', { name: 'Step' }));
    expect(screen.getByTestId('lab-tick').textContent).toContain('Tick 1 / 120');
    const afterOne = devicePositions();
    expect(afterOne).not.toEqual(start);

    await user.click(screen.getByRole('button', { name: 'Play' }));
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(screen.getByTestId('lab-tick').textContent).toContain('Tick 5 / 120');
    expect(screen.getByText('Running · 1×')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Pause' }));
    const atFive = devicePositions();

    await user.click(screen.getByRole('button', { name: 'Reset' }));
    const dialog = screen.getByRole('dialog', { name: 'Reset to tick 0?' });
    expect(dialog.textContent).toContain('seed 1042 it plays exactly the same run again');
    await user.click(within(dialog).getByRole('button', { name: 'Reset' }));
    expect(screen.getByTestId('lab-tick').textContent).toContain('Tick 0 / 120');
    expect(devicePositions()).toEqual(start);

    for (let i = 0; i < 5; i += 1) {
      await user.click(screen.getByRole('button', { name: 'Step' }));
    }
    expect(devicePositions()).toEqual(atFive);
  });

  it('shows details for the chosen fictional device', async () => {
    const user = userEvent.setup({ advanceTimers: (ms) => vi.advanceTimersByTime(ms) });
    render(<TelecomLabPreview />);
    expect(screen.getByRole('heading', { name: 'Device SIM-B' })).toBeTruthy();
    await user.selectOptions(screen.getByRole('combobox', { name: 'Fictional device' }), 'SIM-D');
    expect(screen.getByRole('heading', { name: 'Device SIM-D' })).toBeTruthy();
    expect(screen.getByText('Serving tower')).toBeTruthy();
  });
});
