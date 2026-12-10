/* Демо мини-приложения для сайта: настоящий интерфейс на примере данных, без Telegram и без сервера.
   Включается только адресом /app/?demo и только вне Telegram (shell.js в режиме demo). Запросы к /api
   здесь и отвечаются готовыми данными: на сервер ничего не уходит, оплатить или подключиться
   отсюда нельзя. Верхнюю полосу и кнопки снизу рисует shell.js. */
(() => {
  "use strict";

  const shell = window.LargoShell;
  if (!shell || shell.mode !== "demo") return;

  const BOT = "https://t.me/largovpnsbot?start=site";
  const DAY = 86400000;
  const now = Date.now();
  const iso = (shift) => new Date(now + shift).toISOString();
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  // --- Пример данных: обычный человек с зелёной картой, двумя устройствами и готовым подарком

  const devices = [
    { key: "iphone", name: "iPhone 16 (iOS 26)", platform: "iOS", added_at: iso(-40 * DAY), seen_at: iso(-600000) },
    { key: "mac", name: "MacBook Air (macOS 26)", platform: "macOS", added_at: iso(-12 * DAY), seen_at: iso(-2 * DAY) },
  ];
  const me = {
    bot: "largovpnsbot", balance_kop: 34000, paid_count: 3, trial_available: false, unread: 2, month_rub: 129,
    friends: { invited: 2, earned_kop: 4800 },
    settings: { reminders: "all", tz_offset: -new Date().getTimezoneOffset() },
    subscription: {
      status: "active", expire_at: iso(27 * DAY + 3 * 3600000), days_left: 27, devices: devices.length, devices_limit: 3,
      platforms: devices.map((device) => device.platform), renew_soon: false, period_days: 90, tier: "green",
      last_plan: { code: "m3", title: "3 месяца", rub: 349 },
      // До первого праздника «N дней с LargoVPN» далеко: гостю демо он ни к чему
      days_with_us: 12, since: iso(-12 * DAY),
      url: BOT, // Вместо ссылки подписки: копия ссылки и QR ведут в бота
    },
  };
  const PLANS = [["month", "1 месяц", 1, 129, 0, 30], ["m3", "3 месяца", 3, 349, 9, 90], ["m6", "6 месяцев", 6, 649, 16, 180], ["m12", "12 месяцев", 12, 1169, 24, 365]];
  const tariffs = {
    tariffs: PLANS.map(([code, title, months, rub, save, days]) => ({
      code, title, months, days, rub, per_month: Math.ceil(rub / months), save,
      tier: months >= 12 ? "gold" : months >= 6 ? "silver" : "green", gift_rub: rub,
    })),
    devices: { base: 3, extra: 0, available: true, reason: null, month_rub: 29, rub: 26 },
    topup: { amounts: [100, 300, 500, 1000], min: 100, max: 10000 },
    balance_kop: me.balance_kop, discount: 0, methods: { platega: true, rollypay: true, test: false }, fees: { platega: 8, rollypay: 9 },
  };
  const gifts = [{ code: "DEMO", title: "3 месяца", design: "birthday", message: "С днём рождения! Пусть всё работает с первого раза", link: BOT }];
  const notices = [
    [3, "expiring", "Подписка скоро закончится", "Осталось 3 дня. Продлите её, чтобы доступ не прервался.", -1800000, false],
    [2, "bonus", "Бонус за друга", "+24 ₽, станет доступен через 21 день", -2 * 3600000, false],
    [1, "paid", "Оплата прошла", "Подписка на 3 месяца", -40 * DAY, true],
  ].map(([id, kind, title, text, shift, read]) => ({ id, kind, title, text, created_at: iso(shift), read }));
  const payments = [
    { id: 2, title: "Подписка на 3 месяца", method: "СБП или криптовалюта", amount: "349 RUB", created_at: iso(-40 * DAY), refunded: false },
    { id: 1, title: "Пополнение баланса на 300 ₽", method: "СБП или криптовалюта", amount: "300 RUB", created_at: iso(-41 * DAY), refunded: false },
  ];
  const partner = { link: BOT, invited: 2, paying: 1, partner_kop: 4800, hold_kop: 0, percent: 50, hold_days: 21, min_stars: 1000, min_withdraw_kop: 131000, partner_stars: 36 };
  const NOT_HERE = "Это демо: здесь ничего не оплачивается и не подключается. Всё по-настоящему — в боте @largovpnsbot.";

  // Расчёт цены как на сервере (bot/services/checkout.py): места по 29 ₽ в месяц, комиссия
  // Platega ×1,08, RollyPay ÷0,91 вверх до копейки. В демо подписка действует ещё 12 дней
  function demoQuote(body) {
    const words = (n) => `${n} ${n % 10 === 1 && n % 100 !== 11 ? "устройство" : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? "устройства" : "устройств"}`;
    const code = String(body.code || "");
    const pay = (rub) => ({
      platega: { total_kop: Math.ceil(rub * 108), fee_kop: Math.ceil(rub * 108) - rub * 100 },
      rollypay: { total_kop: Math.ceil(rub * 10000 / 91), fee_kop: Math.ceil(rub * 10000 / 91) - rub * 100 },
    });
    if (code.startsWith("topup:")) {
      const rub = Number(code.slice(6));
      return { code, title: "Пополнение баланса", rub, lines: [{ title: "Пополнение баланса", rub }], devices: null, note: null, pay: pay(rub) };
    }
    const gift = code.startsWith("gift:");
    const plan = PLANS.find((item) => item[0] === code.replace("gift:", ""));
    if (code === "device" || !plan) {
      const count = Math.min(Math.max(body.devices ?? 1, 1), 17);
      const rub = count * 12;
      return { code, title: "Места для устройств", rub, lines: [{ title: `+${words(count)} до конца подписки (12 дней)`, rub }],
        devices: { value: count, total: 3 + count, min: 1, max: 17 }, note: null, pay: pay(rub) };
    }
    const [, title, months, price] = plan;
    const extra = Math.min(Math.max(body.devices ?? 0, 0), 17);
    const lines = [{ title: `Подписка на ${title}, 3 устройства`, rub: price }];
    if (extra) lines.push({ title: `+${words(extra)} на ${title} (29 ₽ в месяц за каждое)`, rub: extra * 29 * months });
    if (extra && !gift) lines.push({ title: `+${words(extra)} сразу, до конца текущей подписки (12 дней)`, rub: extra * 12 });
    const rub = lines.reduce((sum, line) => sum + line.rub, 0);
    return { code, title, rub, lines, devices: { value: extra, total: 3 + extra, min: 0, max: 17 }, note: null, pay: pay(rub) };
  }

  // --- Ответы вместо сервера

  const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
  const refuse = (message = NOT_HERE) => json({ error: message }, 400);
  let qr = null;

  async function answer(method, path, body) {
    if (method === "GET") {
      if (path === "/api/me") return json({ ...me, unread: notices.filter((item) => !item.read).length });
      if (path === "/api/tariffs") return json(tariffs);
      if (path === "/api/devices") return json({ devices, limit: 3 });
      if (path === "/api/gifts") return json({ gifts });
      if (path === "/api/notifications") return json({ items: notices, unread: notices.filter((item) => !item.read).length });
      if (path === "/api/payments") return json({ items: payments });
      if (path === "/api/partner") return json(partner);
      if (path === "/api/status") return json({ total: 3, online: 3 });
      if (path.startsWith("/api/gift/")) return json({ status: "active", title: gifts[0].title, design: gifts[0].design, message: gifts[0].message, mine: false });
      if (path === "/api/qr" || path === "/api/invite/qr") {
        // QR ведёт в бота: его можно навести камерой и открыть по-настоящему
        if (!qr) qr = QR_SVG;
        return new Response(qr, { headers: { "Content-Type": "image/svg+xml" } });
      }
      return json({ error: "Нет такого" }, 404);
    }
    if (path === "/api/quote") return json(demoQuote(body));
    if (path === "/api/settings") {
      Object.assign(me.settings, body);
      return json(me.settings);
    }
    if (path === "/api/tv") {
      if (!/^[A-Za-z0-9]{4,12}$/.test(String(body.code || ""))) return refuse("Введите код с экрана телевизора.");
      await wait(700);
      return json({ ok: true }); // Ничего никуда не уходит: только показать, как это выглядит
    }
    if (path.startsWith("/api/devices/") && path.endsWith("/unlink")) {
      const key = decodeURIComponent(path.split("/")[3]);
      const index = devices.findIndex((device) => device.key === key);
      if (index !== -1) devices.splice(index, 1);
      me.subscription.devices = devices.length;
      me.subscription.platforms = devices.map((device) => device.platform);
      return json({ ok: true });
    }
    if (path === "/api/notifications/read") {
      for (const item of notices) item.read = true;
      return json({ ok: true });
    }
    if (path.startsWith("/api/notifications/") && path.endsWith("/hide")) {
      const index = notices.findIndex((item) => item.id === Number(path.split("/")[3]));
      if (index !== -1) notices.splice(index, 1);
      return json({ ok: true });
    }
    return refuse(); // Оплата, пробный период, промокод, подарок, сброс ссылки, отправка карточки
  }

  // QR-код: на боевом сервере это /demo-qr.svg, локальной копии нет — берём тот же QR бота
  // (/img/qr-bot.png) и встраиваем его в SVG, который подставляет app.js в карту и в окно «Поделиться».
  const QR_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 440 440" role="img" aria-label="QR-код"><image href="/img/qr-bot.png" x="0" y="0" width="440" height="440"/></svg>`;

  const realFetch = window.fetch.bind(window);
  window.fetch = async (input, init = {}) => {
    const url = new URL(typeof input === "string" ? input : input.url, location.href);
    if (url.origin !== location.origin || !url.pathname.startsWith("/api/")) return realFetch(input, init);
    await wait(150 + Math.random() * 200); // Как настоящая сеть: заглушки и переходы успевают показаться
    let body = {};
    try {
      body = init.body ? JSON.parse(init.body) : {};
    } catch (_) {
      // Тело не JSON — значит, полей нет
    }
    return answer((init.method || "GET").toUpperCase(), url.pathname, body);
  };

  // --- Полоса сверху и кнопки снизу рисует shell.js. Здесь — только кнопка «Открыть бота»
  // и что делают ссылки наружу: подключиться и поделиться из демо нельзя

  const openBot = document.createElement("a");
  openBot.className = "demo-bar__bot";
  openBot.textContent = "Открыть бота";
  openBot.href = BOT;
  shell.bar.append(openBot);
  shell.open = (url) => {
    if (url.includes("/happ.html")) shell.tell("В демо приложение не подключается. Подключиться можно в боте @largovpnsbot.");
    else window.open(url, "_blank", "noopener");
  };
  shell.openTelegram = (url) => {
    if (url.startsWith("https://t.me/largovpnsbot")) window.open(url, "_blank", "noopener");
    else shell.tell("В демо поделиться нельзя: это пример данных.");
  };
})();
