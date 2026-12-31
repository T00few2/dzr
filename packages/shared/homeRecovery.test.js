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
  recoverHome({ ...event, error: new Error(event.error.message) });
  recoverHome({ ...event, error: new TypeError("Cannot read properties of null (reading 'appendChild')") });
  recoverHome({ ...event, error: new TypeError('can\'t access property "removeChild", node is undefined') });
  recoverHome({ ...event, error: new TypeError('node.parentNode is null') });
  assert.equal(reload.mock.callCount(), 0);
  for (const message of [
    event.error.message,
    "Cannot read properties of null (reading 'removeChild')",
    'n.stateNode.parentNode is null',
    `can't access property "removeChild", (intermediate value).parentNode is null`,
  ]) {
    storage.clear();
    reload.mock.resetCalls();
    const failure = { ...event, error: new TypeError(message) };
    recoverHome(failure);
    recoverHome(failure);
    assert.equal(reload.mock.callCount(), 1, message);
  }
});
