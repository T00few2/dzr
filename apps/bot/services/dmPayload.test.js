const test = require("node:test");
const assert = require("node:assert/strict");
const { siteOrigin } = require("../constants.json");
const { dmPayload } = require("./dmPayload");
const { dmCta } = require("./dmCta");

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
