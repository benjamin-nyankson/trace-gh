'use client';

import {
  CircleCheck,
  Clock,
  Flag,
  Inbox,
  Map as MapIcon,
  Plus,
  Search,
  Smartphone,
  TriangleAlert,
  Trash2,
  Users,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import type { Role } from '@tracegh/constants';
import { AppShell } from '@/components/shell/app-shell';
import { PageHeader } from '@/components/shell/page-header';
import { SharingBar } from '@/components/shell/sharing-bar';
import { MapControls } from '@/components/map/map-controls';
import { MapAttribution, MapLegend } from '@/components/map/map-legend';
import { Badge, DemoTag } from '@/components/ui/badge';
import { Banner } from '@/components/ui/banner';
import { BarList } from '@/components/ui/bar-list';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, Inset, KeyValueList } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogClose, DialogContent, DialogTrigger } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { KpiCard } from '@/components/ui/kpi-card';
import { PasswordInput } from '@/components/ui/password-input';
import { Segmented } from '@/components/ui/segmented';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { Table, TBody, Td, Th, THead, Tr } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

const TOKENS = [
  'bg',
  'sidebar',
  'surface',
  'inset',
  'border',
  'border-strong',
  'primary',
  'primary-fg',
  'accent',
  'accent-fg',
  'warning',
  'danger',
  'danger-fill',
  'text',
  'muted',
  'sim',
] as const;

type ShareDemo = 'off' | 'on' | 'offline';

/**
 * Living reference for the Phase 4 design system. Every figure here is synthetic and labelled.
 * It is the place to check tokens, components, keyboard behaviour, layouts and both themes.
 */
