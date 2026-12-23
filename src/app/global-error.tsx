'use client';
/** The last resort, when even the frame of the site cannot be shown. It has its own styles, because the site's are not loaded here. */
export default function GlobalError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <html lang="en">
      <body style={{ margin: 0, minHeight: '100dvh', display: 'grid', placeItems: 'center', background: '#f2f2ed', color: '#0f0f0f', fontFamily: 'system-ui, sans-serif', textAlign: 'center' }}>
        <title>Something went wrong</title>
        <main style={{ padding: 24, maxWidth: 440 }}>
          <h1 style={{ fontSize: 30, fontWeight: 500 }}>This page stopped working</h1>
          <p role="alert" style={{ lineHeight: 1.5 }}>Your saved work is safe. Try again in a moment.</p>
          <button onClick={retry} style={{ font: 'inherit', fontWeight: 500, padding: '12px 24px', border: 0, borderRadius: 10, background: '#b4ef49', color: '#122000', cursor: 'pointer' }}>Try again</button>
          {error.digest && <p style={{ fontSize: 12, color: '#6b6b66' }}>Error code {error.digest}</p>}
        </main>
      </body>
    </html>
  );
}
