const test = require("node:test");
const assert = require("node:assert/strict");
const { formatStats } = require("./formatStats");

test("aligns counts by column and lists closed DMs separately", () => {
  const intro = { sent: 120, engaged: 25, converted: 0, silent: 58, failed: 2 };
  const output = formatStats({
    intro,
    connect_intervals: { sent: 123456, engaged: 37, converted: 0, silent: 127, failed: 0 },
  }, 1, { paused: true, published: [{ kind: "newFeatures", at: new Date(1700000000000), channelId: "123" }] }, 2);
  const [, header, coach, introLine] = output.split("```")[1].split("\n");
  assert.match(coach, /^DZR Coach +123456 +37 +0 +127$/);
  assert.match(introLine, /^Intro +120 +25 +0 +58$/);
  assert.equal(header.length, coach.length);
  assert.equal(header.length, introLine.length);
  assert.match(output, /Lukkede DM’er\*\* · Intro 2\n/);
  assert.match(output, /mindst 1 dag\./);
  assert.match(output, /På pause/);
  assert.match(output, /Nyt i botten og på hjemmesiden\*\* · <t:1700000000:R> i <#123>/);
});

test("handles empty stats and posts", () => {
  const output = formatStats({}, 3, {}, 0);
  assert.match(output, /Ingen DM’er/);
  assert.match(output, /Ingen bot-opslag/);
});
