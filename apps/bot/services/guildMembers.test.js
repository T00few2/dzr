const test = require("node:test");
const assert = require("node:assert/strict");
const { guildMembers } = require("./guildMembers");

test("complete caches serve ordinary reads but snapshots refresh", async () => {
  const cache = new Map([["1", {}]]);
  const guild = { memberCount: 1, members: { cache, fetch: async () => "fresh" } };
  assert.equal(await guildMembers(guild), cache);
  assert.equal(await guildMembers(guild, { fresh: true }), "fresh");
});

test("concurrent jobs share a single retry and release the request after failure", async () => {
  let calls = 0;
  const timeout = Object.assign(new Error("timeout"), { code: "GuildMembersTimeout" });
  const guild = { memberCount: 2, members: { cache: new Map(), fetch: async () => {
    calls++;
    throw calls <= 2 ? timeout : new Error("offline");
  } } };
  await Promise.all([guildMembers(guild), guildMembers(guild)].map(p => assert.rejects(p, timeout)));
  assert.equal(calls, 2);
  await assert.rejects(guildMembers(guild), /offline/);
  assert.equal(calls, 3);
});
