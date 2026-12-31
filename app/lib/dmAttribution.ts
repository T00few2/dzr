import { after } from 'next/server'
import { adminDb } from '@/app/utils/firebaseAdminConfig'
import { dmUtm } from '@/packages/shared/dmCta'
import { firestore } from '@/packages/shared/constants.json'

const week = 7 * 86400000
type Row = {
  campaign: string
  variant: string
  season: number | null
  sentAt: { toMillis(): number }
  visitedAt?: number
  completedAt?: number
  checkoutAt?: number
}
type Event =
  | { kind: 'visit', utm: Record<string, string>, season: number | null }
  | { kind: 'checkout' | 'paid', years: number[], createdAt: number }
  | { kind: 'linked' }

// First visit per delivered variant. Replaying a URL cannot extend the window.
// Select as of checkout creation, even when confirmation arrives much later.
export function attributionPatch(rows: Record<string, Row>, campaign: string, event: Event, now: number) {
  const candidates = Object.entries(rows).filter(([, row]) => row.campaign === campaign)
  if (event.kind === 'visit') {
    const match = candidates.find(([, row]) => row.variant === event.utm.utm_content && row.season === event.season)
    if (!match) return
    const [key, row] = match
    const age = now - row.sentAt.toMillis()
    if (!row.visitedAt && age >= 0 && age <= 90 * 86400000) return { [key]: { visitedAt: now } }
    return
  }
  const cutoff = event.kind === 'linked' ? now : event.createdAt
  if (!Number.isFinite(cutoff) || cutoff > now) return
  const eligible = candidates.filter(([, row]) =>
    row.visitedAt && row.visitedAt <= cutoff && cutoff - row.visitedAt <= week &&
    (row.season === null || (event.kind !== 'linked' && event.years.includes(row.season))))
  const latest = eligible.sort((a, b) => b[1].visitedAt! - a[1].visitedAt!)[0]
  if (!latest) return
  const [key, row] = latest
  if (candidates.some(([, other]) => other.season === row.season && other.completedAt)) return
  if (event.kind === 'checkout') return row.checkoutAt ? undefined : { [key]: { checkoutAt: cutoff } }
  return { [key]: { completedAt: now, ...(event.kind === 'paid' && { checkoutAt: cutoff }) } }
}

// Keep telemetry outside the response and all membership transactions.
function record(userId: string, campaign: string, event: Event, now = Date.now()) {
  if (!userId) return
  try {
    after(async () => {
      try {
        const ref = adminDb.collection(firestore.onboardingDms).doc(userId)
        await adminDb.runTransaction(async tx => {
          const rows = (await tx.get(ref)).data()?.dmCtas
          const patch = rows && attributionPatch(rows, campaign, event, now)
          if (patch) tx.set(ref, { dmCtas: patch }, { merge: true })
        })
      } catch {
        // Best effort, including when Firestore is unavailable.
      }
    })
  } catch {
    // No request lifecycle available.
  }
}

export function recordVisit(userId: string, utm: Record<string, string>) {
  if (!utm || typeof utm.utm_content !== 'string') return
  const { utm_campaign: campaign, utm_content: variant } = utm
  if (!['join', 'link_zwift_id', 'renewal', 'connect_intervals'].includes(campaign)) return
  if (!/^(initial|reminder_([1-9]|10))$/.test(variant)) return
  if (Object.entries(dmUtm(campaign, variant)).some(([key, value]) => utm[key] !== value)) return
  if (campaign === 'renewal' && (typeof utm.dm_year !== 'string' || !/^20\d\d$/.test(utm.dm_year))) return
  const season = campaign === 'renewal' ? Number(utm.dm_year) : null
  record(userId, campaign, { kind: 'visit', utm, season })
}

export function recordPayment(userId: string, onboarding: boolean, years: number[], created: string, paid?: string) {
  if (!years?.length || !created) return
  record(userId, onboarding ? 'join' : 'renewal', {
    kind: paid ? 'paid' : 'checkout', years, createdAt: Date.parse(created),
  }, paid ? Date.parse(paid) : Date.now())
}

export function recordLink(userId: string, campaign: 'connect_intervals' | 'link_zwift_id') {
  record(userId, campaign, { kind: 'linked' })
}
