const test = require('node:test');
const assert = require('node:assert/strict');
const { loadCommonJs } = require('../../apps/bot/services/test-support/verification');
const { compile } = require('./test-support/membership');

test('only the detached React head error on the homepage gets one reload per tab', () => {
  const reload = test.mock.fn();
  const location = { origin: 'https://example.org', pathname: '/admin', reload };
  const storage = new Map();
  const sessionStorage = { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value) };
  const { recoverHome } = loadCommonJs(compile('lib/homeRecovery'), {}, { location, sessionStorage });
  const event = {
    error: new TypeError("null is not an object (evaluating '(n=n.stateNode).parentNode.removeChild')"),
    filename: location.origin + '/_next/static/chunks/react.js',
  };
  recoverHome(event);
  location.pathname = '/';
  recoverHome({ ...event, filename: 'https://other.example/_next/static/script.js' });
  recoverHome({ ...event, error: new TypeError('unrelated') });
  assert.equal(reload.mock.callCount(), 0);
  recoverHome(event);
  recoverHome(event);
  assert.equal(reload.mock.callCount(), 1);
});
