const { setTimeout: sleep } = require("node:timers/promises");

const pending = new WeakMap();

// Share the gateway chunk request across jobs. Never substitute a partial cache on timeout.
async function guildMembers(guild, { fresh = false } = {}) {
  const active = pending.get(guild);
  if (active) return active;
  const { cache } = guild.members;
  if (!fresh && cache && cache.size === guild.memberCount) return cache;

  const request = fetchAll(guild).finally(() => pending.delete(guild));
  pending.set(guild, request);
  return request;
}

async function fetchAll(guild) {
  try {
    return await guild.members.fetch();
  } catch (error) {
    // discord.js already waits up to two minutes. Allow only one delayed retry.
    if (error.code !== "GuildMembersTimeout") throw error;
    await sleep(1000);
    return guild.members.fetch();
  }
}

module.exports = { guildMembers };
