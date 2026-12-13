'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ACCOUNT_DELETION_CONFIRMATION, ACCOUNT_LIMITS } from '@tracegh/constants';
import type {
  AuthSessionDto,
  LookupHistoryItemDto,
  UserPreferencesDto,
  UserProfileDto,
} from '@tracegh/types';
import {
  BadgeCheck,
  Download,
  KeyRound,
  LogOut,
  Monitor,
  Trash2,
  TriangleAlert,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, useSyncExternalStore, type ReactNode } from 'react';
import { PageHeader } from '@/components/shell/page-header';
import { PanelError } from '@/components/states/error-state';
import { Badge } from '@/components/ui/badge';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, Inset } from '@/components/ui/card';
import { Dialog, DialogClose, DialogContent } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { PasswordInput } from '@/components/ui/password-input';
import { Segmented } from '@/components/ui/segmented';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { ApiRequestError, api, apiData } from '@/lib/api/client';
import { keys } from '@/lib/api/keys';
import { useProfile } from '@/lib/auth/signed-in';
import { formatDateTime, formatDate, TIME_ZONE } from '@/lib/format';
import { applyThemePreference, readThemePreference, type ThemePreference } from '@/lib/theme';

function subscribeTheme(onChange: () => void): () => void {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  return () => {
    observer.disconnect();
  };
}

/** Approved screen 18. */
export function SettingsScreen(): ReactNode {
  const profile = useProfile();
  const [notice, setNotice] = useState<string | null>(null);
  return (
    <div className="grid gap-4">
      <PageHeader
        title="Settings"
        description="Your profile, appearance, privacy, sign-ins and data."
      />
      {notice ? (
        <Banner tone="ok" role="status">
          {notice}
        </Banner>
      ) : null}
      <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="grid gap-3">
          <ProfileCard profile={profile} onSaved={setNotice} />
          <AppearanceCard />
          <PrivacyCard preferences={profile.preferences} />
          <NotificationsCard preferences={profile.preferences} />
          <SessionsCard onNotice={setNotice} />
          <DataCard profile={profile} />
        </div>
        <Card>
          <CardHeader title="How long things are kept" />
          <dl className="grid gap-2 text-sm">
            <Keep label="Location trails" value="7 days, if you chose to keep them" />
            <Keep label="Lookup history" value="7 days, if turned on" />
            <Keep label="Notifications" value="30 days" />
            <Keep label="Sign-in sessions" value="7 days without use" />
            <Keep label="Not-approved report text" value="30 days" />
          </dl>
        </Card>
      </div>
    </div>
  );
}

function Keep({ label, value }: { label: string; value: string }): ReactNode {
  return (
    <div className="flex justify-between gap-3 border-b border-border pb-2 last:border-b-0">
      <dt className="text-muted">{label}</dt>
      <dd className="text-right font-semibold">{value}</dd>
    </div>
  );
}

function useUpdateProfile() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: Partial<UserPreferencesDto> & { displayName?: string }) =>
      apiData<UserProfileDto>('/me', { method: 'PATCH', body }),
    onSuccess: (data) => {
      queryClient.setQueryData(keys.me(), data);
    },
  });
}

