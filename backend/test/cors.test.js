const { test } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const express = require('express');
const createCors = require('../config/cors');

const production = ['https://sbs-chi-ten.vercel.app', 'https://sbs.ind.in', 'https://www.sbs.ind.in'];
const local = ['http://localhost:5173', 'http://localhost:3000'];
const preview = 'https://sbs-preview.example.org';
const staging = { SBS_ENV: 'staging', STAGING_FRONTEND_ORIGIN: preview };

async function fixture(t, env) {
  const app = express();
  app.use(createCors(env));
  let hits = 0;
  app.all('/api/check', (req, res) => res.json({ hits: ++hits }));
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { server.close(); server.closeAllConnections(); });
  return {
    hits: () => hits,
    request(origin, method = 'GET', headers = {}) {
      return fetch('http://127.0.0.1:' + server.address().port + '/api/check', {
        method, headers: origin === undefined ? headers : { Origin: origin, ...headers },
      });
    },
  };
}

function credentialed(response, origin) {
  assert.equal(response.headers.get('access-control-allow-origin'), origin);
  assert.equal(response.headers.get('access-control-allow-credentials'), 'true');
  assert.match(response.headers.get('vary'), /\bOrigin\b/i);
}

for (const mode of [undefined, 'production', 'development', 'staging']) {
  test((mode || 'unset') + ' allows only its exact origins with credentials', async t => {
    const { request, hits } = await fixture(t, { ...staging, SBS_ENV: mode });
    const allowed = mode === 'staging' ? [preview] : mode === 'development' ? local : [...production, ...local];
    for (const origin of [...production, ...local, preview, 'https://other.vercel.app', 'null']) {
      const response = await request(origin, 'POST', { Cookie: 'test=1' });
      if (allowed.includes(origin)) {
        assert.equal(response.status, 200);
        credentialed(response, origin);
      } else {
        assert.equal(response.status, 403);
        assert.equal(response.headers.has('access-control-allow-origin'), false);
        assert.equal(response.headers.has('access-control-allow-credentials'), false);
      }
    }
    assert.equal(hits(), allowed.length);
  });
}

test('staging preflight permits bearer and JSON headers without invoking handlers', async t => {
  const { request, hits } = await fixture(t, staging);
  for (const method of ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']) {
    const headers = { 'Access-Control-Request-Method': method,
      'Access-Control-Request-Headers': 'Authorization,Content-Type' };
    const res = await request(preview, 'OPTIONS', headers);
    assert.equal(res.status, 204);
    credentialed(res, preview);
    assert.ok(res.headers.get('access-control-allow-methods').split(',').includes(method));
    assert.equal(res.headers.get('access-control-allow-headers'), 'Authorization,Content-Type');
    const denied = await request(preview + '.example.net', 'OPTIONS', headers);
    assert.equal(denied.status, 403);
    assert.equal(denied.headers.has('access-control-allow-origin'), false);
  }
  assert.equal(hits(), 0);
});

test('requests without Origin reach handlers without cross-origin permission', async t => {
  const { request } = await fixture(t, staging);
  const response = await request();
  assert.equal(response.status, 200);
  assert.equal(response.headers.has('access-control-allow-origin'), false);
});

test('staging configuration fails closed before startup without echoing input', () => {
  for (const value of [undefined, '', '*', 'null', 'http://staging.example.org', 'https://*.vercel.app',
    ...production, 'https://www.sbs.ind.in:8443', 'https://localhost', 'https://app.localhost',
    'https://127.0.0.1', 'https://[::1]', 'https://user@example.org', 'https://bad_host.example.org',
    preview + '/', preview + '/path', preview + '?test', preview + '#fragment', preview + ',https://other.org']) {
    assert.throws(() => createCors({ ...staging, STAGING_FRONTEND_ORIGIN: value }),
      { message: 'STAGING_FRONTEND_ORIGIN must be one canonical HTTPS staging origin' });
  }
  for (const SBS_ENV of ['', 'preview', 'STAGING', ' staging']) {
    assert.throws(() => createCors({ SBS_ENV }), /Invalid SBS_ENV/);
  }
});
