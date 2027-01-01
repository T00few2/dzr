const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { MessageFlags } = require("discord.js");
const scores = require("./quizLeaderboard");

test("quiz clicks acknowledge before scoring and keep failed guesses private", async t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const route = { id: 1, name: "Hill", world: "test", stravaSegmentId: "test-route" };
  const routes = [route, { ...route, id: 2, name: "Flat" }];
  require.cache[require.resolve("./zwiftCatalog")] = { loaded: true, exports: {
    loadZwiftCatalog: async () => {}, getZwiftCatalog: () => ({ routes }),
  } };
  require.cache[require.resolve("../utils/routeMapRenderer")] = { loaded: true, exports: {
    renderRouteSilhouette: () => Buffer.from("image"),
  } };
  const score = t.mock.method(scores, "recordQuizGuess", async () => ({ score: 1, delta: 1 }));
  t.mock.method(scores, "loadLeaderboard", async () => []);
  const { handleQuizButton, postQuiz } = require("./quizService");
  const random = t.mock.method(Math, "random", () => 0);
  const exists = t.mock.method(fs, "existsSync", () => true);
  const read = t.mock.method(fs, "readFileSync", () => JSON.stringify(Array(12).fill([0, 0])));
  let buttons;
  const edit = t.mock.fn();
  await postQuiz({ id: "1", send: async payload => {
    buttons = payload.components[0].components.map(button => button.toJSON());
    return { id: "2", editable: true, edit };
  } });
  for (const stub of [random, exists, read]) stub.mock.restore();
  const click = (id, label) => ({
    customId: buttons.find(b => b.label === label).custom_id,
    user: { id }, deferUpdate: async () => {}, followUp: t.mock.fn(),
  });

  const guess = click("3", "Flat");
  const expired = Object.assign(new Error("Expired"), { code: 10062 });
  await assert.rejects(handleQuizButton({ ...guess, deferUpdate: async () => { throw expired; } }), expired);
  assert.equal(score.mock.callCount(), 0);
  const ack = Promise.withResolvers();
  const pending = handleQuizButton({ ...guess, deferUpdate: () => ack.promise });
  assert.equal(score.mock.callCount(), 0);
  ack.resolve();
  await pending;
  assert.equal(guess.followUp.mock.calls[0].arguments[0].flags, MessageFlags.Ephemeral);
  await handleQuizButton(guess);
  assert.equal(score.mock.callCount(), 1);
  assert.match(guess.followUp.mock.calls[1].arguments[0].content, /already guessed/);

  const errors = t.mock.method(console, "error", () => {});
  const failed = click("5", "Flat");
  failed.followUp = async () => { throw new Error("Webhook unavailable"); };
  await handleQuizButton(failed);
  assert.equal(errors.mock.callCount(), 1);
  assert.equal(edit.mock.callCount(), 0);

  const winner = click("4", "Hill");
  await handleQuizButton(winner);
  const result = winner.followUp.mock.calls[0].arguments[0];
  assert.match(result.content, /Correct!/);
  assert.equal(result.flags, undefined);
  assert.equal(edit.mock.callCount(), 1);
});
