// Only known template destinations. Never pass arbitrary chat or OAuth links here.
const actions = {
  become_club_member: ["join", "/join", "⭐ Bliv klubmedlem"],
  link_zwift_id_join: ["link_zwift_id", "/join/zwift-id", "🔗 Tilknyt Zwift ID"],
  renew_membership: ["renewal", "/members-zone/my-pages/membership", "💚 Forny medlemskab"],
  connect_intervals: ["connect_intervals", "/members-zone/my-pages/coach", "📊 Forbind Intervals.icu"],
  coach_setup: ["coach_setup", "/intervals/connected", "🚴 Indstil DZR Coach"],
  coach_settings: ["coach_settings", "/members-zone/my-pages", "⚙️ Åbn Coach på Mine sider"],
};

const variants = ["initial", ...Array.from({ length: 10 }, (_, i) => `reminder_${i + 1}`)];
const simpleFragment = /^#[a-zA-Z0-9_-]+$/;

function dmUtm(campaign, variant) {
  return { utm_source: "dzrbot", utm_medium: "discord_dm", utm_campaign: campaign, utm_content: variant };
}

// count is the newly claimed count. Renewal has no separate onboarding send.
function dmCta(content, step, origin, count = 0, season = null) {
  if (!Object.hasOwn(actions, step)) return null;
  try {
    const [campaign, path, label] = actions[step];
    const index = campaign === "renewal" ? Math.max(0, count - 1) : count;
    if (!Number.isInteger(index) || index < 0 || index >= variants.length) return null;
    const variant = variants[index];
    const links = content.match(/https?:\/\/[^\s<>]+/g);
    if (links?.length !== 1) return null;
    const raw = links[0];
    const url = new URL(raw);
    if (!["https:", "http:"].includes(url.protocol)) return null;
    if (url.origin !== new URL(origin).origin || url.pathname !== path || url.username || url.password) return null;
    // Allow only known functional parameters. Unknown parameters might be signatures or secrets.
    const utm = dmUtm(campaign, variant);
    for (const key of url.searchParams.keys()) {
      if (key !== "tab" && !(key === "dm_year" && campaign === "renewal") && !Object.hasOwn(utm, key)) return null;
    }
    if (url.hash && !simpleFragment.test(url.hash)) return null;
    for (const [key, value] of Object.entries(utm)) url.searchParams.set(key, value);
    if (campaign === "renewal" && Number.isInteger(season)) url.searchParams.set("dm_year", String(season));
    if (url.href.length > 512) return null;
    const target = content.includes(`<${raw}>`) ? `<${raw}>` : raw;
    const before = content.slice(0, content.indexOf(target));
    if (before && !/\s$/.test(before)) return null;
    const body = content.replace(target, "DZR’s hjemmeside").trim();
    return { content: body, url: url.href, label, campaign, variant, season };
  } catch {
    return null;
  }
}

// Read only known fields. Campaign links may acquire extra query keys in transit.
function visitProperties(path, search, hash) {
  const campaign = search.get("utm_campaign");
  if (search.has("token")) return;
  if (!campaign || !Object.values(actions).some(([name, target]) => name === campaign && target === path)) return;
  if (hash && !simpleFragment.test(hash)) return;
  const dm = dmUtm(campaign, "initial");
  for (const key of [...Object.keys(dm), "dm_year", "tab"]) {
    if (search.getAll(key).length > 1) return;
  }
  const source = search.get("utm_source");
  const medium = search.get("utm_medium");
  if (!(source === dm.utm_source && (medium === dm.utm_medium || medium === "discord_channel")) &&
      !(source === "facebook" && (medium === "social" || medium === "paid_social"))) return;
  const content = search.get("utm_content");
  if (content && !variants.includes(content)) return;
  const year = search.get("dm_year");
  if (year !== null && (campaign !== "renewal" || !/^20\d\d$/.test(year))) return;
  return { source, medium, campaign, ...(content && { content }), ...(year && { year }) };
}

module.exports = { dmCta, dmUtm, visitProperties };
