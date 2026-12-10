import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

/** Копия subAppsPlugin из vite.config.ts, но existsSync проверяет ФАЙЛ, а не каталог. */
function subAppsPluginFixed(): any {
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
    name: 'probe-sub-apps',
    configureServer(server: any) {
      server.middlewares.use(middleware(server.config.publicDir));
    },
  };
}

export default defineConfig({
  plugins: [react(), subAppsPluginFixed()],
});
