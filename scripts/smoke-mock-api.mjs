import assert from 'node:assert/strict';
import { request as httpRequest } from 'node:http';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';

const port = 4179;
const host = 'my.bymevpn.duckdns.org';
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
    BYMEVPN_ALLOWED_HOSTS: host,
    BYMEVPN_ENABLE_MOCK_API: '1',
  },
});

function request(path, method = 'GET', body) {
  return new Promise((resolve, reject) => {
    const payload = body === undefined ? undefined : JSON.stringify(body);
    const req = httpRequest({
      hostname: '127.0.0.1',
      port,
      path,
      method,
      headers: {
        Host: host,
        ...(payload ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) } : {}),
      },
    }, (response) => {
      let text = '';
      response.setEncoding('utf8');
      response.on('data', (chunk) => { text += chunk; });
      response.on('end', () => resolve({
        status: response.statusCode,
        setCookie: response.headers['set-cookie'] || null,
        body: text,
      }));
    });
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

try {
  let ready = false;
  for (let attempt = 0; attempt < 50; attempt += 1) {
    if (server.exitCode !== null) throw new Error('Vite preview exited before becoming ready');
    try {
      if ((await request('/')).status === 200) {
        ready = true;
        break;
      }
    } catch {
      await delay(200);
    }
    await delay(200);
  }
  assert.ok(ready, 'Vite preview with mock API did not start');

  const cases = [
    ['/api/web/login', 'POST', {}, 503],
    ['/api/web/login', 'GET', undefined, 503],
    ['/api/web/login/qr', 'GET', undefined, 503],
    ['/api/auth/login', 'POST', { email: 'test@example.com' }, 503],
    ['/api/auth/register', 'POST', { email: 'test@example.com' }, 503],
    ['/api/auth/email/verify-code', 'POST', { email: 'test@example.com', code: '123456' }, 503],
    ['/api/auth/email/resend-code', 'POST', { email: 'test@example.com' }, 503],
    ['/api/auth/telegram/link', 'POST', {}, 503],
    ['/api/qr', 'GET', undefined, 503],
    ['/api/invite/qr', 'GET', undefined, 503],
    ['/api/demo/session', 'GET', undefined, 404],
    ['/api/me', 'GET', undefined, 401],
  ];

  for (const [path, method, body, expectedStatus] of cases) {
    const response = await request(path, method, body);
    assert.equal(response.status, expectedStatus, `${method} ${path}: unexpected status`);
    assert.equal(response.setCookie, null, `${method} ${path}: mock API must never issue an auth cookie`);
    if (expectedStatus >= 500) assert.match(response.body, /\"error\"/, `${method} ${path}: expected an explicit unavailable response`);
  }

  console.log('Mock API safety test passed: no fake authentication, demo sessions or placeholder QR responses.');
} finally {
  server.kill('SIGTERM');
}
