// Mock-API личного кабинета LargoVPN для локальной копии сайта.
// Плагин Vite: в dev- и preview-сервере отвечает на все пути /api/* демо-данными.
// Остальные запросы не трогает. Без зависимостей, чистый ESM.

const DAY = 86400000;

const TARIFFS = [
  { code: "month", title: "1 месяц", months: 1, days: 30, rub: 129, per_month: 129, save: 0, tier: "green", gift_rub: 129 },
  { code: "m3", title: "3 месяца", months: 3, days: 90, rub: 349, per_month: 117, save: 9, tier: "green", gift_rub: 349 },
  { code: "m6", title: "6 месяцев", months: 6, days: 180, rub: 649, per_month: 109, save: 16, tier: "silver", gift_rub: 649 },
  { code: "m12", title: "12 месяцев", months: 12, days: 365, rub: 1169, per_month: 98, save: 24, tier: "gold", gift_rub: 1169 },
];

const DEVICE_BASE = 3;
const DEVICE_EXTRA_MONTH_RUB = 29;

const GIFTS = [
  {
    code: "DEMO",
    title: "3 месяца",
    design: "birthday",
    message: "С днём рождения! Пусть всё работает с первого раза",
    link: "https://t.me/largovpnsbot?start=site",
  },
];

const QR_SVG = [
  '<svg xmlns="http://www.w3.org/2000/svg" width="440" height="440" viewBox="0 0 440 440" role="img" aria-label="LargoVPN">',
  '<rect x="0" y="0" width="440" height="440" fill="#ffffff"/>',
  '<rect x="8" y="8" width="424" height="424" fill="none" stroke="#000000" stroke-width="4"/>',
  '<text x="220" y="228" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="44" fill="#000000">LargoVPN</text>',
  "</svg>",
].join("");

function iso(offsetMs) {
  return new Date(Date.now() + offsetMs).toISOString();
}

function tariffByCode(code) {
  const clean = String(code || "").replace(/^gift:/, "");
  return TARIFFS.find((plan) => plan.code === clean) || null;
}

function readBody(req) {
  return new Promise((resolve) => {
    if (req.body !== undefined && req.body !== null && typeof req.body !== "object") {
      resolve({});
      return;
    }
    let raw = "";
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      if (!raw) {
        resolve({});
        return;
      }
      try {
        const parsed = JSON.parse(raw);
        resolve(parsed && typeof parsed === "object" ? parsed : {});
      } catch (_) {
        resolve({});
      }
    };
    req.on("data", (chunk) => {
      raw += chunk;
      if (raw.length > 1_000_000) {
        req.destroy();
        finish();
      }
    });
    req.on("end", finish);
    req.on("error", finish);
    req.on("aborted", finish);
  });
}

function hasSession(req) {
  const cookie = String(req.headers?.cookie || "");
  return cookie.split(";").some((part) => part.trim().startsWith("largo_web="));
}

function setCookie(res, value, maxAge) {
  const attrs = ["largo_web=" + value, "Path=/", "SameSite=Lax"];
  if (maxAge !== undefined) attrs.push("Max-Age=" + maxAge);
  res.setHeader("Set-Cookie", attrs.join("; "));
}

function sendJson(res, status, data) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(data));
}

