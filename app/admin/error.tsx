'use client'

import * as Sentry from '@sentry/nextjs'
import { useEffect, useState } from 'react'

export default function AdminError({ error, reset }: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  const [eventId, setEventId] = useState<string>()

  useEffect(() => {
    const id = Sentry.captureException(error, { tags: { boundary: 'admin' } })
    setEventId(id)
  }, [error])

  return (
    <section role="alert" style={{ padding: '2rem' }}>
      <h1>This admin page could not be displayed</h1>
      <p>Check whether your last change was saved before submitting it again.</p>
      {(error.digest || eventId) && <p>Error reference: <code>{error.digest || eventId}</code></p>}
      <button type="button" onClick={reset}>Try again</button>{' '}
      <button type="button" onClick={() => window.location.reload()}>Reload page</button>
    </section>
  )
}
