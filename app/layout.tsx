import type { Metadata } from 'next';
import AppShell from './AppShell';
import { getPublishedSeries } from '@/app/lib/publishedSeries';

export const metadata: Metadata = {
  metadataBase: new URL('https://www.dzrracingseries.com'),
  title: 'Danish Zwift Racers',
  description: 'Join the Danish Zwift Racers community for virtual cycling races and training.',
  openGraph: {
    siteName: 'DZR',
    locale: 'en_US',
    type: 'website',
  },
};

// Register before Next's client runtime so an incomplete startup chunk can be retried.
const recoverFromTruncatedChunk = `
  (() => {
    function retry(event) {
      if (!(event instanceof ErrorEvent) || event.error?.name !== 'SyntaxError'
          || !event.message.endsWith('Unexpected end of input') || !event.filename) return;

      const source = new URL(event.filename, location.href);
      if (source.origin !== location.origin
          || !source.pathname.startsWith('/_next/static/')
          || !source.pathname.endsWith('.js')) return;

      const key = 'dzr:startup-chunk-retry:' + location.pathname;
      try {
        if (sessionStorage.getItem(key)) return;
        sessionStorage.setItem(key, '1');
      } catch {
        return;
      }
      location.reload();
    }

    window.addEventListener('error', retry);
    window.addEventListener('load', () => window.removeEventListener('error', retry), { once: true });
  })();
`;

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const series = await getPublishedSeries();
  return (
    <html lang="en">
      <head>
        <script dangerouslySetInnerHTML={{ __html: recoverFromTruncatedChunk }} />
      </head>
      <body>
        <AppShell series={series}>{children}</AppShell>
      </body>
    </html>
  );
}
