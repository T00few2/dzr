const test = require('node:test');
const assert = require('node:assert/strict');
const { compile } = require('./test-support/membership');
const { loadCommonJs } = require('../../apps/bot/services/test-support/verification');

function fixture(status = 'succeeded') {
  const events = [];
  const jobs = [];
  const row = { status };
  const tx = {
    get: async () => ({ data: () => row }),
    update: (_, patch) => Object.assign(row, patch),
  };
  const ref = { firestore: { runTransaction: run => run(tx) } };
  const analytics = loadCommonJs(compile('lib/membershipAnalytics'), {
    'next/server': { after: job => jobs.push(job) },
    '@vercel/analytics/server': { track: (name, data) => events.push([name, data]) },
  }, { process: { env: { VERCEL_URL: 'example.invalid' } } });
  const flush = async () => { while (jobs.length) await jobs.shift()(); };
  return { ...analytics, ref, events, jobs, flush };
}

const order = { createdAt: '2027-01-01', paymentProvider: 'vipps-checkout', userId: 'private' };

test('repeated callbacks claim one event after browser confirmation set paidAt', async () => {
  const { trackCheckoutPayment, ref, events, flush } = fixture();
  for (let i = 0; i < 2; i++) trackCheckoutPayment(ref, { ...order, webPaidEventClaimed: false, paidAt: '2027-01-02', onboardingSessionId: 'secret' });
  assert.equal(events.length, 0);
  await flush();
  assert.deepEqual(events, [['web_membership_paid', { flow: 'signup', payment_type: 'one_time' }]]);
});

test('historical, failed and unavailable payments do not produce success events', async () => {
  const { trackCheckoutPayment, ref, events, jobs, flush } = fixture('failed');
  trackCheckoutPayment(ref, { ...order, paidAt: '2027-01-02' });
  assert.equal(jobs.length, 0);
  trackCheckoutPayment(ref, { ...order, webPaidEventClaimed: false });
  trackCheckoutPayment({ firestore: { runTransaction: async () => { throw Error('offline'); } } }, { ...order, webPaidEventClaimed: false });
  await flush();
  assert.deepEqual(events, []);
});