export function DesignSystemReference(): ReactNode {
  const [role, setRole] = useState<Role>('ADMIN');
  const [share, setShare] = useState<ShareDemo>('on');
  const [period, setPeriod] = useState<'7' | '14' | '30'>('14');

  return (
    <AppShell
      role={role}
      sidebarFooter={
        <>
          <div>
            Data: <b className="font-medium text-text">NCA numbering plan (Nov 2021)</b>
          </div>
          <div>Times shown in GMT (Africa/Accra)</div>
        </>
      }
      banner={
        share === 'off' ? undefined : (
          <SharingBar
            share={{
              viewerName: 'Ama',
              remaining: '52 min left',
              deviceName: 'Galaxy A14',
              scope: 'Live + history',
            }}
            offline={share === 'offline'}
            onStop={() => {
              setShare('off');
            }}
          />
        )
      }
    >
      <PageHeader
        title="Design system"
        description="Tokens, components and layout from the approved designs. All figures on this page are synthetic."
        unreadNotifications={3}
        tools={
          <>
            <Segmented
              label="Sidebar role"
              value={role}
              onValueChange={setRole}
              options={[
                { value: 'USER', label: 'User' },
                { value: 'MODERATOR', label: 'Moderator' },
                { value: 'ADMIN', label: 'Admin' },
              ]}
            />
            <Segmented
              label="Sharing bar"
              value={share}
              onValueChange={setShare}
              options={[
                { value: 'on', label: 'Sharing' },
                { value: 'offline', label: 'Offline' },
                { value: 'off', label: 'None' },
              ]}
            />
          </>
        }
      />

      <Section
        title="Colour tokens"
        description="Switch the theme with the sun/moon button; the choice is remembered."
      >
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-8">
          {TOKENS.map((t) => (
            <li key={t} className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className="size-7 shrink-0 rounded-md border border-border"
                style={{ background: `var(--${t})` }}
              />
              <code className="font-mono text-sm">{t}</code>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Typography" description="Inter, compact scale.">
        <div className="grid gap-1">
          <p className="text-2xl font-semibold">Auth title 22/30</p>
          <p className="text-xl font-semibold">Page title 20/28</p>
          <p className="text-md font-semibold">Panel title 14/20</p>
          <p className="text-base">Body 13/19: reports are allegations, not proof.</p>
          <p className="text-sm text-muted">Small 12/17: secondary text and hints</p>
          <p className="text-kpi font-semibold tracking-tight">3,917</p>
        </div>
      </Section>

      <div className="grid gap-3 xl:grid-cols-2">
        <Section title="Buttons">
          <div className="flex flex-wrap gap-2">
            <Button variant="primary">
              <Search aria-hidden="true" />
              Look up
            </Button>
            <Button>Secondary</Button>
            <Button variant="ghost">Ghost</Button>
            <Button variant="danger">
              <Trash2 aria-hidden="true" />
              Delete
            </Button>
            <Button variant="link">Link</Button>
            <Button disabled>Disabled</Button>
            <Button size="icon" aria-label="Add">
              <Plus aria-hidden="true" />
            </Button>
            <Button size="sm">Small</Button>
          </div>
        </Section>

        <Section title="Badges" description="Colour always comes with text and an icon.">
          <div className="flex flex-wrap gap-2">
            <Badge tone="ok">
              <CircleCheck aria-hidden="true" />
              Approved
            </Badge>
            <Badge tone="info">
              <Clock aria-hidden="true" />
              Pending
            </Badge>
            <Badge tone="warn">
              <Flag aria-hidden="true" />
              Limited reports
            </Badge>
            <Badge tone="warn">
              <TriangleAlert aria-hidden="true" />
              Multiple moderated reports
            </Badge>
            <Badge tone="neutral">No approved reports</Badge>
            <Badge tone="error">Failure</Badge>
            <Badge tone="synthetic">Synthetic</Badge>
            <DemoTag />
          </div>
        </Section>
      </div>

      <div className="grid gap-3 xl:grid-cols-2">
        <Section title="Form fields">
          <form
            className="grid gap-3"
            onSubmit={(e) => {
              e.preventDefault();
            }}
          >
            <Field label="Email" hint="We never show your email to people you share with.">
              <Input type="email" autoComplete="email" placeholder="you@example.com" />
            </Field>
            <Field label="Phone number" error="Enter a Ghana number, for example 024 123 4567.">
              <Input inputMode="tel" defaultValue="12345" />
            </Field>
            <Field label="Password" hint="12 to 128 characters.">
              <PasswordInput autoComplete="new-password" />
            </Field>
            <Field label="Category">
              <Select defaultValue="momo">
                <option value="momo">Mobile money scam</option>
                <option value="impersonation">Impersonation</option>
                <option value="other">Other</option>
              </Select>
            </Field>
            <Field label="What happened" optional>
              <Textarea placeholder="No names, other numbers or account numbers." />
            </Field>
            <Checkbox
              label="Keep a trail for 7 days"
              description="Only you can see it after the session ends."
            />
            <Switch
              label="Report reviewed"
              description="Tell me when a moderator reviews my report."
              defaultChecked
            />
            <Switch
              label="New sign-ins"
              description="Always on, so you can spot a sign-in that wasn't you."
              checked
              disabled
            />
          </form>
        </Section>

        <div className="grid content-start gap-3">
          <Section title="Banners">
            <div className="grid gap-2">
              <Banner tone="info" title="No reports doesn't mean safe">
                Reports are allegations, not proof.
              </Banner>
              <Banner tone="ok">Profile saved.</Banner>
              <Banner
                tone="warn"
                title="You're offline"
                action={
                  <Button size="sm" onClick={() => undefined}>
                    Retry now
                  </Button>
                }
              >
                Showing what was loaded at 14:02. Your location isn&apos;t being sent.
              </Banner>
              <Banner tone="error" title="Couldn't load the totals">
                Request ID req_3b91d07e
              </Banner>
            </div>
          </Section>

          <Section
            title="Dialog"
            description="Focus stays inside; Escape closes; focus returns to the button."
          >
            <Dialog>
              <DialogTrigger asChild>
                <Button variant="danger">
                  <Trash2 aria-hidden="true" />
                  Delete this trail…
                </Button>
              </DialogTrigger>
              <DialogContent
                icon={<TriangleAlert aria-hidden="true" className="size-4.5 text-danger" />}
                title="Delete this trail?"
                description="All 38 points from this session are deleted permanently. This can't be undone."
                footer={
                  <>
                    <DialogClose asChild>
                      <Button>Cancel</Button>
                    </DialogClose>
                    <DialogClose asChild>
                      <Button variant="danger">Delete trail</Button>
                    </DialogClose>
                  </>
                }
              />
            </Dialog>
          </Section>

          <Section title="Tabs and period switch">
            <Tabs defaultValue="reports">
              <TabsList aria-label="Queue">
                <TabsTrigger value="reports">Reports (27)</TabsTrigger>
                <TabsTrigger value="disputes">Disputes (4)</TabsTrigger>
              </TabsList>
              <TabsContent value="reports">
                <Segmented
                  label="Period"
                  value={period}
                  onValueChange={setPeriod}
                  options={[
                    { value: '7', label: '7 days' },
                    { value: '14', label: '14 days' },
                    { value: '30', label: '30 days' },
                  ]}
                />
              </TabsContent>
              <TabsContent value="disputes">
                <p className="text-muted">4 open disputes (synthetic).</p>
              </TabsContent>
            </Tabs>
          </Section>
        </div>
      </div>

      <div>
        <h2 className="mb-2 text-md font-semibold">KPI cards</h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          <KpiCard label="Registered users" value="1,284" icon={Users} demo />
          <KpiCard label="Lookups today" value="3,917" icon={Search} demo />
          <KpiCard
            label="Reports pending"
            value="27"
            icon={Flag}
            demo
            note="5 older than 3 days"
            noteTone="warn"
          />
          <KpiCard label="Enrolled devices" value="1,903" icon={Smartphone} demo />
          <KpiCard label="Saved history items" value="12" demo />
          <KpiCard label="Open disputes" value="—" note="Couldn't load" />
        </div>
      </div>

      <div className="grid gap-3 xl:grid-cols-3">
        <Section
          title="Bar list"
          description="Words instead of counts where counts must stay hidden."
        >
          <BarList
            label="What the reports describe"
            items={[
              {
                key: 'momo',
                label: 'Mobile money scam',
                value: 3,
                display: 'Most',
                tone: 'warning',
              },
              { key: 'imp', label: 'Impersonation', value: 2, display: 'Some', tone: 'warning' },
              {
                key: 'prize',
                label: 'Fake prize or lottery',
                value: 1,
                display: 'Few',
                tone: 'warning',
              },
            ]}
          />
        </Section>

        <Section title="Key-value list">
          <KeyValueList
            items={[
              { key: 'n', label: 'Number', value: '+233 54 *** **06' },
              { key: 'a', label: 'Original allocation', value: 'MTN (historical name)' },
              { key: 'd', label: 'Dataset', value: 'NCA-NNP-2021-11' },
            ]}
          />
        </Section>

        <Section title="Loading and empty">
          <div role="status" aria-busy="true" aria-label="Loading example" className="grid gap-2">
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-16 w-full" />
          </div>
          <EmptyState icon={Inbox} title="No notifications yet" className="py-4">
            Invitations, sign-ins and report reviews appear here.
          </EmptyState>
        </Section>
      </div>

      <Section title="Table">
        <Table caption="Audit events (synthetic)">
          <THead>
            <Tr>
              <Th>Time</Th>
              <Th>Actor</Th>
              <Th>Action</Th>
              <Th>Outcome</Th>
              <Th>Request</Th>
            </Tr>
          </THead>
          <TBody>
            <Tr>
              <Td className="whitespace-nowrap">14:02:11</Td>
              <Td>
                <code className="font-mono text-sm">usr_…3f9a</code>{' '}
                <span className="text-muted">Admin</span>
              </Td>
              <Td>
                Sign-in <code className="font-mono text-sm text-muted">AUTH_LOGIN</code>
              </Td>
              <Td>
                <Badge tone="ok">Success</Badge>
              </Td>
              <Td>
                <code className="font-mono text-sm">req_8f2c41a9</code>
              </Td>
            </Tr>
            <Tr>
              <Td className="whitespace-nowrap">13:58:40</Td>
              <Td className="text-muted">No account</Td>
              <Td>
                Sign-in <code className="font-mono text-sm text-muted">AUTH_LOGIN</code>
              </Td>
              <Td>
                <Badge tone="error">Failure</Badge>
              </Td>
              <Td>
                <code className="font-mono text-sm">req_3b91d07e</code>
              </Td>
            </Tr>
          </TBody>
        </Table>
      </Section>

      <Section
        title="Map controls"
        description="The map itself (MapLibre) arrives in Phase 5. Controls and legend are ready."
      >
        <div className="relative min-h-80 overflow-hidden rounded-lg border border-border bg-inset">
          <MapControls
            onZoomIn={noop}
            onZoomOut={noop}
            onResetBearing={noop}
            onResetView={noop}
            onFullscreen={noop}
          />
          <div className="absolute inset-0 grid place-items-center text-muted">
            <span className="flex items-center gap-2">
              <MapIcon aria-hidden="true" className="size-4" />
              Map area
            </span>
          </div>
          <MapLegend
            items={[
              { key: 'you', label: 'Your device', swatch: <Dot className="bg-accent-fg" /> },
              {
                key: 'shared',
                label: 'Shared with you',
                swatch: <Dot className="bg-primary-fg" />,
              },
              {
                key: 'stale',
                label: 'Not live (stale)',
                swatch: <Dot className="border-2 border-dashed border-muted" />,
              },
            ]}
          />
          <MapAttribution>Boundaries: geoBoundaries (CC BY-SA 2.0)</MapAttribution>
        </div>
        <Inset className="mt-3 text-sm text-muted">
          Satellite and Terrain stay disabled: no free licensed imagery is configured.
        </Inset>
      </Section>
    </AppShell>
  );
}

function noop(): void {
  // Demo only.
}

function Dot({ className }: { className: string }): ReactNode {
  return (
    <span aria-hidden="true" className={`inline-block size-3 shrink-0 rounded-full ${className}`} />
  );
}

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}): ReactNode {
  return (
    <Card>
      <CardHeader title={title} description={description} />
      {children}
    </Card>
  );
}
