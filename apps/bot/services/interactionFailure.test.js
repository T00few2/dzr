const test = require("node:test");
const assert = require("node:assert/strict");
const Sentry = require("@sentry/node");
const { markInteractionShutdown, handledAcknowledgementFailure } = require("./interactionFailure");

test("capture bounded, sanitized timing diagnostics and distinguish shutdown", t => {
  const capture = t.mock.method(Sentry, "captureMessage", () => {});
  t.mock.method(console, "warn", () => {});
  t.mock.method(Date, "now", () => 5000);
  const click = { createdTimestamp: 1000, customId: "signup_private", token: "secret" };
  const report = code => handledAcknowledgementFailure({ code, message: "private" }, click, 4200);
  assert.equal(report(50013), false);
  assert.equal(report(10062), true);
  report(10062);
  assert.equal(capture.mock.callCount(), 1);
  const sample = i => capture.mock.calls[i].arguments[1].contexts.interaction;
  assert.equal(sample(0).ageAtReceiptMs, 3200);
  assert.equal(sample(0).elapsedMs, 800);
  assert.ok(sample(0).processAgeMs >= 0);
  assert.equal(sample(0).shuttingDown, false);
  assert.doesNotMatch(JSON.stringify(capture.mock.calls[0].arguments), /private|secret/);
  markInteractionShutdown();
  report(10062);
  assert.equal(sample(1).shuttingDown, true);
  report(40060);
  assert.equal(sample(2).code, 40060);
});
