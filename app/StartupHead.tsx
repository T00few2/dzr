'use client'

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

export default function StartupHead() {
  // React 19 emits async chunks before ordinary head children. Emit the listener
  // in the opening head on the server, then hydrate the same script individually
  // so client recovery never assigns head.innerHTML over Next and Chakra styles.
  if (typeof window === 'undefined') {
    return <head dangerouslySetInnerHTML={{ __html: `<script>${recoverFromFailedChunk}</script>` }} />;
  }

  return (
    <head>
      <script dangerouslySetInnerHTML={{ __html: recoverFromFailedChunk }} />
    </head>
  );
}
