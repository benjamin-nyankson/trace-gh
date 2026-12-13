'use client';

import { Pause, Play, RotateCcw, StepForward } from 'lucide-react';
import type { ReactNode } from 'react';
import { SIMULATION_SPEEDS, type SimulationSpeed } from '@tracegh/constants';
import { Button } from '@/components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogTrigger } from '@/components/ui/dialog';
import { Segmented } from '@/components/ui/segmented';
import type { PlaybackAction, PlaybackState } from '@/lib/simulation/playback';

const SPEED_OPTIONS = SIMULATION_SPEEDS.map((speed) => ({
  value: String(speed) as `${SimulationSpeed}`,
  label: `${String(speed)}×`,
}));

/** Play/Pause, Step, speed, Reset (confirmed) and the tick counter with progress. */
export function LabControls({
  state,
  dispatch,
  scenarioName,
  seed,
}: {
  state: PlaybackState;
  dispatch: (action: PlaybackAction) => void;
  scenarioName: string;
  seed: number;
}): ReactNode {
  const percent = state.ticks === 0 ? 0 : Math.round((state.tick / state.ticks) * 100);
  return (
    <div className="flex flex-wrap items-center gap-2">
      {state.playing ? (
        <Button
          variant="primary"
          onClick={() => {
            dispatch({ type: 'pause' });
          }}
        >
          <Pause aria-hidden="true" />
          Pause
        </Button>
      ) : (
        <Button
          variant="primary"
          onClick={() => {
            dispatch({ type: 'play' });
          }}
        >
          <Play aria-hidden="true" />
          Play
        </Button>
      )}
      <Button
        onClick={() => {
          dispatch({ type: 'step' });
        }}
        disabled={state.tick >= state.ticks}
      >
        <StepForward aria-hidden="true" />
        Step
      </Button>
      <Segmented
        label="Playback speed"
        options={SPEED_OPTIONS}
        value={String(state.speed) as `${SimulationSpeed}`}
        onValueChange={(value) => {
          dispatch({ type: 'speed', speed: Number(value) as SimulationSpeed });
        }}
      />
      <Dialog>
        <DialogTrigger asChild>
          <Button disabled={state.tick === 0 && !state.playing}>
            <RotateCcw aria-hidden="true" />
            Reset
          </Button>
        </DialogTrigger>
        <DialogContent
          title="Reset to tick 0?"
          description={`"${scenarioName}" goes back to the start. With seed ${String(seed)} it plays exactly the same run again. Your scenario settings are kept.`}
          footer={
            <>
              <DialogClose asChild>
                <Button>Cancel</Button>
              </DialogClose>
              <DialogClose asChild>
                <Button
                  variant="primary"
                  onClick={() => {
                    dispatch({ type: 'reset' });
                  }}
                >
                  Reset
                </Button>
              </DialogClose>
            </>
          }
        />
      </Dialog>
      <div className="ml-auto flex min-w-40 items-center gap-2 text-sm">
        <span aria-live="polite" data-testid="lab-tick" className="tabular-nums">
          Tick {state.tick} / {state.ticks}
        </span>
        <span
          role="progressbar"
          aria-label="Run progress"
          aria-valuemin={0}
          aria-valuemax={state.ticks}
          aria-valuenow={state.tick}
          className="block h-1.5 w-24 overflow-hidden rounded-full bg-inset"
        >
          <b className="block h-full bg-sim" style={{ width: `${String(percent)}%` }} />
        </span>
      </div>
    </div>
  );
}
