const test = require("node:test");
const assert = require("node:assert/strict");
const { MessageFlags } = require("discord.js");
const { fakeDb } = require("./announcer/testDb");

const db = fakeDb();
require.cache[require.resolve("./firebase")] = { loaded: true, exports: { db } };
require.cache[require.resolve("canvas")] = { loaded: true, exports: { registerFont() {} } };
const { handleInteractions } = require("../handlers/interactionHandler");

const boardKey = "signup_boards/1_2";
function setup(t) {
  db.docs.set(boardKey, { configId: "race", signups: {} });
  db.docs.set("signup_board_configs/race", {
    title: "Race", description: "Choose", options: [{ value: "team_a", label: "Team A" }],
  });
  const guild = { id: "1", members: { fetch: async () => ({}) } };
  return {
    isButton: () => true, isCommand: () => false, isAutocomplete: () => false,
    customId: "signup_1_2_team_a", user: { id: "3" }, guild,
    message: { guild, edit: t.mock.fn(async () => {}) },
    deferReply: t.mock.fn(async () => {}), editReply: t.mock.fn(async () => {}), reply: t.mock.fn(),
  };
}

test("expired signup and role clicks stop without retries or console errors", async t => {
  const button = setup(t);
  const collection = t.mock.method(db, "collection");
  const errors = t.mock.method(console, "error", () => {});
  button.deferReply = async () => { throw Object.assign(new Error("Expired"), { code: 10062 }); };
  for (const id of ["signup_1_2_team_a", "kms_toggle_role_1", "role_toggle_1_2", "confirm_join_1_2"]) {
    await handleInteractions({ ...button, customId: id });
  }
  for (const fn of [collection, button.reply, button.editReply, errors]) assert.equal(fn.mock.callCount(), 0);
});

test("signup and withdrawal edit the private reply, even if the board cannot refresh", async t => {
  const button = setup(t);
  const errors = t.mock.method(console, "error", () => {});
  await handleInteractions(button);
  assert.deepEqual(button.deferReply.mock.calls[0].arguments, [{ flags: MessageFlags.Ephemeral }]);
  assert.deepEqual(db.docs.get(boardKey).signups.team_a, ["3"]);
  assert.match(button.editReply.mock.calls[0].arguments[0].content, /Signed up for .*Team A/);
  assert.equal(button.message.edit.mock.callCount(), 1);
  button.message.edit = async () => { throw new Error("Missing permissions"); };
  await handleInteractions(button);
  assert.deepEqual(db.docs.get(boardKey).signups.team_a, []);
  assert.match(button.editReply.mock.calls[1].arguments[0].content, /Removed from .*could not be refreshed/);
  assert.equal(errors.mock.callCount(), 1);
  assert.equal(button.reply.mock.callCount(), 0);
});

test("missing boards and database errors complete the deferred reply", async t => {
  const button = setup(t);
  db.docs.delete(boardKey);
  await handleInteractions(button);
  assert.match(button.editReply.mock.calls[0].arguments[0].content, /not found/);
  t.mock.method(console, "error", () => {});
  t.mock.method(db, "collection", () => { throw new Error("Offline"); });
  await handleInteractions(button);
  assert.match(button.editReply.mock.calls[1].arguments[0].content, /Error processing/);
  assert.equal(button.reply.mock.callCount(), 0);
});

test("wait for acknowledgement and never retry a failed confirmation after saving", async t => {
  const button = setup(t);
  const ack = Promise.withResolvers();
  button.deferReply = () => ack.promise;
  button.editReply = t.mock.fn(async () => { throw new Error("Webhook unavailable"); });
  const errors = t.mock.method(console, "error", () => {});
  const collection = t.mock.method(db, "collection");
  const pending = handleInteractions(button);
  assert.equal(collection.mock.callCount(), 0);
  ack.resolve();
  await pending;
  assert.deepEqual(db.docs.get(boardKey).signups.team_a, ["3"]);
  assert.equal(button.editReply.mock.callCount(), 1);
  assert.equal(button.reply.mock.callCount(), 0);
  assert.equal(errors.mock.callCount(), 1);
});

test("two sessions see the same click but only the acknowledged session toggles", async t => {
  const button = setup(t);
  const errors = t.mock.method(console, "error", () => {});
  t.mock.method(console, "warn", () => {});
  const duplicate = { ...button, deferReply: async () => {
    throw Object.assign(new Error("Already acknowledged"), { code: 40060 });
  } };
  await Promise.all([handleInteractions(button), handleInteractions(duplicate)]);
  assert.deepEqual(db.docs.get(boardKey).signups.team_a, ["3"]);
  assert.equal(button.message.edit.mock.callCount(), 1);
  assert.equal(button.editReply.mock.callCount(), 1);
  assert.equal(button.reply.mock.callCount(), 0);
  assert.equal(errors.mock.callCount(), 0);
});
