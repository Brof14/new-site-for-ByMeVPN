# ByMeVPN: маршрутизация домена и поддоменов

Проект содержит три интерфейса в одной сборке:

- основной сайт — `/`;
- личный кабинет — `/my/` или корень хоста `my.<домен>`;
- Mini App — `/app/` или корень хоста `app.<домен>`.

## Vite dev / preview

Список разрешённых Host задаётся через `BYMEVPN_ALLOWED_HOSTS` — список через запятую:

```bash
BYMEVPN_ALLOWED_HOSTS=bymevpn2.duckdns.org,my.bymevpn2.duckdns.org,app.bymevpn2.duckdns.org npm run dev
```

Для `npm run preview` используется та же переменная. Без неё разрешены `bymevpn.duckdns.org`, `my.bymevpn.duckdns.org`, `app.bymevpn.duckdns.org` и текущие хосты `bymevpn2.duckdns.org`, `my.bymevpn2.duckdns.org`, `app.bymevpn2.duckdns.org`.

### Авторизация и тестовые данные

Локальный mock API включается только явным флагом `BYMEVPN_ENABLE_MOCK_API=1`. Он предназначен для проверки отдельных экранов и не является backend-сервисом. Mock API не должен подтверждать вход, создавать сессии, принимать пароли, выдавать фиктивные QR-коды или имитировать успешную оплату. Эндпоинты авторизации и QR в нём возвращают ошибку `503`, а старый shortcut `/api/demo/session` отключён ответом `404`.

В production mock API не включается. В этом репозитории нет реализации backend авторизации, аккаунтов и платежей: запросы `/api/*` должны проксироваться на действующий backend ByMeVPN. До подключения и проверки этого backend личный кабинет нельзя публиковать как работающий сервис. Не включайте `BYMEVPN_ENABLE_MOCK_API=1` на публичном сервере.

Рабочий кабинет использует browser API backend ByMeVPN по `/api/v1/web/*`. Backend-адаптер хранит access/refresh credentials только в `Secure`, `HttpOnly`, `SameSite=Lax` cookies; токены не передаются JavaScript. Вход и обновление сессии работают только при same-origin proxy: `my.<домен>/api/*` должен попадать в FastAPI backend. Backend-адаптер уже объединён в `Brof14/ByMeVPN_bot` (PR #131); его нужно развернуть на сервере до включения кабинета. Если ссылка подтверждения email открывается на другом хосте, задайте на backend `WEB_PORTAL_COOKIE_DOMAIN` домен, общий для страницы подтверждения и `my.<домен>`; иначе после подтверждения пользователю потребуется войти в кабинет повторно.

## Важное ограничение GitHub Pages

В репозитории есть `CNAME` со значением `bymevpn2.duckdns.org`, а GitHub Pages успешно публикует статическую сборку на этот домен. GitHub Pages не выполняет reverse proxy для `/api/*`. Поэтому текущий same-origin кабинет не сможет авторизоваться на Pages, пока запросы `/api/v1/web/*` не будут маршрутизироваться на FastAPI.

Для текущей реализации production-вариант — раздавать `dist/` с VPS через Nginx на том же домене и проксировать `/api/*` на backend. Альтернатива — отдельный API-поддомен с настроенными CORS, credentials и cookie domain; это потребует отдельной конфигурации frontend/backend. Сам факт успешного Pages deployment подтверждает только публикацию статических файлов, а не работу авторизации и платежей.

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
