import { track } from '@vercel/analytics'
import { usePathname } from 'next/navigation'
import { useEffect, useRef } from 'react'
import { visitProperties } from '@/packages/shared/dmCta'

// An arrival on a tagged page, including a fresh load. No cross-page visitor state.
export function useExternalUtmVisit() {
  const path = usePathname()
  const previous = useRef<string | null>(null)
  useEffect(() => {
    if (!path || previous.current === path) return
    previous.current = path
    const properties = visitProperties(path, new URLSearchParams(window.location.search), window.location.hash)
    if (!properties) return
    try {
      track('ext_utm_visit', properties)
    } catch {
      // Analytics must never interrupt a member’s visit.
    }
  }, [path])
}