function ProfileCard({
  profile,
  onSaved,
}: {
  profile: UserProfileDto;
  onSaved: (msg: string) => void;
}): ReactNode {
  const update = useUpdateProfile();
  const [name, setName] = useState(profile.displayName);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const trimmed = name.trim();
  const invalid = trimmed.length === 0 ? 'Enter a display name.' : null;
  const google = profile.linkedProviders.includes('GOOGLE');
  return (
    <Card>
      <CardHeader
        title="Profile"
        description="Your display name is shown to people you share your location with."
      />
      <form
        noValidate
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (invalid) return;
          update.mutate(
            { displayName: trimmed },
            {
              onSuccess: () => {
                onSaved(
                  'Profile saved. Your new display name shows to viewers from your next share.',
                );
              },
            },
          );
        }}
      >
        <Field
          label="Display name"
          hint={`Up to ${String(ACCOUNT_LIMITS.displayNameMaxLength)} characters.`}
          error={invalid ?? undefined}
        >
          <Input
            value={name}
            maxLength={ACCOUNT_LIMITS.displayNameMaxLength}
            autoComplete="nickname"
            onChange={(e) => {
              setName(e.target.value);
            }}
          />
        </Field>
        <Inset className="grid gap-3 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <span className="w-24 text-muted">Email</span>
            <b className="min-w-0 break-all">{profile.email}</b>
            {profile.verifiedAt ? (
              <Badge tone="ok">
                <BadgeCheck aria-hidden="true" />
                Verified
              </Badge>
            ) : (
              <Badge tone="warn">Not verified</Badge>
            )}
            <span className="w-full text-muted">Email can&apos;t be changed in this version.</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="w-24 text-muted">Password</span>
            {profile.hasPassword ? (
              <>
                <Button
                  size="sm"
                  type="button"
                  onClick={() => {
                    setPasswordOpen(true);
                  }}
                >
                  <KeyRound aria-hidden="true" />
                  Change password
                </Button>
                <span className="w-full text-muted">
                  Changing it signs out your other sessions and ends shares started from them.
                </span>
              </>
            ) : (
              <span className="text-muted">None. You sign in with Google.</span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="w-24 text-muted">Google</span>
            <Badge tone={google ? 'ok' : 'neutral'}>{google ? 'Linked' : 'Not linked'}</Badge>
            {google ? null : (
              <span className="w-full text-muted">
                Not linked. You can sign in with Google if it uses the same email.
              </span>
            )}
          </div>
        </Inset>
        {update.isError ? (
          <PanelError error={update.error} title="Couldn't save your profile." />
        ) : null}
        <div>
          <Button
            type="submit"
            variant="primary"
            disabled={update.isPending || trimmed === profile.displayName}
          >
            Save profile
          </Button>
        </div>
      </form>
      <ChangePasswordDialog open={passwordOpen} onOpenChange={setPasswordOpen} onDone={onSaved} />
    </Card>
  );
}

