import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';

const port = 4178;
const origin = `http://127.0.0.1:${port}`;
const server = spawn(process.execPath, [
  'node_modules/vite/bin/vite.js',
  'preview',
  '--host',
  '127.0.0.1',
  '--port',
  String(port),
  '--strictPort',
], { stdio: 'ignore' });

async function request(path, host) {
  const response = await fetch(`${origin}${path}`, { headers: { host } });
  assert.equal(response.status, 200, `${host}${path} should return HTTP 200`);
  return response.text();
}

try {
  let ready = false;
  for (let attempt = 0; attempt < 50; attempt += 1) {
    if (server.exitCode !== null) throw new Error('Vite preview exited before becoming ready');
    try {
      await fetch(origin);
      ready = true;
      break;
    } catch {
      await delay(200);
    }
  }
  assert.ok(ready, 'Vite preview did not start');

  const [main, cabinetRoot, cabinetRoute, appRoot] = await Promise.all([
    request('/', 'bymevpn.duckdns.org'),
    request('/', 'my.bymevpn.duckdns.org'),
    request('/connect', 'my.bymevpn.duckdns.org'),
    request('/', 'app.bymevpn.duckdns.org'),
  ]);

  assert.match(main, /ByMeVPN — VPN в Telegram/);
  assert.match(cabinetRoot, /ByMeVPN — личный кабинет/);
  assert.match(cabinetRoute, /ByMeVPN — личный кабинет/);
  assert.match(appRoot, /<title>ByMeVPN<\/title>/);

  console.log('Preview smoke test passed: main domain, my. root, my. deep route, app. root.');
} finally {
  server.kill('SIGTERM');
}
