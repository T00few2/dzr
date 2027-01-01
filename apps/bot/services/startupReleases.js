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

async function announce({ client, guildId, channelId }, service, version, receipt, key, isStopped) {
  const channel = await client.channels.fetch(channelId);
  if (!channel?.isSendable() || channel.guildId !== guildId) throw new Error("Invalid release notification channel");

  // Another instance may have announced this version while we fetched the channel.
  if ((await receipt.get()).data()?.messageId || isStopped()) return;

  const message = await channel.send({
    content: `✅ ${descriptions[service]}\nVersion \`${version}\``,
    allowedMentions: { parse: [] },
    nonce: createHash("sha256").update(key).digest("hex").slice(0, 24),
    enforceNonce: true,
  });
  await receipt.set({ messageId: message.id });
}

function startReleaseChecks(options) {
  const { db, channelId, getBotVersion, apiUrl, websiteUrl, fetchImpl = fetch } = options;
  const sources = { bot: getBotVersion };
  if (apiUrl) sources.api = () => readVersion(apiUrl, "api", fetchImpl);
  if (websiteUrl) sources.website = () => readVersion(websiteUrl, "website", fetchImpl);

  const services = Object.keys(sources);
  const done = new Set();
  const checking = new Set();
  let stopped = false;
  const deadline = setTimeout(stop, 15 * 60_000);

  function stop() {
    stopped = true;
    clearTimeout(deadline);
    clearInterval(timer);
  }

  async function check(service) {
    if (stopped || checking.has(service) || done.has(service)) return;
    checking.add(service);
    try {
      const version = await sources[service]();
      if (!version || stopped) return;
      const key = `${channelId}_${service}_${version}`;
      const receipt = db.collection("production_release_notices").doc(key);
      const announced = (await receipt.get()).data()?.messageId;
      if (stopped) return;
      // Only the bot knows its target version. Public endpoints may still serve an old release.
      if (announced && service !== "bot") return;
      if (!announced) await announce(options, service, version, receipt, key, () => stopped);
      done.add(service);
      if (done.size === services.length) stop();
    } catch (error) {
      console.error(`Could not check ${service} release:`, error.message);
    } finally {
      checking.delete(service);
    }
  }

  function poll() {
    services.forEach(check);
  }

  const timer = setInterval(poll, 60_000);
  poll();
  return stop;
}

module.exports = { startReleaseChecks };
