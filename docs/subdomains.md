# ByMeVPN: маршрутизация домена и поддоменов

Проект содержит три интерфейса в одной сборке:

- основной сайт — `/`;
- личный кабинет — `/my/` или корень хоста `my.<домен>`;
- Mini App — `/app/` или корень хоста `app.<домен>`.

## Vite dev / preview

Список разрешённых Host задаётся через `BYMEVPN_ALLOWED_HOSTS` — список через запятую:

```bash
BYMEVPN_ALLOWED_HOSTS=bymevpn.duckdns.org,my.example.com,app.example.com npm run dev
```

Для `npm run preview` используется та же переменная. Без неё разрешены `bymevpn.duckdns.org`, `my.bymevpn.duckdns.org` и `app.bymevpn.duckdns.org`.

## Production reverse proxy

Vite middleware не заменяет правила production reverse proxy. Если `dist/` раздаётся Nginx, настройте fallback по Host:

- основной домен: `/my/*` → `/my/index.html`; корень → `/index.html`; `/app/` остаётся страницей backend для Android;
- `my.<домен>`: неизвестные SPA-пути → `/my/index.html`;
- `app.<домен>`: неизвестные SPA-пути → `/app/index.html`.

Статические файлы (`/my/app.js`, `/my/app.css`, `/app/app.js`, `/app/app.css`, `/img/*`, `/fonts/*`) должны отдаваться напрямую. Запросы `/api/*` должны проходить в существующий backend proxy, а не попадать в HTML fallback.

**Не перенаправляйте `/app/` основного домена на Mini App.** В ByMeVPN backend этот путь уже используется страницей загрузки Android-приложения. Для Mini App предусмотрен отдельный хост `app.<домен>`.

## DNS и TLS

Пример location-блоков находится в `deploy/nginx/bymevpn-subdomains.conf.example`. DNS-записи для `my.<домен>` и `app.<домен>`, TLS-сертификат с этими именами и применение Nginx-конфигурации находятся вне этого репозитория. Их нужно настроить у DNS-провайдера и на сервере. Код кабинета и Mini App уже поддерживает соответствующие host-based маршруты; автоматическое создание DNS-записей или изменение работающего сервера из этого репозитория не выполняется.

Кабинет и Mini App должны использовать соседние поддомены одного базового домена: клиент Mini App строит адрес кабинета заменой префикса `app.` на `my.`.
