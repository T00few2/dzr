import { getToken } from 'next-auth/jwt'
import type { NextRequest } from 'next/server'
import { recordVisit } from '@/app/lib/dmAttribution'
import { getOnboardingSessionFromRequest } from '@/app/api/onboarding/_lib/session'

export async function POST(req: NextRequest) {
  if (req.headers.get('content-type') !== 'application/json') return new Response(null, { status: 415 })
  const utm = await req.json().catch(() => null)
  if (utm?.utm_source === 'dzrbot') {
    const onboarding = ['join', 'link_zwift_id'].includes(utm.utm_campaign)
    const linked = onboarding && (await getOnboardingSessionFromRequest(req))?.session.discordId
    const id = linked || (await getToken({ req, secret: process.env.NEXTAUTH_SECRET }))?.discordId
    if (typeof id === 'string') recordVisit(id, utm)
  }
  return new Response(null, { status: 204 })
}
