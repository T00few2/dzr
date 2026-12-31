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

// Register before Next's client runtime so a failed startup chunk can be retried.
const recoverFromFailedChunk = `
  (() => {
    function retry(event) {
      let filename;
      if (event instanceof ErrorEvent && event.error?.name === 'SyntaxError') {
        filename = event.filename;
      } else if (event.target instanceof HTMLScriptElement) {
        filename = event.target.src;
      }
      if (!filename) return;

      const source = new URL(filename, location.href);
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

    // Script resource errors don't bubble. Capture them as well as parser errors.
    window.addEventListener('error', retry, true);
    window.addEventListener('load', () => window.removeEventListener('error', retry, true), { once: true });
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
      {/* React emits raw head HTML first, then adds its own scripts and metadata. */}
      <head
        suppressHydrationWarning
        dangerouslySetInnerHTML={{ __html: `<script>${recoverFromFailedChunk}</script>` }}
      />
      <body>
        <AppShell series={series}>{children}</AppShell>
      </body>
    </html>
  );
}
