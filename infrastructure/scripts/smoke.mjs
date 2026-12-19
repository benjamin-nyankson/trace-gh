#!/usr/bin/env node
// Release smoke test: one synthetic user's journey against a running TraceGH.
// Usage: node infrastructure/scripts/smoke.mjs [webOrigin]   (default http://localhost:3000)
// Goes through the web app's same-origin /api proxy, as a browser does. Creates one
// throwaway account (smoke-<random>@example.test) and deletes it again at the end.
// No dependencies; Node 24+.

const origin = (process.argv[2] ?? 'http://localhost:3000').replace(/\/$/, '');
const api = `${origin}/api/v1`;
const cookies = new Map();
let csrf = '';
let failures = 0;

function remember(response) {
  for (const line of response.headers.getSetCookie()) {
    const [pair] = line.split(';');
    const index = pair.indexOf('=');
    const name = pair.slice(0, index).trim();
    const value = pair.slice(index + 1).trim();
    if (value === '' || /max-age=0/i.test(line)) cookies.delete(name);
    else cookies.set(name, value);
  }
}

async function call(method, path, body) {
  const headers = { Origin: origin, Accept: 'application/json' };
  if (cookies.size > 0) {
    headers.Cookie = [...cookies].map(([k, v]) => `${k}=${v}`).join('; ');
  }
  if (method !== 'GET') headers['x-csrf-token'] = csrf;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const response = await fetch(`${api}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    redirect: 'manual',
  });
  remember(response);
  const text = await response.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  return { status: response.status, json, headers: response.headers };
}

function check(name, ok, detail = '') {
  if (!ok) failures += 1;
  process.stdout.write(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}\n`);
}

const page = await fetch(`${origin}/login`);
check('web: sign-in page loads', page.status === 200, String(page.status));
check(
  'web: nonce Content Security Policy',
  /script-src[^;]*'nonce-/.test(page.headers.get('content-security-policy') ?? ''),
);

const health = await call('GET', '/health');
check('api: health through the web proxy', health.status === 200, String(health.status));
const ready = await call('GET', '/ready');
check('api: database ready', ready.status === 200, String(ready.status));
check('api: responses are not cached', ready.headers.get('cache-control') === 'no-store');

const token = await call('GET', '/auth/csrf');
csrf = token.json?.data?.csrfToken ?? '';
check('auth: CSRF token issued', token.status === 200 && csrf.length > 0);

const email = `smoke-${crypto.randomUUID().slice(0, 8)}@example.test`;
const password = `smoke ${crypto.randomUUID()}`;
const registered = await call('POST', '/auth/register', {
  email,
  password,
  displayName: 'Smoke Test',
});
check('auth: register', registered.status === 201, String(registered.status));

const me = await call('GET', '/me');
check('auth: signed in after register', me.status === 200 && me.json?.data?.email === email);

const refreshedCsrf = await call('GET', '/auth/csrf');
csrf = refreshedCsrf.json?.data?.csrfToken ?? csrf;

const lookup = await call('POST', '/numbers/lookup', { number: '024 000 0000' });
check(
  'numbers: lookup returns a result',
  lookup.status === 200 && typeof lookup.json?.data === 'object',
  String(lookup.status),
);

const dashboard = await call('GET', '/dashboard');
check('dashboard: own overview', dashboard.status === 200, String(dashboard.status));

const scenario = await call('POST', '/simulation/scenarios', {
  name: 'Smoke scenario',
  template: 'DENSE_URBAN',
  seed: 1042,
});
check('lab: create synthetic scenario', scenario.status === 201, String(scenario.status));

const admin = await call('GET', '/admin/overview');
check('authz: admin route refused for a normal user', admin.status === 403, String(admin.status));

const removed = await call('DELETE', '/me', { password, confirmation: 'DELETE MY ACCOUNT' });
check('privacy: account deleted', removed.status === 204, String(removed.status));
const after = await call('GET', '/me');
check('privacy: signed out after deletion', after.status === 401, String(after.status));

process.stdout.write(
  failures === 0 ? '\nSmoke test passed.\n' : `\nSmoke test failed: ${failures} check(s).\n`,
);
process.exit(failures === 0 ? 0 : 1);
