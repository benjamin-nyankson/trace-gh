import {
  EyeOff,
  FileCheck,
  Flag,
  Handshake,
  KeyRound,
  Link2,
  LogOut,
  MapPinOff,
  Search,
} from 'lucide-react';
import type { AuthPoint } from '@/components/shell/auth-layout';

export const LOGIN_POINTS: readonly AuthPoint[] = [
  {
    icon: EyeOff,
    title: 'History is off unless you turn it on',
    text: 'Saved lookups are masked and deleted after 7 days.',
  },
  {
    icon: Handshake,
    title: 'Sharing always needs your consent',
    text: 'One named viewer, a fixed time, and Stop at any moment.',
  },
  {
    icon: MapPinOff,
    title: 'Numbers never reveal a location',
    text: 'Not to you, not to us, not to admins.',
  },
];

export const REGISTER_POINTS: readonly AuthPoint[] = [
  {
    icon: Search,
    title: 'Number lookup',
    text: 'Format checks and the original operator from a dated NCA source. Never the current carrier.',
  },
  {
    icon: Flag,
    title: 'Safety reports',
    text: 'Report suspected scams. Moderators review every report before it counts.',
  },
  {
    icon: FileCheck,
    title: 'Consent sharing',
    text: "Share your own device's location with one person, for a time you choose.",
  },
];

export const RECOVERY_POINTS: readonly AuthPoint[] = [
  {
    icon: Link2,
    title: 'Links go to your email only',
    text: 'We never reset a password over the phone or by SMS.',
  },
  {
    icon: KeyRound,
    title: 'Links expire quickly',
    text: 'A reset link works once, for 30 minutes.',
  },
  {
    icon: LogOut,
    title: 'Other devices are signed out',
    text: 'Changing your password ends every other session.',
  },
];
