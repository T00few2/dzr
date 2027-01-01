import { track } from '@vercel/analytics'

// Use fixed placements so internal navigation never needs campaign parameters.
export function trackJoinCta(placement: 'home' | 'about' | 'racing' | 'join') {
  try {
    track('web_cta_click', {
      placement,
      action: placement === 'join' ? 'start_signup' : 'join',
    })
  } catch {
    // Navigation must still work when analytics is unavailable.
  }
}
