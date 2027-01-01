import { track } from '@vercel/analytics/server'
import { after } from 'next/server'
import type { DocumentReference } from 'firebase-admin/firestore'

type Flow = 'signup' | 'renewal'
type Payment = { flow: Flow; payment_type: 'one_time' | 'subscription' }
type EventName = 'web_checkout_started' | 'web_membership_paid' | 'web_zwift_linked'

// Keep telemetry outside the response and all membership transactions.
export function membershipEvent(name: EventName, data?: Payment, payment?: DocumentReference) {
  if (!process.env.VERCEL_URL) return
  try {
    after(async () => {
      try {
        if (payment) {
          // Browser confirmation and provider callback can race for the same payment.
          const claimed = await payment.firestore.runTransaction(async tx => {
            const row = (await tx.get(payment)).data()
            if (row?.status !== 'succeeded' || row.webPaidEventClaimed) return false
            tx.update(payment, { webPaidEventClaimed: true })
            return true
          })
          if (!claimed) return
        }
        await track(name, data, { headers: {} })
      } catch {
        // Best effort. Losing an event must not retry a charge or role update.
      }
    })
  } catch {
    // No active request lifecycle.
  }
}

export function trackCheckoutPayment(payment: DocumentReference, local: FirebaseFirestore.DocumentData) {
  // New checkouts start unclaimed. A browser confirmation may already have set paidAt.
  if (local.webPaidEventClaimed !== false || !local.createdAt || local.paymentProvider !== 'vipps-checkout') return
  membershipEvent('web_membership_paid', {
    flow: local.onboardingSessionId ? 'signup' : 'renewal', payment_type: 'one_time',
  }, payment)
}
