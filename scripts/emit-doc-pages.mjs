/**
 * Собирает статические страницы /terms.html и /privacy.html рядом с index.html.
 *
 * На исходном сайте это отдельные документы со своими адресами, заголовками и
 * canonical. В клоне это те же SPA-маршруты, поэтому после сборки мы копируем
 * готовый index.html и подставляем в него мета-данные страницы — так ссылки
 * «/terms.html» и «/privacy.html» работают и на обычном статическом хостинге.
 */
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = resolve(root, 'dist');
const origin = 'https://largovpn.info';

const pages = {
  'terms.html': {
    title: 'Пользовательское соглашение — LargoVPN',
    description: 'Условия использования LargoVPN: подписка, оплата, возврат и поддержка.',
    url: `${origin}/terms.html`,
  },
  'privacy.html': {
    title: 'Политика конфиденциальности — LargoVPN',
    description: 'Какие данные LargoVPN получает, зачем и как их защищаем.',
    url: `${origin}/privacy.html`,
  },
};

const indexPath = resolve(dist, 'index.html');
const html = readFileSync(indexPath, 'utf8');

const replace = (source, pattern, value) => source.replace(pattern, value);

for (const [file, meta] of Object.entries(pages)) {
  let page = html;
  page = replace(page, /<title>[\s\S]*?<\/title>/, `<title>${meta.title}</title>`);
  page = replace(
    page,
    /(<meta name="description" content=")[^"]*(")/,
    `$1${meta.description}$2`,
  );
  page = replace(page, /(<link rel="canonical" href=")[^"]*(")/, `$1${meta.url}$2`);
  page = replace(page, /(<meta property="og:url" content=")[^"]*(")/, `$1${meta.url}$2`);
  page = replace(page, /(<meta property="og:type" content=")[^"]*(")/, '$1article$2');
  page = replace(page, /(<meta property="og:title" content=")[^"]*(")/, `$1${meta.title}$2`);
  page = replace(
    page,
    /(<meta property="og:description" content=")[^"]*(")/,
    `$1${meta.description}$2`,
  );
  writeFileSync(resolve(dist, file), page, 'utf8');
  console.log(`dist/${file} готов`);
}

copyFileSync(indexPath, resolve(dist, '404.html'));
console.log('dist/404.html готов');

// --- Личный кабинет (/my/) и демо-приложение (/app/)
// Это отдельные статические SPA: одна оболочка на все адреса, маршрутизация внутри
// идёт по pathname. Копируем оболочку под каждый адрес, чтобы ссылки работали и на
// обычном статическом хостинге без серверного fallback.
const cabinetRoutes = ['connect', 'friends', 'gifts', 'pay', 'profile', 'gift', 'reset'];
const cabinet = resolve(dist, 'my', 'index.html');
if (existsSync(cabinet)) {
  const html = readFileSync(cabinet, 'utf8');
  for (const route of cabinetRoutes) {
    writeFileSync(resolve(dist, 'my', `${route}.html`), html, 'utf8');
    console.log(`dist/my/${route}.html готов`);
  }
}

const app = resolve(dist, 'app', 'index.html');
if (existsSync(app)) {
  console.log('dist/app/index.html готов');
}
