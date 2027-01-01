const test = require('node:test');
const assert = require('node:assert/strict');
const { compile } = require('./test-support/membership');
const { loadCommonJs } = require('../../apps/bot/services/test-support/verification');

test('join links distinguish website placement and signup start without blocking navigation', () => {
  const events = [];
  const analytics = { track: (...args) => events.push(args) };
  const { trackJoinCta } = loadCommonJs(compile('lib/trackJoinCta'), { '@vercel/analytics': analytics });
  trackJoinCta('home');
  trackJoinCta('join');
  assert.deepEqual(events, [
    ['web_cta_click', { placement: 'home', action: 'join' }],
    ['web_cta_click', { placement: 'join', action: 'start_signup' }],
  ]);
  analytics.track = () => { throw Error('unavailable'); };
  assert.doesNotThrow(() => trackJoinCta('about'));
});
