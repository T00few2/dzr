const test = require('node:test');
const assert = require('node:assert/strict');
const { compile } = require('./test-support/membership');
const { loadCommonJs } = require('../../apps/bot/services/test-support/verification');
const { dmCta } = require('./dmCta');

function fixture(url) {
  const events = [];
  const previous = { current: null };
  const mod = loadCommonJs(compile('lib/useExternalUtmVisit'), {
    '@vercel/analytics': { track: (...args) => events.push(args) },
    'next/navigation': { usePathname: () => url.pathname },
    react: { useRef: () => previous, useEffect: effect => effect() },
  }, { window: { location: url } });
  mod.useExternalUtmVisit();
  mod.useExternalUtmVisit();
  return events;
}

test('real renewal links emit one visit per mount, with the season and no identity', () => {
  const site = 'https://example.test';
  const link = dmCta(site + '/members-zone/my-pages/membership', 'renew_membership', site, 2, 2027);
  assert.deepEqual(fixture(new URL(link.url)), [['ext_utm_visit', {
    source: 'dzrbot', medium: 'discord_dm', campaign: 'renewal', content: 'reminder_1', year: '2027',
  }]]);
});

test('accept known channel and social campaigns, skip unrelated or sensitive links', () => {
  const base = 'https://example.test/join?utm_source=facebook&utm_medium=paid_social&utm_campaign=join';
  assert.equal(fixture(new URL(base)).length, 1);
  assert.equal(fixture(new URL(base.replace('facebook', 'dzrbot').replace('paid_social', 'discord_channel'))).length, 1);
  for (const suffix of ['&utm_content=alice', '&token=secret', '&utm_source=other', '#access_token=secret']) {
    assert.deepEqual(fixture(new URL(base + suffix)), []);
  }
  assert.deepEqual(fixture(new URL(base.replace('/join?', '/login?'))), []);
  assert.deepEqual(fixture(new URL('https://example.test/join')), []);
});
