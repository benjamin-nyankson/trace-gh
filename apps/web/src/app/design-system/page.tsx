import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { DesignSystemReference } from './reference';

export const metadata: Metadata = { title: 'Design system' };

export default function DesignSystemPage(): ReactNode {
  return <DesignSystemReference />;
}
