const test = require("node:test");
const assert = require("node:assert/strict");
const { ButtonStyle } = require("discord.js");
const { siteOrigin } = require("../constants.json");
const { dmPayload } = require("./dmPayload");
const { dmCta } = require("./dmCta");
const { buildMessage } = require("./onboardingDm");
const { reminderText, handleReminderInteraction, COLLECTION } = require("./announcer/dmReminders");
const { fakeDb } = require("./announcer/testDb");

for (const [step, campaign, path] of [
  ["become_club_member", "join", "/join"],
  ["link_zwift_id_join", "link_zwift_id", "/join/zwift-id"],
  ["connect_intervals", "connect_intervals", "/members-zone/my-pages/coach"],
  ["renew_membership", "renewal", "/members-zone/my-pages/membership"],
]) {
  const renewal = campaign === "renewal";
  for (const index of campaign === "join" ? [0] : [0, 1, 2]) {
    test(`${campaign} variant ${index} has a single native CTA`, () => {
      const count = renewal ? index + 1 : index;
      const text = count ? reminderText(step, undefined, 2027) : buildMessage([step], {});
      const { payload } = dmPayload(text, [step], count, renewal ? 2027 : null);
      assert.doesNotMatch(payload.content, /https?:|utm_|\{year\}/);
      assert.match(payload.content, /DZR’s hjemmeside/);
      assert.equal(payload.components.length, 1);
      const button = payload.components[0].toJSON().components[0];
      assert.equal(button.style, ButtonStyle.Link);
      if (campaign === "join") assert.equal(button.label, "Bliv ⭐ Klub Medlem");
      if (campaign === "connect_intervals") {
        assert.match(payload.content, /Som ⭐ Klub Medlem kan du bruge DZR Coach/);
        assert.match(payload.content, /\/coach[\s\S]*intervals\.icu/);
        assert.equal(button.label, "📊 Forbind Intervals.icu");
      }
      const url = new URL(button.url);
      assert.equal(url.origin + url.pathname, siteOrigin + path);
      assert.deepEqual(Object.fromEntries(url.searchParams), {
        utm_source: "dzrbot", utm_medium: "discord_dm", utm_campaign: campaign,
        utm_content: index ? `reminder_${index}` : "initial", ...(renewal && { dm_year: "2027" }),
      });
    });
  }
}

test("custom template preserves functional parameters, fragment and surrounding text", () => {
  const origin = "http://localhost:3000";
  const make = url => dmCta(`Se <${url}> nu`, "become_club_member", origin);
  const cta = make(origin + "/join?tab=2&utm_source=old&utm_source=again#fee");
  assert.equal(cta.content, "Se DZR’s hjemmeside nu");
  assert.equal(new URL(cta.url).hash, "#fee");
  assert.equal(new URL(cta.url).searchParams.get("tab"), "2");
  assert.equal(new URL(cta.url).searchParams.getAll("utm_source").length, 1);
  assert.deepEqual(make(cta.url), cta);
});

test("unknown, ambiguous and security-sensitive templates are unchanged", () => {
  for (const content of [
    "https://discord.gg/example", "https://vipps.no/join", siteOrigin + ".evil.test/join",
    siteOrigin + "/join?signature=secret", siteOrigin + "/join?token=abc", siteOrigin + "/join#access_token=secret",
    siteOrigin + "/api/oauth", siteOrigin + "/join/code", "https://%", "Hej <#123>",
    `[${siteOrigin}/join](https://other.example)`, `[Her](${siteOrigin}/join)`,
  ]) assert.deepEqual(dmPayload(content, ["become_club_member"]).payload, { content });
});

test("feedback removes controls but keeps the link, including on stop; old messages still work", async () => {
  const db = fakeDb();
  const step = "renew_membership";
  const { payload } = dmPayload(reminderText(step), [step], 1, 2027);
  const [link] = payload.components.map(row => row.toJSON());
  for (const action of ["done", "stop"]) {
    for (const rows of [[link], []]) {
      await handleReminderInteraction({
        user: { id: "42" }, customId: `annrem:${action}:${step}`,
        message: { components: [...rows, { components: [{ style: ButtonStyle.Success }] }] },
        update: async patch => assert.deepEqual(patch.components, rows),
        followUp: async ({ content }) => assert.ok(content),
      }, { db });
    }
  }
  const entry = db.docs.get(`${COLLECTION}/42`).reminders[step];
  assert.ok(entry.clickedAt && entry.snoozedAt);
});

test("Coach setup and settings keep their destinations and use link buttons", () => {
  const { coachSetupPointerText, coachSetupNudgeText, MY_PAGES_COACH_URL, SETUP_URL } = require("./coachHowItWorks");
  for (const [step, text, destination] of [
    ["coach_setup", coachSetupPointerText(), SETUP_URL],
    ["coach_setup", coachSetupNudgeText(), SETUP_URL],
    ["coach_settings", `<${MY_PAGES_COACH_URL}>`, MY_PAGES_COACH_URL],
  ]) {
    const { payload } = dmPayload(text, [step]);
    const url = new URL(payload.components[0].components[0].data.url);
    assert.equal(url.searchParams.get("utm_campaign"), step);
    assert.equal(url.searchParams.get("tab"), new URL(destination).searchParams.get("tab"));
    assert.equal(url.pathname, new URL(destination).pathname);
    assert.doesNotMatch(payload.content, /https?:|utm_/);
  }
});
