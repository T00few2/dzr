'use client'

import * as Sentry from '@sentry/nextjs'
import { useEffect, useState } from 'react'

const buttonStyle = {
  backgroundColor: '#fff',
  color: '#111',
  border: '1px solid currentColor',
  borderRadius: '0.375rem',
  padding: '0.625rem 1rem',
}

export default function AdminError({ error, retry }: {
  error: Error & { digest?: string }
  retry: () => void
}) {
  const [eventId, setEventId] = useState<string>()

  useEffect(() => {
    const id = Sentry.captureException(error, { tags: { boundary: 'admin' } })
    setEventId(id)
  }, [error])

  return (
    <section role="alert" style={{ padding: '2rem', backgroundColor: '#111', color: '#fff' }}>
      <h1 style={{ fontSize: '1.5rem', fontWeight: 700 }}>This admin page could not be displayed</h1>
      <p>Check whether your last change was saved before submitting it again.</p>
      {(error.digest || eventId) && <p>Error reference: <code>{error.digest || eventId}</code></p>}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', marginTop: '1rem' }}>
        <button type="button" style={buttonStyle} onClick={retry}>Try again</button>
        <button type="button" style={buttonStyle} onClick={() => window.location.reload()}>Reload page</button>
      </div>
    </section>
  )
}
