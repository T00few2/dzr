const Sentry = require("@sentry/node");

let shuttingDown = false;
const nextReport = new Map();

function markInteractionShutdown() {
  shuttingDown = true;
}

// The same click can reach two gateway sessions during a deployment.
// Only the session whose initial response Discord accepts may continue.
function handledAcknowledgementFailure(error, interaction, receivedAt) {
  const code = error?.code;
  if (code !== 10062 && code !== 40060) return false;

  const now = Date.now();
  const route = interaction.customId?.startsWith("signup_") ? "signup" : "other";
  const details = {
    code, route, shuttingDown,
    ageAtReceiptMs: receivedAt - interaction.createdTimestamp,
    elapsedMs: now - receivedAt,
    processAgeMs: Math.round(process.uptime() * 1000),
  };
  console.warn("Discord interaction acknowledgement rejected", details);

  // Keep the first sample per category per process each hour. Never send
  // the raw Discord exception, webhook URL, custom ID or member details.
  const key = [code, route, shuttingDown].join("-");
  if ((nextReport.get(key) ?? 0) <= now) {
    nextReport.set(key, now + 3600000);
    Sentry.captureMessage("Discord interaction acknowledgement rejected", {
      level: "warning",
      tags: { discord_code: String(code), interaction_route: route },
      contexts: { interaction: details },
      fingerprint: ["discord-acknowledgement", String(code)],
    });
  }
  return true;
}

module.exports = { markInteractionShutdown, handledAcknowledgementFailure };
