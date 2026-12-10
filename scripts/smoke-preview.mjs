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
      response.on('end', () => resolve({ status: response.statusCode, body }));
    });
    req.on('error', reject);
    req.end();
  });
}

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

  const [main, cabinetRoot, cabinetRoute, appRoot] = await Promise.all([
    request('/', 'bymevpn.duckdns.org'),
    request('/', 'my.bymevpn.duckdns.org'),
    request('/connect', 'my.bymevpn.duckdns.org'),
    request('/', 'app.bymevpn.duckdns.org'),
  ]);

  for (const response of [main, cabinetRoot, cabinetRoute, appRoot]) {
    assert.equal(response.status, 200);
  }
  assert.match(main.body, /ByMeVPN — VPN в Telegram/);
  assert.match(cabinetRoot.body, /ByMeVPN — личный кабинет/);
  assert.match(cabinetRoute.body, /ByMeVPN — личный кабинет/);
  assert.match(appRoot.body, /<title>ByMeVPN<\/title>/);

  console.log('Preview smoke test passed: main domain, my. root, my. deep route, app. root.');
} finally {
  server.kill('SIGTERM');
}
