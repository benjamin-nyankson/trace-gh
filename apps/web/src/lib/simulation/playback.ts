'use client';

import {
  SIMULATION_SPEEDS,
  SIMULATION_TICKS_PER_SECOND,
  type SimulationSpeed,
} from '@tracegh/constants';
import { useEffect, useReducer } from 'react';

export interface PlaybackState {
  tick: number;
  ticks: number;
  playing: boolean;
  speed: SimulationSpeed;
}

export type PlaybackAction =
  | { type: 'play' }
  | { type: 'pause' }
  | { type: 'step' }
  | { type: 'advance' }
  | { type: 'reset' }
  | { type: 'speed'; speed: SimulationSpeed }
  | { type: 'load'; ticks: number };

export function initialPlayback(ticks: number): PlaybackState {
  return { tick: 0, ticks, playing: false, speed: 1 };
}

/**
 * Pure playback rules. Ticks only ever move forward one at a time, so the frame shown at a
 * tick is always the frame the engine computes for it: reset replays exactly the same run.
 */
export function playbackReducer(state: PlaybackState, action: PlaybackAction): PlaybackState {
  switch (action.type) {
    case 'play':
      return state.tick >= state.ticks
        ? { ...state, tick: 0, playing: true }
        : { ...state, playing: true };
    case 'pause':
      return { ...state, playing: false };
    case 'step':
      return { ...state, playing: false, tick: Math.min(state.ticks, state.tick + 1) };
    case 'advance': {
      const tick = Math.min(state.ticks, state.tick + 1);
      return { ...state, tick, playing: state.playing && tick < state.ticks };
    }
    case 'reset':
      return { ...state, tick: 0, playing: false };
    case 'speed':
      return SIMULATION_SPEEDS.includes(action.speed) ? { ...state, speed: action.speed } : state;
    case 'load':
      return initialPlayback(action.ticks);
  }
}

export function tickIntervalMs(speed: SimulationSpeed): number {
  return 1000 / (SIMULATION_TICKS_PER_SECOND * speed);
}

/** Playback with a timer while playing. The timer only dispatches; it never computes frames. */
export function useSimulationPlayback(
  ticks: number,
): [PlaybackState, (action: PlaybackAction) => void] {
  const [state, dispatch] = useReducer(playbackReducer, ticks, initialPlayback);
  useEffect(() => {
    dispatch({ type: 'load', ticks });
  }, [ticks]);
  useEffect(() => {
    if (!state.playing) return undefined;
    const id = window.setInterval(() => {
      dispatch({ type: 'advance' });
    }, tickIntervalMs(state.speed));
    return () => {
      window.clearInterval(id);
    };
  }, [state.playing, state.speed]);
  return [state, dispatch];
}