function sendSvg(res) {
  res.statusCode = 200;
  res.setHeader("Content-Type", "image/svg+xml; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(QR_SVG);
}

export function mockApiPlugin() {
  // Один общий счётчик: через 3 секунды после старта входа через Telegram вход считается подтверждённым.
  let webLoginStartedAt = 0;
  let announced = false;

  const announce = () => {
    if (announced) return;
    announced = true;
    console.log("mock API: /api/* отдаёт демо-данные");
  };

  const meData = () => ({
    bot: "largovpnsbot",
    balance_kop: 34000,
    paid_count: 3,
    trial_available: false,
    unread: 2,
    month_rub: 129,
    friends: { invited: 2, earned_kop: 4800 },
    settings: { reminders: "all", tz_offset: -new Date().getTimezoneOffset() },
    subscription: {
      status: "active",
      expire_at: iso(27 * DAY),
      days_left: 27,
      devices: 2,
      devices_limit: 3,
      platforms: ["iOS", "macOS"],
      renew_soon: false,
      period_days: 90,
      tier: "green",
      last_plan: { code: "m3", title: "3 месяца", rub: 349 },
      days_with_us: 12,
      since: iso(-12 * DAY),
      url: "https://t.me/largovpnsbot?start=site",
    },
  });

  const tariffsData = () => ({
    tariffs: TARIFFS,
    devices: { base: DEVICE_BASE, extra: 0, available: true, reason: null, month_rub: DEVICE_EXTRA_MONTH_RUB, rub: 26 },
    topup: { amounts: [100, 300, 500, 1000], min: 100, max: 10000 },
    balance_kop: 34000,
    discount: 0,
    methods: { platega: true, rollypay: true, test: false },
    fees: { platega: 8, rollypay: 9 },
  });

  const quoteFor = (body) => {
    const code = String(body.code || "");
    const requested = Number.isFinite(Number(body.devices)) ? Number(body.devices) : DEVICE_BASE;
    const value = Math.max(DEVICE_BASE, Math.min(requested, DEVICE_BASE + 5));
    const extra = value - DEVICE_BASE;

    let base = 0;
    let title = "";
    let tariff = null;

    if (code.startsWith("topup:")) {
      base = Number(code.slice("topup:".length)) || 0;
      title = "Пополнение баланса";
    } else if (code === "device") {
      base = 26;
      title = "Место для ещё одного устройства";
    } else {
      tariff = tariffByCode(code);
      if (!tariff) tariff = tariffByCode("m3");
      base = tariff.rub;
      title = `Подписка на ${tariff.title}`;
    }

    const total = base + extra * DEVICE_EXTRA_MONTH_RUB;
    const feePlatega = Math.round((total * 100 * 8) / 100);
    const feeRollypay = Math.round((total * 100 * 9) / 100);

    return {
      code,
      lines: [{ title, rub: base }],
      total,
      rub: total,
      discount: 0,
      note: "",
      methods: { platega: true, rollypay: true, test: false },
      fees: { platega: 8, rollypay: 9 },
      pay: {
        platega: { fee_kop: feePlatega, total_kop: total * 100 + feePlatega },
        rollypay: { fee_kop: feeRollypay, total_kop: total * 100 + feeRollypay },
      },
      devices: {
        base: DEVICE_BASE,
        extra,
        available: true,
        reason: null,
        month_rub: DEVICE_EXTRA_MONTH_RUB,
        rub: 26,
        value,
        min: DEVICE_BASE,
        max: DEVICE_BASE + 5,
        total: extra,
      },
      tariff: tariff || { code: null, title: title, rub: base, months: 0, days: 0, per_month: 0, save: 0, tier: "green", gift_rub: base },
    };
  };

  const handler = async (req, res, next) => {
    const rawUrl = String(req.url || "");
    const pathname = rawUrl.split("?")[0].split("#")[0];
    if (!pathname.startsWith("/api/")) {
      next();
      return;
    }

    const method = String(req.method || "GET").toUpperCase();
    const body = method === "POST" || method === "PUT" || method === "PATCH" ? await readBody(req) : {};

    // --- Вход через Telegram: через 3 секунды после запроса ссылки вход считается подтверждённым.
    if (pathname === "/api/web/login" && method === "POST") {
      if (!webLoginStartedAt) webLoginStartedAt = Date.now();
      sendJson(res, 200, { status: "pending", url: "https://t.me/largovpnsbot?start=web", expires_in: 600 });
      return;
    }
    if (pathname === "/api/web/login" && method === "GET") {
      const active = webLoginStartedAt > 0 && Date.now() - webLoginStartedAt >= 3000;
      if (active) {
        setCookie(res, "demo");
        sendJson(res, 200, { status: "active" });
      } else {
        sendJson(res, 200, { status: "pending", url: "https://t.me/largovpnsbot?start=web", expires_in: 600 });
      }
      return;
    }
    if (pathname === "/api/web/login/qr" && method === "GET") {
      sendSvg(res);
      return;
    }

    // --- Демо-вход без пароля: удобно для локального просмотра кабинета.
    // Выдаёт ту же cookie, что и обычный вход, и уводит в кабинет.
    if (pathname === "/api/demo/session" && method === "GET") {
      setCookie(res, "demo");
      res.statusCode = 302;
      res.setHeader("Location", "/my/");
      res.end();
      return;
    }

    // --- Аутентификация
    if (pathname === "/api/auth/login" && method === "POST") {
      const password = String(body.password || "");
      if (password.length < 8) {
        sendJson(res, 400, { error: "Пароль — не короче 8 знаков." });
        return;
      }
      setCookie(res, "demo");
      sendJson(res, 200, { ok: true });
      return;
    }
    if (pathname === "/api/auth/register" && method === "POST") {
      sendJson(res, 200, { ok: true, resend_in: 60 });
      return;
    }
    if (pathname === "/api/auth/register/confirm" && method === "POST") {
      setCookie(res, "demo");
      sendJson(res, 200, { ok: true });
      return;
    }
    if (pathname === "/api/auth/reset" && method === "POST") {
      sendJson(res, 200, { ok: true });
      return;
    }
    if (pathname === "/api/auth/reset/confirm" && method === "POST") {
      setCookie(res, "demo");
      sendJson(res, 200, { ok: true });
      return;
    }
    if (pathname === "/api/auth/password" && method === "POST") {
      sendJson(res, 200, { ok: true });
      return;
    }
    if (pathname === "/api/auth/logout-all" && method === "POST") {
      setCookie(res, "", 0);
      sendJson(res, 200, { ok: true });
      return;
    }
    if (pathname === "/api/auth/telegram/link" && method === "POST") {
      sendJson(res, 200, {
        ok: true,
        token: "demo-link",
        expires_in: 600,
        url: "https://t.me/largovpnsbot?start=link",
        qr: QR_SVG,
      });
      return;
    }
    if (pathname === "/api/auth/telegram/link" && method === "GET") {
      sendJson(res, 200, { status: "pending" });
      return;
    }
    if (pathname === "/api/email/code" && method === "POST") {
      sendJson(res, 200, { ok: true });
      return;
    }
    if (pathname === "/api/email/confirm" && method === "POST") {
      sendJson(res, 200, { ok: true });
      return;
    }
    if (pathname === "/api/email/merge" && method === "POST") {
      sendJson(res, 200, { ok: true });
      return;
    }
    if (pathname === "/api/web/logout" && method === "POST") {
      setCookie(res, "", 0);
      sendJson(res, 200, { ok: true });
      return;
    }

    // --- QR
    if ((pathname === "/api/qr" || pathname === "/api/invite/qr") && method === "GET") {
      sendSvg(res);
      return;
    }

    // --- Данные пользователя
    if (pathname === "/api/me" && method === "GET") {
      if (!hasSession(req)) {
        sendJson(res, 401, { error: "Нужно войти" });
        return;
      }
      sendJson(res, 200, meData());
      return;
    }
    if (pathname === "/api/auth/profile" && method === "GET") {
      if (!hasSession(req)) {
        sendJson(res, 401, { error: "Нужно войти" });
        return;
      }
      sendJson(res, 200, {
        email: "user@example.com",
        telegram: { id: 123456789, username: "largovpnsbot", first_name: "Арсений" },
        password: true,
      });
      return;
    }
    if (pathname === "/api/devices" && method === "GET") {
      if (!hasSession(req)) {
        sendJson(res, 401, { error: "Нужно войти" });
        return;
      }
      sendJson(res, 200, {
        devices: [
          { key: "iphone", name: "iPhone 16 (iOS 26)", platform: "iOS", added_at: iso(-40 * DAY), seen_at: iso(-10 * 60 * 1000) },
          { key: "mac", name: "MacBook Air (macOS 26)", platform: "macOS", added_at: iso(-12 * DAY), seen_at: iso(-2 * DAY) },
        ],
        limit: 3,
      });
      return;
    }
    const unlink = pathname.match(/^\/api\/devices\/([^/]+)\/unlink$/);
    if (unlink && method === "POST") {
      if (!hasSession(req)) {
        sendJson(res, 401, { error: "Нужно войти" });
        return;
      }
      sendJson(res, 200, { ok: true });
      return;
    }
    if (pathname === "/api/tariffs" && method === "GET") {
      if (!hasSession(req)) {
        sendJson(res, 401, { error: "Нужно войти" });
        return;
      }
      sendJson(res, 200, tariffsData());
      return;
    }
    if (pathname === "/api/quote" && method === "POST") {
      if (!hasSession(req)) {
        sendJson(res, 401, { error: "Нужно войти" });
        return;
      }
      sendJson(res, 200, quoteFor(body));
      return;
    }
    if (pathname === "/api/checkout" && method === "POST") {
      if (!hasSession(req)) {
        sendJson(res, 401, { error: "Нужно войти" });
        return;
      }
      sendJson(res, 200, { ok: true, url: "/my/pay" });
      return;
    }
    if (pathname === "/api/promo" && method === "POST") {
      if (!hasSession(req)) {
        sendJson(res, 401, { error: "Нужно войти" });
        return;
      }
      const code = String(body.code || "").trim().toUpperCase();
      if (code === "LARGO") {
        sendJson(res, 200, { ok: true, discount: 10, kind: "discount", value: 10 });
        return;
      }
      sendJson(res, 200, { ok: false, error: "Такого промокода нет" });
      return;
    }
    if (pathname === "/api/payments" && method === "GET") {
      if (!hasSession(req)) {
        sendJson(res, 401, { error: "Нужно войти" });
        return;
      }
      sendJson(res, 200, {
        items: [
          { id: 2, title: "Подписка на 3 месяца", method: "СБП или криптовалюта", amount: "349 RUB", created_at: iso(-40 * DAY), refunded: false },
          { id: 1, title: "Пополнение баланса на 300 ₽", method: "СБП или криптовалюта", amount: "300 RUB", created_at: iso(-41 * DAY), refunded: false },
        ],
      });
      return;
    }
    if (pathname === "/api/partner" && method === "GET") {
      if (!hasSession(req)) {
        sendJson(res, 401, { error: "Нужно войти" });
        return;
      }
      sendJson(res, 200, {
        link: "https://t.me/largovpnsbot?start=partner",
        invited: 2,
        paying: 1,
        partner_kop: 4800,
        hold_kop: 0,
        percent: 50,
        hold_days: 21,
        min_stars: 1000,
        min_withdraw_kop: 131000,
        partner_stars: 36,
      });
      return;
    }
    if (pathname === "/api/gifts" && method === "GET") {
      if (!hasSession(req)) {
        sendJson(res, 401, { error: "Нужно войти" });
        return;
      }
      sendJson(res, 200, { items: GIFTS, gifts: GIFTS });
      return;
    }
    const gift = pathname.match(/^\/api\/gift\/([^/]+)$/);
    if (gift && method === "GET") {
      const found = GIFTS.find((item) => item.code === decodeURIComponent(gift[1]));
      if (!found) {
        sendJson(res, 404, { error: "Подарок не найден" });
        return;
      }
      sendJson(res, 200, { ...found, status: "active", mine: false });
      return;
    }
    const redeem = pathname.match(/^\/api\/gift\/([^/]+)\/redeem$/);
    if (redeem && method === "POST") {
      if (!hasSession(req)) {
        sendJson(res, 401, { error: "Нужно войти" });
        return;
      }
      sendJson(res, 200, { ok: true });
      return;
    }
    if (pathname === "/api/trial" && method === "POST") {
      if (!hasSession(req)) {
        sendJson(res, 401, { error: "Нужно войти" });
        return;
      }
      sendJson(res, 200, { ok: true, trial_available: false });
      return;
    }
    if (pathname === "/api/tv" && method === "POST") {
      if (!hasSession(req)) {
        sendJson(res, 401, { error: "Нужно войти" });
        return;
      }
      sendJson(res, 200, { ok: true });
      return;
    }

    sendJson(res, 404, { error: "Не найдено" });
  };

  return {
    name: "largovpn-mock-api",
    configureServer(server) {
      announce();
      server.middlewares.use((req, res, next) => {
        handler(req, res, next).catch(() => {
          try {
            sendJson(res, 500, { error: "Ошибка мока" });
          } catch (_) {
            next();
          }
        });
      });
    },
    configurePreviewServer(server) {
      announce();
      server.middlewares.use((req, res, next) => {
        handler(req, res, next).catch(() => {
          try {
            sendJson(res, 500, { error: "Ошибка мока" });
          } catch (_) {
            next();
          }
        });
      });
    },
  };
}
