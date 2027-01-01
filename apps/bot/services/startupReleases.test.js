const assert = require("node:assert/strict");
const test = require("node:test");
const { startReleaseChecks } = require("./startupReleases");

const minute = 60_000;

function setup(t, getBotVersion = () => "commit") {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  const receipts = new Map();
  const versions = { api: "revision", website: "deployment" };
  const send = t.mock.fn(async ({ nonce }) => ({ id: nonce }));
  const channel = { isSendable: () => true, guildId: "guild", send };
  const options = {
    client: { channels: { fetch: async () => channel } },
    db: {
      collection: () => ({ doc: (key) => ({
        get: async () => ({ data: () => receipts.get(key) }),
        set: async (value) => receipts.set(key, value),
      }) }),
    },
    channelId: "it", guildId: "guild", getBotVersion, websiteUrl: "website", apiUrl: "api",
    fetchImpl: async (service) => ({
      ok: !!versions[service], json: async () => ({ service, version: versions[service] }),
    }),
  };
  async function advance(ms = 0) {
    t.mock.timers.tick(ms);
    await new Promise((resolve) => setImmediate(resolve));
  }
  return { start: () => startReleaseChecks(options), advance, channel, versions, receipts, send };
}

test("each service announces its first new version immediately", async (t) => {
  const { start, advance, versions, receipts, send } = setup(t);
  receipts.set("it_website_old", { messageId: "previous" });
  versions.website = "old";
  start();
  await advance();
  assert.equal(send.mock.callCount(), 2);
  assert.match(send.mock.calls[0].arguments[0].content, /Slash-kommandoerne.*commit/s);
  assert.match(send.mock.calls[1].arguments[0].content, /API’et.*revision/s);
  versions.website = "deployment";
  versions.api = "another";
  await advance(minute);
  assert.equal(send.mock.callCount(), 3);
  assert.match(send.mock.calls[2].arguments[0].content, /Hjemmesiden.*deployment/s);
  const keys = ["it_bot_commit", "it_api_revision", "it_website_deployment"];
  for (const [index, key] of keys.entries()) {
    const [message] = send.mock.calls[index].arguments;
    assert.deepEqual(message.allowedMentions, { parse: [] });
    assert.equal(message.enforceNonce, true);
    assert.equal(receipts.get(key).messageId, message.nonce);
  }
  await advance(15 * minute);
  assert.equal(send.mock.callCount(), 3);
});

test("pending registration does not delay announcements and checks expire after 15 minutes", async (t) => {
  const registration = Promise.withResolvers();
  const { start, advance, versions, receipts, send } = setup(t, () => registration.promise);
  receipts.set("it_api_revision", { messageId: "previous" });
  versions.website = null;
  start();
  await advance();
  versions.website = "deployment";
  await advance(minute);
  assert.equal(send.mock.callCount(), 1);
  assert.equal(send.mock.calls[0].arguments[0].content, "✅ Hjemmesiden er live i produktion.\nVersion `deployment`");
  await advance(14 * minute);
  versions.api = "late";
  registration.resolve("late");
  await advance(minute);
  assert.equal(send.mock.callCount(), 1);
});

test("skip versions announced elsewhere while fetching the channel", async (t) => {
  const { start, advance, receipts, versions, send, channel } = setup(t);
  receipts.set("it_bot_commit", { messageId: "previous" });
  versions.api = null;
  channel.isSendable = () => {
    receipts.set("it_website_deployment", { messageId: "other" });
    return true;
  };
  start();
  await advance();
  await advance(15 * minute);
  assert.equal(send.mock.callCount(), 0);
});

test("a wrong guild blocks sending until the channel is valid", async (t) => {
  t.mock.method(console, "error", () => {});
  const { start, advance, channel, receipts, send } = setup(t);
  channel.guildId = "other";
  start();
  await advance();
  assert.equal(send.mock.callCount(), 0);
  assert.equal(receipts.size, 0);
  channel.guildId = "guild";
  await advance(minute);
  assert.equal(send.mock.callCount(), 3);
});
