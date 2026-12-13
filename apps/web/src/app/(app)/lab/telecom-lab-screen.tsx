'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  SIMULATION_LIMITS,
  SIMULATION_TEMPLATES,
  type SimulationTemplate,
} from '@tracegh/constants';
import type { SimulationListMeta, SimulationScenarioSummaryDto } from '@tracegh/types';
import { isSafeScenarioName, scenarioShape } from '@tracegh/validators';
import { FlaskConical, Plus, Trash2 } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { SimulationBanner } from '@/components/lab/simulation-banner';
import { TelecomLabPreview } from '@/components/lab/telecom-lab-preview';
import { PageHeader } from '@/components/shell/page-header';
import { PanelError } from '@/components/states/error-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { Dialog, DialogClose, DialogContent } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { api, apiData } from '@/lib/api/client';
import { keys } from '@/lib/api/keys';
import { cn } from '@/lib/cn';

const TEMPLATE_CODES = Object.keys(SIMULATION_TEMPLATES) as SimulationTemplate[];

/** Approved screen 19. Everything here is fictional: no numbers, places or real networks. */
export function TelecomLabScreen(): ReactNode {
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState<SimulationScenarioSummaryDto | null>(null);
  const scenarios = useQuery({
    queryKey: keys.scenarios(),
    queryFn: ({ signal }) =>
      api<SimulationScenarioSummaryDto[], SimulationListMeta>('/simulation/scenarios', { signal }),
  });
  const list = scenarios.data?.data ?? [];
  const remaining = scenarios.data?.meta?.remaining ?? SIMULATION_LIMITS.maxScenariosPerUser;
  const selected = list.find((s) => s.id === selectedId) ?? list[0] ?? null;
  const remove = useMutation({
    mutationFn: (id: string) =>
      api(`/simulation/scenarios/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    onSuccess: () => {
      setDeleting(null);
      void queryClient.invalidateQueries({ queryKey: keys.scenarios() });
    },
  });

  return (
    <div className="grid gap-4">
      <PageHeader
        title="Telecom Lab"
        description="A sandbox that shows, with made-up towers and devices, why network positioning is approximate."
        tools={
          list.length > 0 ? (
            <Button
              variant="primary"
              className="page-tool"
              disabled={remaining === 0}
              onClick={() => {
                setCreating(true);
              }}
            >
              <Plus aria-hidden="true" /> New scenario
            </Button>
          ) : null
        }
      />
      {scenarios.isPending ? (
        <>
          <SimulationBanner />
          <Skeleton className="h-[480px]" aria-label="Loading scenario" />
        </>
      ) : scenarios.isError ? (
        <PanelError
          error={scenarios.error}
          title="Couldn't load your scenarios."
          onRetry={() => void scenarios.refetch()}
        />
      ) : !selected ? (
        <>
          <SimulationBanner />
          <Card>
            <EmptyState icon={FlaskConical} title="No scenarios yet">
              Pick a template to generate fictional towers and devices. The same seed always plays
              exactly the same run.
            </EmptyState>
            <CreateForm onCreated={setSelectedId} />
          </Card>
        </>
      ) : (
        <>
          <TelecomLabPreview
            key={selected.id}
            name={selected.name}
            shape={scenarioShape({
              name: selected.name,
              template: selected.template,
              seed: selected.seed,
              towerCount: selected.towerCount,
              deviceCount: selected.deviceCount,
              ticks: selected.ticks,
            })}
          />
          <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_320px]">
            <Card>
              <CardHeader
                title="My scenarios"
                description={`At most ${String(SIMULATION_LIMITS.maxScenariosPerUser)} scenarios, each with up to ${String(SIMULATION_LIMITS.maxTowers)} towers and ${String(SIMULATION_LIMITS.maxDevices)} devices. ${String(remaining)} left.`}
              />
              <ul className="grid gap-2">
                {list.map((s) => (
                  <li
                    key={s.id}
                    className={cn(
                      'flex flex-wrap items-center gap-2 rounded-md border border-border bg-inset p-3',
                      selected.id === s.id && 'border-sim',
                    )}
                  >
                    <button
                      type="button"
                      className="min-w-0 flex-1 text-left"
                      aria-pressed={selected.id === s.id}
                      onClick={() => {
                        setSelectedId(s.id);
                      }}
                    >
                      <b className="block">{s.name}</b>
                      <span className="text-sm text-muted">
                        {SIMULATION_TEMPLATES[s.template].label} · seed {s.seed} · {s.towerCount}{' '}
                        towers · {s.deviceCount} devices
                      </span>
                    </button>
                    <Badge tone="synthetic">SYNTHETIC</Badge>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label={`Delete ${s.name}`}
                      onClick={() => {
                        setDeleting(s);
                      }}
                    >
                      <Trash2 aria-hidden="true" />
                    </Button>
                  </li>
                ))}
              </ul>
            </Card>
            <Card>
              <CardHeader title="What this lab is" />
              <ul className="grid list-disc gap-1.5 pl-5 text-sm">
                <li>
                  It&apos;s all made up: fictional towers and devices on a grid with no real scale.
                </li>
                <li>
                  It doesn&apos;t accept phone numbers, and names that look like one are refused.
                </li>
                <li>It&apos;s kept apart from your real data and sends nothing to any network.</li>
                <li>Reset replays exactly the same run.</li>
              </ul>
            </Card>
          </div>
        </>
      )}
      <Dialog open={creating} onOpenChange={setCreating}>
        <DialogContent
          className="max-w-[560px]"
          title="New scenario"
          description="Fictional towers and devices, generated from a template and a seed."
        >
          <CreateForm
            onCreated={(id) => {
              setSelectedId(id);
              setCreating(false);
            }}
          />
        </DialogContent>
      </Dialog>
      {deleting ? (
        <Dialog
          open
          onOpenChange={(o) => {
            if (!o) setDeleting(null);
          }}
        >
          <DialogContent
            title={`Delete ${deleting.name}?`}
            description="The scenario is removed. You can generate the same run again from its template and seed."
            footer={
              <>
                <DialogClose asChild>
                  <Button>Cancel</Button>
                </DialogClose>
                <Button
                  variant="danger"
                  disabled={remove.isPending}
                  onClick={() => {
                    remove.mutate(deleting.id);
                  }}
                >
                  Delete scenario
                </Button>
              </>
            }
          >
            {remove.isError ? (
              <PanelError error={remove.error} title="Couldn't delete the scenario." />
            ) : null}
          </DialogContent>
        </Dialog>
      ) : null}
    </div>
  );
}

function CreateForm({ onCreated }: { onCreated: (id: string) => void }): ReactNode {
  const queryClient = useQueryClient();
  const [template, setTemplate] = useState<SimulationTemplate>('DENSE_URBAN');
  const [name, setName] = useState('');
  const [seed, setSeed] = useState('1042');
  const [tried, setTried] = useState(false);
  const create = useMutation({
    mutationFn: () =>
      apiData<SimulationScenarioSummaryDto>('/simulation/scenarios', {
        method: 'POST',
        body: { name: name.trim(), template, seed: Number(seed) },
      }),
    onSuccess: (s) => {
      void queryClient.invalidateQueries({ queryKey: keys.scenarios() });
      onCreated(s.id);
    },
  });
  const nameError =
    tried && !isSafeScenarioName(name.trim())
      ? /\d{7,}|\d[\d\s-]{8,}\d/.test(name)
        ? 'The lab never uses real numbers. Choose a name without a phone number.'
        : 'Use letters, numbers and spaces only.'
      : undefined;
  const seedNumber = Number(seed);
  const seedError =
    tried &&
    !(Number.isInteger(seedNumber) && seedNumber >= 0 && seedNumber <= SIMULATION_LIMITS.seedMax)
      ? `Use a whole number from 0 to ${String(SIMULATION_LIMITS.seedMax)}.`
      : undefined;
  return (
    <form
      noValidate
      className="grid gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        setTried(true);
        if (isSafeScenarioName(name.trim()) && !seedError && Number.isInteger(seedNumber))
          create.mutate();
      }}
    >
      <fieldset className="grid gap-2">
        <legend className="mb-1.5 text-sm font-semibold">Template</legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {TEMPLATE_CODES.map((code) => (
            <label
              key={code}
              className="flex cursor-pointer items-start gap-2.5 rounded-md border border-border bg-inset p-3 has-checked:border-sim has-focus-visible:outline-2 has-focus-visible:outline-accent-fg"
            >
              <input
                type="radio"
                name="template"
                className="mt-0.5 size-4 accent-primary"
                checked={template === code}
                onChange={() => {
                  setTemplate(code);
                }}
              />
              <span>
                <b className="block">{SIMULATION_TEMPLATES[code].label}</b>
                <span className="text-sm text-muted">{SIMULATION_TEMPLATES[code].description}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_140px]">
        <Field
          label="Name"
          hint={`Up to ${String(SIMULATION_LIMITS.nameMaxLength)} letters, numbers and spaces.`}
          error={nameError}
        >
          <Input
            value={name}
            maxLength={SIMULATION_LIMITS.nameMaxLength}
            placeholder="Dense urban grid"
            onChange={(e) => {
              setName(e.target.value);
            }}
          />
        </Field>
        <Field label="Seed" error={seedError}>
          <Input
            inputMode="numeric"
            value={seed}
            onChange={(e) => {
              setSeed(e.target.value.replace(/\D/g, ''));
            }}
          />
        </Field>
      </div>
      {create.isError ? (
        <PanelError error={create.error} title="Couldn't create the scenario." />
      ) : null}
      <div>
        <Button type="submit" variant="primary" disabled={create.isPending}>
          {create.isPending ? 'Generating…' : 'Create scenario'}
        </Button>
      </div>
    </form>
  );
}
