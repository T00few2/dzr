/**
 * Who should be reminded to renew their club membership, and when.
 *
 * The season for renewing year Y runs from 1 December of Y-1 to the end of February of Y, in the
 * club's time zone. A member is due when their paid coverage ends exactly at Y-1 (they were a
 * member last year, so this reaches people renewing, not long-lapsed ex-members) and they have no
 * MobilePay subscription that is active or waiting for approval: those renew on their own, and the
 * website refuses a manual payment while one runs.
 *
 * Coverage is read the way packages/shared/coach/membership.js reads it: the memberships rollup,
 * then succeeded payments in case the rollup is stale. Read errors are thrown, so a lookup blip
 * means no reminder rather than a wrong one.
 */
const shared = require("../constants.json");
const { localParts } = require("./announcer/pacing");

const COLLECTIONS = shared.firestore;
const SUBSCRIPTIONS = "membership_subscriptions";
const RENEWING = new Set(["active", "pending"]);

/** The membership year being renewed at this moment, or null outside the season. */
function renewalSeason(now, tz) {
  const [year, month] = localParts(now, tz).dateKey.split("-").map(Number);
  if (month === 12) return year + 1;
  if (month <= 2) return year;
  return null;
}

/** The last year the member's paid coverage reaches, or null when they never paid. */
async function readCoveredThroughYear(db, discordId) {
  const id = String(discordId);
  let max = null;
  const take = (value) => {
    if (typeof value === "number" && (max == null || value > max)) max = value;
  };
  const membership = await db.collection(COLLECTIONS.memberships).doc(id).get();
  if (membership.exists) take(membership.data()?.coveredThroughYear);
  const payments = await db.collection(COLLECTIONS.payments).where("userId", "==", id).where("status", "==", "succeeded").get();
  for (const doc of payments.docs) {
    const data = doc.data() || {};
    take(data.coveredThroughYear);
    for (const year of Array.isArray(data.coversYears) ? data.coversYears : []) take(year);
  }
  return max;
}

/** True when the member has a subscription that will (or may soon) pay for them. */
async function hasAutoRenewal(db, discordId) {
  const snap = await db.collection(SUBSCRIPTIONS).doc(String(discordId)).get();
  return snap.exists && RENEWING.has(String(snap.data()?.status || ""));
}

/**
 * Discord ids that may be due to renew for year: coverage ending at year-1 in the rollup or in a
 * succeeded payment. A superset; isRenewalDue decides each one.
 */
async function listRenewalCandidates(db, year) {
  const ids = new Set();
  const memberships = await db.collection(COLLECTIONS.memberships).where("coveredThroughYear", "==", year - 1).get();
  for (const doc of memberships.docs) ids.add(String(doc.id));
  const payments = await db.collection(COLLECTIONS.payments).where("coveredThroughYear", "==", year - 1).get();
  for (const doc of payments.docs) {
    const data = doc.data() || {};
    if (data.status === "succeeded" && data.userId) ids.add(String(data.userId));
  }
  return [...ids].sort();
}

/** Whether this member should be reminded to renew for year. */
async function isRenewalDue(db, discordId, year) {
  if ((await readCoveredThroughYear(db, discordId)) !== year - 1) return false;
  return !(await hasAutoRenewal(db, discordId));
}

module.exports = { renewalSeason, readCoveredThroughYear, hasAutoRenewal, isRenewalDue, listRenewalCandidates, SUBSCRIPTIONS };
