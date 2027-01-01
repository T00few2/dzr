const test = require("node:test");
const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const { registerInteractions } = require("./interactionDrain");

test("serve clicks during the flush and pending replies, then disconnect when idle", async t => {
  const client = new EventEmitter();
  client.destroy = t.mock.fn(async () => {});
  const errors = t.mock.method(console, "error", () => {});
  const flush = Promise.withResolvers();
  const first = Promise.withResolvers();
  const second = Promise.withResolvers();
  const last = Promise.withResolvers();
  const handle = t.mock.fn(async interaction => interaction.promise);
  const shutdown = registerInteractions(client, handle);
  client.emit("interactionCreate", first);
  const waiting = shutdown(flush.promise, 20000);
  await new Promise(resolve => setImmediate(resolve));
  client.emit("interactionCreate", second);
  assert.equal(handle.mock.callCount(), 2);

  flush.resolve();
  first.reject(new Error("reply failed"));
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(errors.mock.callCount(), 1);
  client.emit("interactionCreate", last);
  second.resolve();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(handle.mock.callCount(), 3);
  assert.equal(client.destroy.mock.callCount(), 0);

  last.resolve();
  await waiting;
  assert.equal(client.listenerCount("interactionCreate"), 0);
  assert.equal(client.destroy.mock.callCount(), 1);
});

test("the deadline bounds shutdown even if a flush or disconnect hangs", async t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  t.mock.method(console, "warn", () => {});
  const client = new EventEmitter();
  client.destroy = t.mock.fn(() => new Promise(() => {}));
  const shutdown = registerInteractions(client, async () => {});
  const flush = Promise.withResolvers();
  const waiting = shutdown(flush.promise, 20000);
  t.mock.timers.tick(20000);
  await waiting;
  flush.resolve();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(client.listenerCount("interactionCreate"), 0);
  assert.equal(client.destroy.mock.callCount(), 1);
});