function ChangePasswordDialog({
  open,
  onOpenChange,
  onDone,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onDone: (msg: string) => void;
}): ReactNode {
  const queryClient = useQueryClient();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [tried, setTried] = useState(false);
  const change = useMutation({
    mutationFn: () =>
      apiData<{ signedOut: number; sharesEnded: number }>('/me/password', {
        method: 'POST',
        body: { currentPassword: current, newPassword: next },
      }),
    onSuccess: (r) => {
      void queryClient.invalidateQueries({ queryKey: keys.sessions() });
      void queryClient.invalidateQueries({ queryKey: keys.sharing() });
      onOpenChange(false);
      onDone(
        `Password changed. ${String(r.signedOut)} other session${r.signedOut === 1 ? ' was' : 's were'} signed out${r.sharesEnded > 0 ? ` and ${String(r.sharesEnded)} share${r.sharesEnded === 1 ? '' : 's'} ended` : ''}.`,
      );
    },
  });
  const tooShort = next.length < ACCOUNT_LIMITS.passwordMinLength;
  const wrong =
    change.error instanceof ApiRequestError && change.error.code === 'REAUTHENTICATION_REQUIRED';
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        onOpenChange(o);
        if (!o) {
          setCurrent('');
          setNext('');
          setTried(false);
          change.reset();
        }
      }}
    >
      <DialogContent
        title="Change password"
        description="Your other sessions are signed out, and shares started from them end."
        footer={
          <>
            <DialogClose asChild>
              <Button>Cancel</Button>
            </DialogClose>
            <Button
              variant="primary"
              disabled={change.isPending}
              onClick={() => {
                setTried(true);
                if (current && !tooShort) change.mutate();
              }}
            >
              {change.isPending ? 'Changing…' : 'Change password'}
            </Button>
          </>
        }
      >
        <div className="grid gap-3">
          <Field
            label="Current password"
            error={
              wrong
                ? 'That password isn’t right.'
                : tried && !current
                  ? 'Enter your current password.'
                  : undefined
            }
          >
            <PasswordInput
              autoComplete="current-password"
              value={current}
              onChange={(e) => {
                setCurrent(e.target.value);
              }}
            />
          </Field>
          <Field
            label="New password"
            hint={`At least ${String(ACCOUNT_LIMITS.passwordMinLength)} characters.`}
            error={
              tried && tooShort
                ? `Use at least ${String(ACCOUNT_LIMITS.passwordMinLength)} characters.`
                : undefined
            }
          >
            <PasswordInput
              autoComplete="new-password"
              value={next}
              onChange={(e) => {
                setNext(e.target.value);
              }}
            />
          </Field>
          {change.isError && !wrong ? (
            <PanelError error={change.error} title="Couldn't change your password." />
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function AppearanceCard(): ReactNode {
  const preference = useSyncExternalStore<ThemePreference | null>(
    subscribeTheme,
    readThemePreference,
    () => null,
  );
  return (
    <Card>
      <CardHeader title="Appearance" description="Saved on this browser." />
      <div className="grid gap-1.5">
        <span className="text-sm font-semibold" id="theme-label">
          Theme
        </span>
        <Segmented<ThemePreference>
          label="Theme"
          value={preference ?? 'dark'}
          onValueChange={applyThemePreference}
          options={[
            { value: 'dark', label: 'Dark' },
            { value: 'light', label: 'Light' },
            { value: 'system', label: 'System' },
          ]}
        />
        <span className="text-sm text-muted">System follows your device&apos;s setting.</span>
      </div>
    </Card>
  );
}

function PreferenceSwitch({
  name,
  preferences,
  label,
  description,
}: {
  name: keyof UserPreferencesDto;
  preferences: UserPreferencesDto;
  label: string;
  description: string;
}): ReactNode {
  const update = useUpdateProfile();
  // Shows the new value while it saves, so the switch doesn't flick back.
  const value = (update.isPending ? update.variables[name] : undefined) ?? preferences[name];
  return (
    <div className="grid gap-1">
      <Switch
        label={label}
        description={description}
        checked={value}
        disabled={update.isPending}
        onCheckedChange={(checked) => {
          update.mutate({ [name]: checked });
        }}
      />
      {update.isError ? (
        <p role="alert" className="text-sm text-danger">
          Couldn&apos;t save that setting. Try again.
        </p>
      ) : null}
    </div>
  );
}

function PrivacyCard({ preferences }: { preferences: UserPreferencesDto }): ReactNode {
  const queryClient = useQueryClient();
  const history = useQuery({
    queryKey: keys.lookups(),
    queryFn: ({ signal }) =>
      apiData<LookupHistoryItemDto[]>('/lookups', { query: { limit: 50 }, signal }),
  });
  const clear = useMutation({
    mutationFn: () => api('/lookups', { method: 'DELETE' }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: keys.lookups() });
      void queryClient.invalidateQueries({ queryKey: keys.dashboard() });
    },
  });
  const count = history.data?.length ?? 0;
  return (
    <Card>
      <CardHeader
        title="Privacy"
        description="Everything here starts off. You choose what's kept."
      />
      <div className="grid gap-4">
        <PreferenceSwitch
          name="historyByDefault"
          preferences={preferences}
          label="Keep location history by default"
          description="New shares start as “Live only” unless you turn this on. Trails are deleted after 7 days."
        />
        <PreferenceSwitch
          name="saveLookupsByDefault"
          preferences={preferences}
          label="Save my lookup history"
          description="Saved numbers are masked and deleted after 7 days."
        />
        <Inset className="flex flex-wrap items-center gap-3">
          <div className="min-w-0 flex-1">
            <b className="block">Lookup history</b>
            <span className="text-sm text-muted">
              {history.isPending
                ? 'Checking…'
                : history.isError
                  ? 'Couldn’t load your history.'
                  : count === 0
                    ? 'Nothing saved.'
                    : `${String(count)} masked number${count === 1 ? '' : 's'} saved.`}
            </span>
          </div>
          <Button
            size="sm"
            variant="danger-outline"
            disabled={count === 0 || clear.isPending}
            onClick={() => {
              clear.mutate();
            }}
          >
            <Trash2 aria-hidden="true" /> Clear history
          </Button>
        </Inset>
        {clear.isError ? (
          <PanelError error={clear.error} title="Couldn't clear your history." />
        ) : null}
      </div>
    </Card>
  );
}

