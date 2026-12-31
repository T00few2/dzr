const test = require('node:test');
const assert = require('node:assert/strict');
const { compile } = require('./test-support/membership');
const { loadCommonJs } = require('../../apps/bot/services/test-support/verification');
const { fakeDb } = require('../../apps/bot/services/announcer/testDb');
const { ctaStats } = require('../../apps/bot/services/announcer/dmStats');
const { dmUtm } = require('./dmCta');

function setup() {
  const db = fakeDb();
  const jobs = [];
  const tracker = loadCommonJs(compile('lib/dmAttribution'), {
    'next/server': { after: job => jobs.push(job) },
    '@/app/utils/firebaseAdminConfig': { adminDb: db },
    '@/packages/shared/constants.json': require('./constants.json'),
    '@/packages/shared/dmCta': require('./dmCta'),
  });
  const flush = async () => { while (jobs.length) await jobs.shift()(); };
  return { ...tracker, db, flush };
}

const day = 86400000;
const renewal = { campaign: 'renewal', variant: 'initial', season: 2027, sentAt: { toMillis: () => Date.now() - day } };
const utm = { ...dmUtm('renewal', 'initial'), dm_year: '2027' };

test('only authenticated matching deliveries count, once across refresh and duplicate callbacks', async () => {
  const { db, flush, recordPayment, recordVisit } = setup();
  const key = 'onboarding_dms/123';
  db.docs.set(key, { dmCtas: { renewal_2027_initial: renewal } });
  const stats = () => ctaStats([...db.docs.values()]).renewal_2027_initial;
  for (const change of [{ dm_year: '2026' }, { utm_source: 'other' }, { utm_content: 'reminder_2' }]) {
    recordVisit('123', { ...utm, ...change });
  }
  recordVisit('456', utm);
  await flush();
  assert.equal(stats().visited, 0);
  recordVisit('123', utm);
  await flush();
  const doc = db.docs.get(key);
  recordVisit('123', utm);
  await flush();
  assert.equal(db.docs.get(key), doc);
  const created = new Date().toISOString();
  recordPayment('123', false, [2027], created);
  await flush();
  assert.equal(stats().checkout, 1);
  assert.equal(stats().completed, 0);
  for (let i = 0; i < 2; i++) recordPayment('123', false, [2027], created, created);
  await flush();
  assert.deepEqual(stats(), { sent: 1, visited: 1, checkout: 1, completed: 1, immediate: 1 });
  db.runTransaction = async () => { throw Error('unavailable'); };
  recordPayment('123', false, [2027], created, created);
  await flush();
});

test('most recent eligible unique visit before checkout, bounded by date, season and prior conversion', () => {
  const { attributionPatch } = setup();
  const rows = { a: { ...renewal, visitedAt: day }, b: { ...renewal, variant: 'reminder_1', visitedAt: day * 2 } };
  const paid = (createdAt, year = 2027) => attributionPatch(rows, 'renewal', { kind: 'paid', years: [year], createdAt }, day * 12);
  assert.equal(paid(1), undefined);
  assert.equal(paid(day * 10), undefined);
  assert.equal(paid(day * 2, 2026), undefined);
  assert.ok(paid(day + 1).a);
  assert.ok(paid(day * 3).b);
  rows.a.completedAt = day + 1;
  assert.equal(paid(day * 3), undefined);
});
