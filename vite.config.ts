import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { mockApiPlugin } from './plugins/mockApi.mjs';

/**
 * Личный кабинет (my.largovpn.info) и демо-приложение (app.largovpn.info) —
 * отдельные статические приложения внутри этого проекта. Разложены они по
 * префиксам /my/ и /app/, а адреса вида /my/connect или /app/ без файла
 * отдаются их собственным index.html (внутри каждого приложения своя
 * маршрутизация по pathname).
 */
function subAppsPlugin(): Plugin {
  const resolveTarget = (url: string, root: string): string | null => {
    const path = (url.split('?')[0] || '').split('#')[0];
    for (const prefix of ['/my', '/app']) {
      if (path === prefix || path.startsWith(`${prefix}/`)) {
        if (path !== prefix && existsSync(join(root, path))) return null;
        return `${prefix}/index.html`;
      }
    }
    return null;
  };

  const middleware = (root: string) => (req: any, _res: any, next: () => void) => {
    const target = resolveTarget(req.url || '', root);
    if (!target) return next();
    req.url = target;
    next();
  };

  return {
    name: 'largovpn-sub-apps',
    configureServer(server) {
      server.middlewares.use(middleware(server.config.publicDir));
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware(server.config.build.outDir));
    },
  };
}

export default defineConfig({
  plugins: [react(), subAppsPlugin(), mockApiPlugin()],
});
