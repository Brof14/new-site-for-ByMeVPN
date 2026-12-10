# LargoVPN — бриф клона

Источник: <https://largovpn.info/> (проверено 10.12.2026, файлы в этой папке — снимок исходника).
Клонируются все три адреса сервиса: сайт, личный кабинет и демо-мини-приложение.

## Карта маршрутов

| Источник | Локально | Файлы |
|---|---|---|
| `/` | `/` | `src/App.tsx`, `src/components/{Hero,WhySection,StepsSection,PricesSection,GiftSection,FaqSection,FinalSection,Header,Footer,StickyCta,Preloader}.tsx` |
| `/terms.html` | `/terms.html` (и `/terms`) | `src/components/DocPage.tsx` → `TermsContent` |
| `/privacy.html` | `/privacy.html` (и `/privacy`) | `src/components/DocPage.tsx` → `PrivacyContent` |
| `my.largovpn.info/` | `/my/` | `public/my/*` (SPA на vanilla JS) |
| `my.largovpn.info/connect` | `/my/connect` | там же |
| `my.largovpn.info/pay` | `/my/pay` | там же |
| `my.largovpn.info/friends` | `/my/friends` | там же |
| `my.largovpn.info/gifts` | `/my/gifts` | там же |
| `my.largovpn.info/profile` | `/my/profile` | там же |
| `app.largovpn.info/?demo` | `/app/?demo` | `public/app/*` (демо-мини-приложение) |

Сборка дополнительно кладёт в `dist/` готовые `terms.html`, `privacy.html`, `404.html`,
а также копии оболочки кабинета под каждый его адрес (`dist/my/connect.html` и т.д.) —
`scripts/emit-doc-pages.mjs`. Для dev и preview адреса вида `/my/connect` без файла
отдаёт `vite.config.ts` (плагин `subAppsPlugin`).

## Поддомены

Кабинет и мини-приложение — самостоятельные SPA на vanilla JS, поэтому перенесены
как статические приложения со своей вёрсткой, стилями и скриптами (без переписывания
логики), с переносом внутренней маршрутизации на префиксы `/my` и `/app`.

| Что | Где |
|---|---|
| Личный кабинет: вход, регистрация, код, сброс пароля, Telegram-вход; страницы главная/подключение/оплата/друзья/подарки/профиль | `public/my/{index.html,app.css,app.js,stores.js}` |
| Демо-мини-приложение: подписка, устройства, подарки, приглашения, баланс, покупка | `public/app/{index.html,app.css,app.js,demo.js,shell.js,stores.js,holiday.css,holiday.js}` |
| Mock-API кабинета: 30+ эндпоинтов, сессия на cookie `largo_web` | `plugins/mockApi.mjs` |
| Демо-вход без пароля (выдаёт сессию и уводит в кабинет) | `GET /api/demo/session` |

Mock-API включается только в dev и preview. Без него кабинет показывает экран входа,
но запросы к `/api/*` не отвечают.

## Что где лежит

- `index.html`, `style.css`, `holiday.css` — снимки исходных файлов сайта.
- `app.js`, `holiday.js`, `index.html`, `terms.html`, `privacy.html` — исходные скрипты и документы сайта.
- `live-*` — те же файлы, скачанные с боевого сайта в момент проверки (совпадают с исходными побайтно,
  кроме `doc.js`, которого не было в первом снимке).
- `my/`, `app/` — снимки кабинета и мини-приложения.
- `docs/research/largovpn/style.css` — исходные стили сайта; локальная копия живёт в `src/styles/style.css`
  (пути к шрифтам переведены на абсолютные).

## Как устроен клон

Исходник — статический HTML + `app.js` + `holiday.js`. Клон — React 19 + Vite с тем же CSS
(скопирован 1:1) и собственными реализациями поведений:

| Поведение исходника | Где в клоне |
|---|---|
| Загрузчик со счётчиком | `src/components/Preloader.tsx` |
| Появление блоков при прокрутке, построчные заголовки, счётчик чисел, наклон карточек, параллакс | `src/hooks/useSiteEffects.ts` |
| Переключение вкладок устройств, шаги под устройство, ARM64 для Windows | `src/components/StepsSection.tsx` |
| Выбор срока, цвет карты, вращение карты с инерцией | `src/components/PricesSection.tsx` |
| Веер подарочных карт, переворот карты | `src/components/GiftSection.tsx` |
| Поиск по вопросам, подсветка, плавное раскрытие | `src/components/FaqSection.tsx` |
| Капсульная шапка, мобильное меню, подсветка раздела | `src/components/Header.tsx` |
| Спящая лягушка в подвале (пасхалка) | `src/components/Footer.tsx` |
| Новогоднее оформление по дате | `src/hooks/useHoliday.ts` + `src/styles/holiday.css` |
| Оглавление и кнопка «Наверх» на страницах документов | `src/components/DocPage.tsx` (в исходке — `doc.js`) |
| Мета-данные страниц (description, canonical, Open Graph) | `src/hooks/useDocumentMeta.ts` |

## Сверка

- DOM-подпись (теги, классы, текст) локальной главной и боевой совпадает символ в символ.
- Высота всех семи секций и общая высота страницы совпадают (6870 px).
- Проверено вживую: переключение вкладок устройства, выбор срока наведением и кликом,
  цвет карты и свечение раздела, поиск по вопросам с подсветкой, переворот подарочной карты,
  мобильное меню на ширине 390 px, оглавление и кнопка «Наверх» на страницах документов.
- Кабинет: проверены все страницы — вход (`/my/`), подключение (`/my/connect`), оплата
  (`/my/pay`), друзья (`/my/friends`), подарки (`/my/gifts`), профиль (`/my/profile`);
  данные приходят из mock-API.
- Демо-мини-приложение (`/app/?demo`) — полный интерфейс на примере данных, все картинки на месте.
- Ошибок в консоли и упавших запросов нет (кроме внешнего скрипта Telegram, который в
  демо-режиме не нужен).

## Известные отличия

- Реклама и внешние адреса (t.me, my.largovpn.info, app.largovpn.info) ведут на исходные сервисы.
- Файлы установки `/android/LargoVPN.apk` и `/windows/LargoVPN-Setup-x64.exe` на боевом сайте
  отдаются как статические файлы; локально ссылки оставлены на исходные адреса.
- Mock-API кабинета работает только в dev и preview (`vite dev` / `vite preview`);
  в собранных файлах на статическом хостинге `/api/*` отвечать не будет.
