const test = require("node:test");
const assert = require("node:assert/strict");
const { MessageFlags } = require("discord.js");
const { fakeDb } = require("./announcer/testDb");
const { handleReminderInteraction } = require("./announcer/dmReminders");
const { handleAnnouncerInteraction } = require("./announcer/drafts");
const { handleGapDraftInteraction } = require("./gapDrafts");

for (const [customId, handle] of [
  ["annrem:stop:meet_verification", handleReminderInteraction],
  ["ann:reject:missing", handleAnnouncerInteraction],
  ["gapdraft:reject:missing", handleGapDraftInteraction],
  ["gapdraft:publish:missing", handleGapDraftInteraction],
]) {
  test(`${customId} waits for Discord before touching Firestore`, async t => {
    const db = fakeDb();
    const collection = t.mock.method(db, "collection");
    const ack = Promise.withResolvers();
    const interaction = {
      customId, user: { id: "1", username: "Mod" }, memberPermissions: { has: () => true },
      deferUpdate: () => ack.promise, editReply: t.mock.fn(), followUp: t.mock.fn(),
    };
    const pending = handle(interaction, { db });
    assert.equal(collection.mock.callCount(), 0);
    ack.resolve();
    await pending;
    assert.ok(collection.mock.callCount() > 0);
    if (handle === handleReminderInteraction) {
      assert.deepEqual(interaction.editReply.mock.calls[0].arguments[0], { components: [] });
    } else {
      assert.equal(interaction.editReply.mock.callCount(), 0);
      assert.equal(interaction.followUp.mock.calls[0].arguments[0].flags, MessageFlags.Ephemeral);
    }
  });
}
