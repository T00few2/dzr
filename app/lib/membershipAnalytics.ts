import { after } from 'next/server'
import type { DocumentReference } from 'firebase-admin/firestore'

type Flow = 'signup' | 'renewal'
type Payment = { flow: Flow; payment_type: 'one_time' | 'subscription' }
type EventName = 'web_checkout_started' | 'web_membership_paid' | 'web_zwift_linked' | 'web_intervals_connected'

declare global {
  var trackMembershipEvent: ((name: EventName, data?: Payment) => Promise<void>) | undefined
}

// Keep telemetry outside the response and all membership transactions.
export function membershipEvent(name: EventName, data?: Payment, payment?: DocumentReference) {
  const track = globalThis.trackMembershipEvent
  if (!track) return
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
        await track(name, data)
      } catch {
        // Best effort. Losing an event must not retry a charge or role update.
      }
    })
  } catch {
    // No active request lifecycle.
  }
}

export function trackCheckoutPayment(payment: DocumentReference, local: FirebaseFirestore.DocumentData) {
  if (local.paidAt || !local.createdAt || local.paymentProvider !== 'vipps-checkout') return
  membershipEvent('web_membership_paid', {
    flow: local.onboardingSessionId ? 'signup' : 'renewal', payment_type: 'one_time',
  }, payment)
}
