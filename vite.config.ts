import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { env } from 'node:process';
import { mockApiPlugin } from './plugins/mockApi.mjs';

/**
 * Кабинет и Mini App — отдельные статические приложения.
 * Поддерживаются оба варианта адреса:
 *   основной домен: /my/ и /app/
 *   поддомены:      my.<домен>/ и app.<домен>/
 *
 * На поддоменах API остаётся отдельным маршрутом и передаётся backend proxy.
 */
function subAppsPlugin(): Plugin {
  const resolveTarget = (url: string, root: string, hostname: string): string | null => {
    const [path = '/', ...queryParts] = url.split('?');
    const query = queryParts.length ? `?${queryParts.join('?')}` : '';
    const exists = (candidate: string) => existsSync(join(root, candidate.replace(/^\/+/, '')));

    // API не должен попадать в HTML fallback: его обслуживает backend.
    if (path === '/api' || path.startsWith('/api/')) return null;

    // На выделенных поддоменах корень и неизвестные SPA-маршруты ведут
    // в приложение, а реальные статические файлы продолжают отдаваться как есть.
    if (hostname.startsWith('my.')) {
      if (path === '/') return `/my/index.html${query}`;
      if (exists(path)) return null;
      return `/my/index.html${query}`;
    }
    if (hostname.startsWith('app.')) {
      if (path === '/') return `/app/index.html${query}`;
      if (exists(path)) return null;
      return `/app/index.html${query}`;
    }

    // Совместимость с основным доменом: /my/* и /app/*.
    for (const prefix of ['/my']) {
      if (path === prefix || path === `${prefix}/` || path.startsWith(`${prefix}/`)) {
        // Directory /my/ must resolve to the cabinet entry HTML, not the root SPA.
        // Existing assets (CSS/JS/images) still pass through unchanged.
        if (path !== prefix && path !== `${prefix}/` && exists(path)) return null;
        return `${prefix}/index.html${query}`;
      }
    }
    return null;
  };

  const middleware = (root: string) => (req: any, res: any, next: () => void) => {
    const hostname = String(req.headers?.host || '').split(':')[0].toLowerCase();
    const pathname = String(req.url || '/').split('?')[0];
    // На основном домене /app/ принадлежит backend-странице Android.
    // Mini App доступен только на выделенном app.<домен> хосте.
    if (!hostname.startsWith('my.') && !hostname.startsWith('app.') && (pathname === '/app' || pathname === '/app/')) {
      res.statusCode = 404;
      res.end('Not Found');
      return;
    }
    const target = resolveTarget(req.url || '/', root, hostname);
    if (!target) return next();
    req.url = target;
    next();
  };

  return {
    name: 'bymevpn-sub-apps',
    configureServer(server) {
      server.middlewares.use(middleware(server.config.publicDir));
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware(server.config.build.outDir));
    },
  };
}

const BYMEVPN_HOSTS = (env.BYMEVPN_ALLOWED_HOSTS || 'bymevpn.duckdns.org,my.bymevpn.duckdns.org,app.bymevpn.duckdns.org')
  .split(',')
  .map((host) => host.trim().toLowerCase())
  .filter(Boolean);

export default defineConfig({
  plugins: [react(), subAppsPlugin(), ...(env.BYMEVPN_ENABLE_MOCK_API === '1' ? [mockApiPlugin()] : [])],
  server: { allowedHosts: BYMEVPN_HOSTS },
  preview: { allowedHosts: BYMEVPN_HOSTS },
});
