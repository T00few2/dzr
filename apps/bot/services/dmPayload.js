const { ActionRowBuilder, ButtonBuilder, ButtonStyle } = require("discord.js");
const { siteOrigin } = require("../constants.json");
const { dmCta } = require("./dmCta");

function dmPayload(content, keys, count, season, feedback = []) {
  for (const key of keys) {
    const cta = dmCta(content, key, siteOrigin, count, season);
    if (!cta) continue;
    const link = new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel(cta.label).setURL(cta.url);
    const components = [new ActionRowBuilder().addComponents(link), ...feedback];
    return { payload: { content: cta.content, components }, cta };
  }
  return { payload: feedback.length ? { content, components: feedback } : { content } };
}

function delivered(cta, sentAt) {
  if (!cta) return {};
  const { campaign, variant, season } = cta;
  const key = [campaign, season, variant].filter(Boolean).join("_");
  return { dmCtas: { [key]: { campaign, variant, season, sentAt } } };
}

module.exports = { dmPayload, delivered };
