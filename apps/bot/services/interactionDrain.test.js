const test = require("node:test");
const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const { registerInteractions } = require("./interactionDrain");

test("shutdown stops accepting clicks and waits for every pending reply, including failures", async t => {
  const client = new EventEmitter();
  const errors = t.mock.method(console, "error", () => {});
  const first = Promise.withResolvers();
  const second = Promise.withResolvers();
  const handle = t.mock.fn(async interaction => interaction.promise);
  const drain = registerInteractions(client, handle);
  client.emit("interactionCreate", first);
  client.emit("interactionCreate", second);
  let done = false;
  const waiting = drain().then(() => { done = true; });
  client.emit("interactionCreate", {});
  assert.equal(handle.mock.callCount(), 2);
  first.reject(new Error("reply failed"));
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(errors.mock.callCount(), 1);
  assert.equal(done, false);
  second.resolve();
  await waiting;
  assert.equal(done, true);
});
