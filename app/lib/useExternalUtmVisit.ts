import { track } from '@vercel/analytics'
import { usePathname } from 'next/navigation'
import { useEffect, useRef } from 'react'

const destinations = new Map([
  ['/join', 'join'],
  ['/join/zwift-id', 'link_zwift_id'],
  ['/members-zone/my-pages/membership', 'renewal'],
  ['/members-zone/my-pages/coach', 'connect_intervals'],
  ['/intervals/connected', 'coach_setup'],
  ['/members-zone/my-pages', 'coach_settings'],
])

// Only send known campaign values. Never forward the URL or arbitrary query data.
function visitProperties(path: string, search: URLSearchParams): Record<string, string> | undefined {
  const campaign = destinations.get(path)
  if (!campaign || search.get('utm_campaign') !== campaign) return
  const source = search.get('utm_source')
  const medium = search.get('utm_medium')
  if (!(source === 'dzrbot' && (medium === 'discord_dm' || medium === 'discord_channel')) &&
      !(source === 'facebook' && (medium === 'social' || medium === 'paid_social'))) return

  const content = search.get('utm_content') ?? ''
  if (content && !/^(initial|reminder_([1-9]|10))$/.test(content)) return
  const year = search.get('dm_year')
  if (year !== null && (campaign !== 'renewal' || !/^20\d\d$/.test(year))) return
  if (campaign === 'coach_settings' && search.get('tab') !== '2') return
  for (const key of search.keys()) {
    if (search.getAll(key).length !== 1) return
    if (key === 'tab' && campaign === 'coach_settings') continue
    if (!['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'dm_year'].includes(key)) return
  }
  return { source, medium, campaign, ...(content && { content }), ...(year && { year }) }
}

// An arrival on a tagged page, including a fresh load. No cross-page visitor state.
export function useExternalUtmVisit() {
  const path = usePathname()
  const previous = useRef<string | null>(null)
  useEffect(() => {
    if (!path || previous.current === path) return
    previous.current = path
    if (window.location.hash) return
    const properties = visitProperties(path, new URLSearchParams(window.location.search))
    if (!properties) return
    try {
      track('ext_utm_visit', properties)
    } catch {
      // Analytics must never interrupt a member’s visit.
    }
  }, [path])
}
