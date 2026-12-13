import type { Metadata, Viewport } from 'next';
import { headers } from 'next/headers';
import type { ReactNode } from 'react';
import { APP_NAME } from '@tracegh/constants';
import { Providers } from '@/components/providers';
import { DEFAULT_THEME, THEME_INIT_SCRIPT } from '@/lib/theme';
import '@fontsource-variable/inter';
import './globals.css';

export const metadata: Metadata = {
  title: { default: APP_NAME, template: `%s · ${APP_NAME}` },
  description:
    'Ghana phone intelligence, digital safety and consent-based location sharing (proof of concept).',
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: dark)', color: '#061923' },
    { media: '(prefers-color-scheme: light)', color: '#f1f5f7' },
  ],
};

export default async function RootLayout({
  children,
}: Readonly<{ children: ReactNode }>): Promise<ReactNode> {
  // Per-request CSP nonce from src/proxy.ts (pages are rendered per request).
  const nonce = (await headers()).get('x-nonce') ?? undefined;
  return (
    // data-theme is replaced before first paint by THEME_INIT_SCRIPT with the stored choice,
    // so React must not warn about the attribute differing from the server HTML.
    <html lang="en-GH" data-theme={DEFAULT_THEME} suppressHydrationWarning>
      <head>
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-dvh antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
