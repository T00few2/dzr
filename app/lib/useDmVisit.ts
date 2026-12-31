import { useEffect, useState } from 'react'

export function useDmVisit(campaign: string) {
  useEffect(() => {
    const search = new URLSearchParams(window.location.search)
    if (search.get('utm_source') !== 'dzrbot' || search.get('utm_campaign') !== campaign) return
    const keys = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'dm_year']
    const data = Object.fromEntries(keys.map(key => [key, search.get(key)]))
    void fetch('/api/dm-visit', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data), keepalive: true,
    }).catch(() => {})
  }, [campaign])
}

export function useDiscordHref(campaign?: string) {
  const [discordHref, setDiscordHref] = useState(campaign ? '' : '/join/discord')
  useEffect(() => {
    const search = new URLSearchParams(window.location.search)
    if (campaign && (search.get('utm_source') !== 'dzrbot' || search.get('utm_campaign') !== campaign)) return
    const utm = new URLSearchParams()
    for (const key of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term']) {
      const value = search.get(key)
      if (value) utm.set(key, value)
    }
    if (utm.size) setDiscordHref('/join/discord?' + utm)
  }, [campaign])
  return discordHref
}
