const test = require("node:test");
const assert = require("node:assert/strict");
const { fakeDb } = require("./announcer/testDb");
const { renewalSeason, isRenewalDue, listRenewalCandidates, SUBSCRIPTIONS } = require("./membershipRenewal");

const TZ = "Europe/Copenhagen";

test("the renewal season runs from 1 December to the end of February, local time", () => {
  assert.equal(renewalSeason(new Date("2026-11-30T22:59:00Z"), TZ), null); // 23:59 on 30 November
  assert.equal(renewalSeason(new Date("2026-11-30T23:00:00Z"), TZ), 2027); // midnight, 1 December
  assert.equal(renewalSeason(new Date("2026-12-20T12:00:00Z"), TZ), 2027);
  assert.equal(renewalSeason(new Date("2027-01-15T12:00:00Z"), TZ), 2027);
  assert.equal(renewalSeason(new Date("2027-02-28T22:00:00Z"), TZ), 2027);
  assert.equal(renewalSeason(new Date("2027-02-28T23:00:00Z"), TZ), null); // 1 March
  assert.equal(renewalSeason(new Date("2027-07-01T12:00:00Z"), TZ), null);
});

function db({ membership, payments = [], subscription } = {}) {
  const d = fakeDb();
  if (membership) d.docs.set("memberships/1", membership);
  payments.forEach((p, i) => d.docs.set(`payments/p${i}`, { userId: "1", status: "succeeded", ...p }));
  if (subscription) d.docs.set(`${SUBSCRIPTIONS}/1`, subscription);
  return d;
}

test("due: paid through last year, not this one, no subscription", async () => {
  assert.equal(await isRenewalDue(db({ membership: { coveredThroughYear: 2026 } }), "1", 2027), true);
  assert.equal(await isRenewalDue(db({ payments: [{ coversYears: [2026] }] }), "1", 2027), true);
});

test("not due: already renewed, a stale rollup behind a newer payment, long lapsed, or never paid", async () => {
  assert.equal(await isRenewalDue(db({ membership: { coveredThroughYear: 2027 } }), "1", 2027), false);
  assert.equal(await isRenewalDue(db({ membership: { coveredThroughYear: 2026 }, payments: [{ coversYears: [2027] }] }), "1", 2027), false);
  assert.equal(await isRenewalDue(db({ payments: [{ coveredThroughYear: 2025 }] }), "1", 2027), false);
  assert.equal(await isRenewalDue(db({ payments: [{ coveredThroughYear: 2026, status: "failed" }] }), "1", 2027), false);
  assert.equal(await isRenewalDue(db(), "1", 2027), false);
});

test("not due with an active or pending MobilePay subscription; due again once it is stopped", async () => {
  const paid = { membership: { coveredThroughYear: 2026 } };
  assert.equal(await isRenewalDue(db({ ...paid, subscription: { status: "active" } }), "1", 2027), false);
  assert.equal(await isRenewalDue(db({ ...paid, subscription: { status: "pending" } }), "1", 2027), false);
  assert.equal(await isRenewalDue(db({ ...paid, subscription: { status: "stopped" } }), "1", 2027), true);
});

test("sweep candidates: coverage ending last year in the rollup or a succeeded payment", async () => {
  const d = fakeDb();
  d.docs.set("memberships/a", { coveredThroughYear: 2026 });
  d.docs.set("memberships/b", { coveredThroughYear: 2027 });
  d.docs.set("payments/p1", { userId: "c", status: "succeeded", coveredThroughYear: 2026 });
  d.docs.set("payments/p2", { userId: "d", status: "failed", coveredThroughYear: 2026 });
  d.docs.set("payments/p3", { userId: "a", status: "succeeded", coveredThroughYear: 2026 });
  assert.deepEqual(await listRenewalCandidates(d, 2027), ["a", "c"]);
});
