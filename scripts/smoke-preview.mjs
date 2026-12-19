import assert from 'node:assert/strict';
import { request as httpRequest } from 'node:http';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';

const port = 4178;
const server = spawn(process.execPath, [
  'node_modules/vite/bin/vite.js',
  'preview',
  '--host',
  '127.0.0.1',
  '--port',
  String(port),
  '--strictPort',
], {
  stdio: 'ignore',
  env: {
    ...process.env,
    BYMEVPN_ALLOWED_HOSTS: 'bymevpn.duckdns.org,my.bymevpn.duckdns.org,app.bymevpn.duckdns.org',
    BYMEVPN_ENABLE_MOCK_API: '0',
  },
});

function request(path, host = '127.0.0.1') {
  return new Promise((resolve, reject) => {
    const req = httpRequest({
      hostname: '127.0.0.1',
      port,
      path,
      headers: { Host: host },
    }, (response) => {
      let body = '';
      response.setEncoding('utf8');
      response.on('data', (chunk) => { body += chunk; });
      response.on('end', () => resolve({
        status: response.statusCode,
        contentType: response.headers['content-type'] || '',
        setCookie: response.headers['set-cookie'] || null,
        body,
      }));
    });
    req.on('error', reject);
    req.end();
  });
}

const assertOk = (response, label) => {
  assert.equal(response.status, 200, `${label}: expected HTTP 200, received ${response.status}`);
};

try {
  let ready = false;
  for (let attempt = 0; attempt < 50; attempt += 1) {
    if (server.exitCode !== null) throw new Error('Vite preview exited before becoming ready');
    try {
      const response = await request('/');
      if (response.status === 200) {
        ready = true;
        break;
      }
    } catch {
      await delay(200);
    }
    await delay(200);
  }
  assert.ok(ready, 'Vite preview did not start');

  const cases = [
    ['main', '/', 'bymevpn.duckdns.org', /ByMeVPN — VPN в Telegram/],
    ['cabinet root on main host', '/my/', 'bymevpn.duckdns.org', /ByMeVPN — личный кабинет/],
    ['cabinet root without trailing slash', '/my', 'bymevpn.duckdns.org', /ByMeVPN — личный кабинет/],
    ['cabinet connect route on main host', '/my/connect', 'bymevpn.duckdns.org', /ByMeVPN — личный кабинет/],
    ['cabinet profile route on main host', '/my/profile', 'bymevpn.duckdns.org', /ByMeVPN — личный кабинет/],
    ['cabinet pay route on main host', '/my/pay', 'bymevpn.duckdns.org', /ByMeVPN — личный кабинет/],
    ['cabinet root on my. host', '/', 'my.bymevpn.duckdns.org', /ByMeVPN — личный кабинет/],
    ['cabinet connect route on my. host', '/connect', 'my.bymevpn.duckdns.org', /ByMeVPN — личный кабинет/],
    ['cabinet profile route on my. host', '/profile', 'my.bymevpn.duckdns.org', /ByMeVPN — личный кабинет/],
    ['cabinet pay route on my. host', '/pay', 'my.bymevpn.duckdns.org', /ByMeVPN — личный кабинет/],
    ['Mini App root on app. host', '/', 'app.bymevpn.duckdns.org', /<title>ByMeVPN<\/title>/],
  ];

  for (const [label, path, host, expected] of cases) {
    const response = await request(path, host);
    assertOk(response, label);
    assert.match(response.body, expected, `${label}: unexpected document`);
  }

  const assets = [
    ['/my/app.css', 'my.bymevpn.duckdns.org', /--brand-mint/],
    ['/my/app.js', 'my.bymevpn.duckdns.org', /Личный кабинет ByMeVPN/],
    ['/my/stores.js', 'my.bymevpn.duckdns.org', /ByMeStores/],
    ['/app/app.css', 'app.bymevpn.duckdns.org', /--brand-mint/],
    ['/app/app.js', 'app.bymevpn.duckdns.org', /ByMeVPN/],
    ['/app/stores.js', 'app.bymevpn.duckdns.org', /ByMeStores/],
  ];

  for (const [path, host, expected] of assets) {
    const response = await request(path, host);
    assertOk(response, `asset ${host}${path}`);
    assert.match(response.body, expected, `asset ${host}${path}: wrong content`);
  }

  const cabinet = await request('/my/', 'my.bymevpn.duckdns.org');
  assertOk(cabinet, 'passwordless cabinet document');
  assert.match(cabinet.body, /data-form="account"/);
  assert.match(cabinet.body, /data-form="code"/);
  assert.match(cabinet.body, /autocomplete="one-time-code"/);
  assert.doesNotMatch(cabinet.body, /type="password"|data-pr-pass|data-step="forgot"|data-step="reset"/);

  const cabinetJs = await request('/my/app.js', 'my.bymevpn.duckdns.org');
  assertOk(cabinetJs, 'passwordless cabinet JavaScript');
  assert.match(cabinetJs.body, /auth\/email\/verify-code/);
  assert.match(cabinetJs.body, /auth\/email\/resend-code/);
  assert.doesNotMatch(cabinetJs.body, /auth\/password-reset|data-pr-pass|handlePasswordReset|state\.password/);

  const logo = await request('/img/bymevpn-logo.png', 'my.bymevpn.duckdns.org');
  assertOk(logo, 'shared logo on my. host');
  assert.match(logo.contentType, /image\/png/, 'shared logo must be served as PNG');

  const demoSession = await request('/api/demo/session', 'my.bymevpn.duckdns.org');
  assert.notEqual(demoSession.status, 302, 'production preview must not provide a demo-login redirect');
  assert.equal(demoSession.setCookie, null, 'production preview must not issue a demo session cookie');

  const mockLogin = await request('/api/web/login', 'my.bymevpn.duckdns.org');
  assert.equal(mockLogin.setCookie, null, 'production preview must not issue a login cookie');

  const mainAppPath = await request('/app/', 'bymevpn.duckdns.org');
  assert.equal(mainAppPath.status, 404, 'main-host /app/ is reserved for the backend and must not serve Mini App');

  console.log('Preview smoke test passed: main site, cabinet routes, Mini App, assets, disabled mock auth and reserved main-host /app/.');
} finally {
  server.kill('SIGTERM');
}
