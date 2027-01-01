'use client'

import { useEffect } from 'react'
import { track } from '@vercel/analytics'
import CoachSetupFlow from '@/components/coach/CoachSetupFlow'

export default function IntervalsConnectedPage() {
  useEffect(() => {
    if (location.hash !== '#oauth-success') return
    history.replaceState(history.state, '', location.pathname + location.search)
    track('web_intervals_connected')
  }, [])

  return <CoachSetupFlow mode="landing" />
}
