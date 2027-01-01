const { createHash } = require("node:crypto");

async function readVersion(url, service, fetchImpl) {
  try {
    const response = await fetchImpl(url, { redirect: "error", cache: "no-store", signal: AbortSignal.timeout(15_000) });
    if (!response.ok) return null;
    const { service: reportedService, version } = await response.json();
    if (reportedService === service && typeof version === "string" && /^[A-Za-z0-9._-]{1,128}$/.test(version)) return version;
  } catch {
    // A component that is still rolling out can be picked up at the next check.
  }
  return null;
}

const descriptions = {
  bot: "Discord-botten er online. Slash-kommandoerne er registreret hos Discord.",
  api: "API’et er live i produktion.",
  website: "Hjemmesiden er live i produktion.",
};

function startReleaseChecks({ client, db, guildId, channelId, getBotVersion, apiUrl, websiteUrl, fetchImpl = fetch }) {
  const pending = new Map([["bot", getBotVersion]]);
  if (apiUrl) pending.set("api", () => readVersion(apiUrl, "api", fetchImpl));
  if (websiteUrl) pending.set("website", () => readVersion(websiteUrl, "website", fetchImpl));

  const checking = new Set();

  const deadline = setTimeout(stop, 15 * 60_000);

  function stop() {
    pending.clear();
    clearTimeout(deadline);
    clearInterval(timer);
  }

  async function check(getVersion, service) {
    if (checking.has(service)) return;
    checking.add(service);
    try {
      const version = await getVersion();
      if (!version || !pending.has(service)) return;

      const channel = await client.channels.fetch(channelId);
      if (!channel?.isSendable() || channel.guildId !== guildId) throw new Error("Invalid release notification channel");

      const key = `${channelId}_${service}_${version}`;
      const receipt = db.collection("production_release_notices").doc(key);
      const announced = (await receipt.get()).data()?.messageId;
      if (!pending.has(service)) return;

      // Public endpoints may still serve an old release. The bot knows its target version.
      if (announced && service !== "bot") return;
      if (!announced) {
        const message = await channel.send({
          content: `✅ ${descriptions[service]}\nVersion \`${version}\``,
          allowedMentions: { parse: [] },
          nonce: createHash("sha256").update(key).digest("hex").slice(0, 24),
          enforceNonce: true,
        });
        await receipt.set({ messageId: message.id });
      }
      pending.delete(service);
      if (!pending.size) stop();
    } catch (error) {
      console.error(`Could not check ${service} release:`, error.message);
    } finally {
      checking.delete(service);
    }
  }

  const timer = setInterval(() => pending.forEach(check), 60_000);
  pending.forEach(check);
  return stop;
}

module.exports = { startReleaseChecks };