function NotificationsCard({ preferences }: { preferences: UserPreferencesDto }): ReactNode {
  return (
    <Card id="notifications">
      <CardHeader
        title="Notifications"
        description="In-app only. TraceGH never sends notifications by SMS, and they never contain a location."
      />
      <div className="grid gap-4">
        <PreferenceSwitch
          name="notifyReviews"
          preferences={preferences}
          label="Report and dispute reviews"
          description="When a moderator reviews something you sent."
        />
        <PreferenceSwitch
          name="notifySharing"
          preferences={preferences}
          label="Shares starting and ending"
          description="Including invitations and declined invitations."
        />
        <Switch
          label="New sign-ins"
          description="Always on, so you can spot sign-ins that weren't you."
          checked
          disabled
        />
      </div>
    </Card>
  );
}

function SessionsCard({ onNotice }: { onNotice: (msg: string) => void }): ReactNode {
  const queryClient = useQueryClient();
  const sessions = useQuery({
    queryKey: keys.sessions(),
    queryFn: ({ signal }) => apiData<AuthSessionDto[]>('/me/sessions', { signal }),
  });
  const name = (s: AuthSessionDto): string => s.platformLabel ?? 'Unknown browser';
  const revoke = useMutation({
    mutationFn: (s: AuthSessionDto) =>
      api(`/me/sessions/${encodeURIComponent(s.id)}`, { method: 'DELETE' }),
    onSuccess: (_d, s) => {
      void queryClient.invalidateQueries({ queryKey: keys.sessions() });
      onNotice(`${name(s)} was signed out. It needs your password or Google to sign in again.`);
    },
  });
  const others = useMutation({
    mutationFn: () =>
      apiData<{ signedOut: number; sharesEnded: number }>('/me/sessions/sign-out-others', {
        method: 'POST',
      }),
    onSuccess: (r) => {
      void queryClient.invalidateQueries({ queryKey: keys.sessions() });
      void queryClient.invalidateQueries({ queryKey: keys.sharing() });
      onNotice(
        `${String(r.signedOut)} other session${r.signedOut === 1 ? ' was' : 's were'} signed out.`,
      );
    },
  });
  const list = sessions.data ?? [];
  return (
    <Card id="sessions">
      <CardHeader
        title="Signed-in sessions"
        description="Browser and system only. We don't show or guess locations from sign-ins."
        actions={
          <Button
            size="sm"
            disabled={list.filter((s) => !s.current).length === 0 || others.isPending}
            onClick={() => {
              others.mutate();
            }}
          >
            <LogOut aria-hidden="true" /> Sign out all other sessions
          </Button>
        }
      />
      {sessions.isPending ? (
        <Skeleton className="h-28" />
      ) : sessions.isError ? (
        <PanelError
          error={sessions.error}
          title="Couldn't load your sessions."
          onRetry={() => void sessions.refetch()}
        />
      ) : (
        <ul className="grid gap-2">
          {list.map((s) => (
            <li
              key={s.id}
              className="flex flex-wrap items-center gap-3 rounded-md border border-border bg-inset p-3"
            >
              <Monitor aria-hidden="true" className="size-5 shrink-0 text-muted" />
              <div className="min-w-0 flex-1">
                <b className="block">
                  {name(s)}
                  {s.current ? (
                    <span className="font-normal text-muted"> · This browser</span>
                  ) : null}
                </b>
                <span className="text-sm text-muted">
                  Signed in {formatDateTime(s.createdAt)} · until {formatDate(s.expiresAt)}
                </span>
              </div>
              {s.current ? (
                <Badge tone="ok">Current</Badge>
              ) : (
                <Button
                  size="sm"
                  disabled={revoke.isPending}
                  onClick={() => {
                    revoke.mutate(s);
                  }}
                >
                  Sign out
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {revoke.isError || others.isError ? (
        <PanelError error={revoke.error ?? others.error} title="Couldn't sign that session out." />
      ) : null}
    </Card>
  );
}

function ReauthFields({
  profile,
  password,
  setPassword,
  error,
}: {
  profile: UserProfileDto;
  password: string;
  setPassword: (v: string) => void;
  error?: string | undefined;
}): ReactNode {
  return profile.hasPassword ? (
    <Field label="Password" error={error}>
      <PasswordInput
        autoComplete="current-password"
        value={password}
        onChange={(e) => {
          setPassword(e.target.value);
        }}
      />
    </Field>
  ) : (
    <Banner tone="info">
      Signed in with Google? Sign in with Google again first; it counts for 10 minutes.
      {error ? <span className="mt-1 block text-danger">{error}</span> : null}
    </Banner>
  );
}

function reauthError(error: unknown, hasPassword: boolean): string | undefined {
  if (error instanceof ApiRequestError && error.code === 'REAUTHENTICATION_REQUIRED') {
    return hasPassword
      ? 'That password isn’t right.'
      : 'Sign out and sign in with Google again, then retry within 10 minutes.';
  }
  return undefined;
}

function DataCard({ profile }: { profile: UserProfileDto }): ReactNode {
  const queryClient = useQueryClient();
  const router = useRouter();
  const [exportOpen, setExportOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [phrase, setPhrase] = useState('');
  const [file, setFile] = useState<{ url: string; name: string; size: string } | null>(null);
  const exporter = useMutation({
    mutationFn: () =>
      apiData<Record<string, unknown>>('/me/export', {
        method: 'POST',
        body: profile.hasPassword ? { password } : {},
      }),
    onSuccess: (data) => {
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const day = new Date().toLocaleDateString('en-CA', { timeZone: TIME_ZONE });
      setFile({
        url: URL.createObjectURL(blob),
        name: `tracegh-export-${day}.json`,
        size: `${String(Math.max(1, Math.round(blob.size / 1024)))} KB`,
      });
      setPassword('');
    },
  });
  const remove = useMutation({
    mutationFn: () =>
      api('/me', {
        method: 'DELETE',
        body: { confirmation: phrase, ...(profile.hasPassword ? { password } : {}) },
      }),
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: keys.all });
      router.replace('/login?deleted=1');
    },
  });
  const closeExport = (o: boolean): void => {
    setExportOpen(o);
    if (!o) {
      if (file) URL.revokeObjectURL(file.url);
      setFile(null);
      setPassword('');
      exporter.reset();
    }
  };
  return (
    <>
      <Card>
        <CardHeader
          title="Your data"
          description="Download a copy of everything TraceGH holds about you."
        />
        <Inset className="flex flex-wrap items-center gap-3">
          <div className="min-w-0 flex-1">
            <b className="block">Export my data</b>
            <span className="text-sm text-muted">
              A JSON file with your profile, devices, shares, your own location trails, lookups,
              reports, incidents and notifications. You&apos;ll confirm it&apos;s you first.
            </span>
          </div>
          <Button
            size="sm"
            onClick={() => {
              setExportOpen(true);
            }}
          >
            <Download aria-hidden="true" />
            Export
          </Button>
        </Inset>
      </Card>
      <Card className="border-danger/40">
        <CardHeader title="Delete account" />
        <div className="flex flex-wrap items-center gap-3">
          <div className="min-w-0 flex-1">
            <b className="block">Permanently delete your account</b>
            <span className="text-sm text-muted">
              Your devices, shares, trails, lookups and incidents are deleted straight away, and
              every active share ends.
            </span>
          </div>
          <Button
            size="sm"
            variant="danger-outline"
            onClick={() => {
              setDeleteOpen(true);
            }}
          >
            Delete account…
          </Button>
        </div>
      </Card>
      <Dialog open={exportOpen} onOpenChange={closeExport}>
        {file ? (
          <DialogContent
            title="Your export is ready."
            description={`${file.name} · ${file.size}`}
            footer={
              <>
                <DialogClose asChild>
                  <Button>Done</Button>
                </DialogClose>
                <a
                  className="inline-flex h-10 items-center gap-1.5 rounded-md border border-primary bg-primary px-4 font-semibold text-white"
                  href={file.url}
                  download={file.name}
                >
                  <Download aria-hidden="true" className="size-4" />
                  Download file
                </a>
              </>
            }
          >
            <Banner tone="warn" icon={TriangleAlert}>
              It includes the coordinates of your own trails. Keep the file somewhere private and
              don&apos;t share it.
            </Banner>
          </DialogContent>
        ) : (
          <DialogContent
            title="Confirm it's you"
            description="Your export contains private data, including your own trails."
            footer={
              <>
                <DialogClose asChild>
                  <Button>Cancel</Button>
                </DialogClose>
                <Button
                  variant="primary"
                  disabled={exporter.isPending || (profile.hasPassword && !password)}
                  onClick={() => {
                    exporter.mutate();
                  }}
                >
                  {exporter.isPending ? 'Preparing…' : 'Confirm and export'}
                </Button>
              </>
            }
          >
            <ReauthFields
              profile={profile}
              password={password}
              setPassword={setPassword}
              error={reauthError(exporter.error, profile.hasPassword)}
            />
            {exporter.isError && !reauthError(exporter.error, profile.hasPassword) ? (
              <PanelError error={exporter.error} title="Couldn't prepare your export." />
            ) : null}
          </DialogContent>
        )}
      </Dialog>
      <Dialog
        open={deleteOpen}
        onOpenChange={(o) => {
          setDeleteOpen(o);
          if (!o) {
            setPhrase('');
            setPassword('');
            remove.reset();
          }
        }}
      >
        <DialogContent
          className="max-w-[520px]"
          title="Delete your account?"
          description="This can't be undone. Export your data first if you want a copy."
          footer={
            <>
              <DialogClose asChild>
                <Button>Cancel</Button>
              </DialogClose>
              <Button
                variant="danger"
                disabled={
                  remove.isPending ||
                  phrase !== ACCOUNT_DELETION_CONFIRMATION ||
                  (profile.hasPassword && !password)
                }
                onClick={() => {
                  remove.mutate();
                }}
              >
                {remove.isPending ? 'Deleting…' : 'Delete account'}
              </Button>
            </>
          }
        >
          <ul className="grid list-disc gap-1 pl-5 text-sm">
            <li>
              Deleted now: profile, devices, shares, trails, lookup history, incidents and
              notifications.
            </li>
            <li>Every active share ends and viewers&apos; views are cleared.</li>
            <li>
              Kept without your name: approved reports, moderation decisions, consent records and
              audit entries, as the privacy notice explains.
            </li>
          </ul>
          <ReauthFields
            profile={profile}
            password={password}
            setPassword={setPassword}
            error={reauthError(remove.error, profile.hasPassword)}
          />
          <Field
            label={
              <>
                Type <b>{ACCOUNT_DELETION_CONFIRMATION}</b> to confirm
              </>
            }
            hint="Must match exactly, in capitals."
          >
            <Input
              value={phrase}
              autoComplete="off"
              spellCheck={false}
              onChange={(e) => {
                setPhrase(e.target.value);
              }}
            />
          </Field>
          {remove.isError && !reauthError(remove.error, profile.hasPassword) ? (
            <PanelError error={remove.error} title="Couldn't delete your account." />
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}
