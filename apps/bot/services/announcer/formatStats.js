const { toMs } = require("./pacing");

const steps = {
  link_zwift_id_channel: "Zwift ID",
  link_zwift_id_join: "ID (/join)",
  meet_verification: "Verificering",
  become_club_member: "Bliv medlem",
  club_role_pending: "Afvent rolle",
  connect_intervals: "DZR Coach",
  join_companion: "Companion",
  intro: "Intro",
  join: "Velkomst",
  renew_membership: "Fornyelse",
};

const topics = {
  upcomingClubEvents: "Kommende arrangementer",
  newFeatures: "Nye funktioner",
  unlinkedZwiftId: "Manglende Zwift ID",
  notInCompanionClub: "Companion-klubben",
  dmUnseen: "Tjek dine DM’er",
  featureSpotlight: "Udvalgt funktion",
  evergreen: "Fast opslag",
};

function formatStats(rows, days, state, openCount) {
  const entries = Object.entries(rows)
    .sort((a, b) => b[1].sent - a[1].sent)
    .map(([step, row]) => [steps[step] || step, row]);
  const lines = ["## DM’er fra botten"];
  if (entries.length) {
    const table = [
      ["Type", "Sendt", "Svar", "Udf.", "Tavse"],
      ...entries.map(([name, row]) => [name, row.sent, row.engaged, row.converted, row.silent]),
    ];
    const widths = table[0].map((_, i) => Math.max(...table.map(row => String(row[i]).length)));
    const closed = entries.filter(([, row]) => row.failed).map(([name, row]) => name + " " + row.failed);
    lines.push(
      "```",
      ...table.map(([name, ...counts]) => [
        name.padEnd(widths[0]),
        ...counts.map((count, i) => String(count).padStart(widths[i + 1])),
      ].join(" ")),
      "```",
      "**Lukkede DM’er** · " + (closed.join(" · ") || "0"),
      "-# Svar = svar eller klik på en knap. Udf. = gennemført trin.",
      `-# Tavse = ingen reaktion eller gennemførelse efter mindst ${days} ${days === 1 ? "dag" : "dage"}. Beskeden kan være læst.`,
    );
  } else {
    lines.push("Ingen DM’er registreret endnu.");
  }

  lines.push("## Seneste opslag" + (state.paused ? " · ⏸️ På pause" : ""), `Åbne udkast: **${openCount}**`);
  const recent = (state.published || []).slice(-5).reverse();
  if (!recent.length) lines.push("Ingen bot-opslag endnu.");
  for (const { kind, at, channelId } of recent) {
    const ms = toMs(at);
    const time = ms ? `<t:${Math.floor(ms / 1000)}:R>` : "ukendt tidspunkt";
    lines.push(`• **${topics[kind] || kind}** · ${time} i <#${channelId}>`);
  }
  return lines.join("\n").slice(0, 2000);
}

module.exports = { formatStats };
