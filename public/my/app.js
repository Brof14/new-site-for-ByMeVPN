/* Личный кабинет ByMeVPN (my.<домен>): вход, регистрация, код из письма, сброс пароля, вход через
   Telegram. Сервер — web/api.py и общий API мини-приложения. Каждый запрос несёт «Authorization: Web»,
   а сессия лежит в cookie, которую скрипт не видит (HttpOnly). */
(() => {
  "use strict";

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

  // --- Движение. Только в ответ на действие, коротко и упруго. «Уменьшить движение» в системе — без него
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const still = () => calm.matches;
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, still() ? 0 : ms));
  const finePointer = matchMedia("(hover: hover) and (pointer: fine)");

  // Класс-анимация заново: снять, дать браузеру заметить, поставить
  function replay(node, cls) {
    if (!node) return;
    node.classList.remove(cls);
    void node.offsetWidth;
    node.classList.add(cls);
  }

  // Число добегает до нового значения, как на табло
  function countUp(node, to, format = String) {
    const from = Number(node.dataset.value || 0);
    node.dataset.value = String(to);
    cancelAnimationFrame(node.raf);
    if (still() || from === to) {
      node.textContent = format(to);
      return;
    }
    const start = performance.now();
    const length = Math.min(900, 380 + Math.abs(to - from) * 4);
    const tick = (now) => {
      const t = Math.min((now - start) / length, 1);
      const eased = 1 - (1 - t) ** 3;
      node.textContent = format(Math.round(from + (to - from) * eased));
      if (t < 1) node.raf = requestAnimationFrame(tick);
    };
    node.raf = requestAnimationFrame(tick);
  }

  const WEB_API = "/api/v1/web";
  const CHECKOUT_REQUEST_KEY = "bymevpn-web:checkout-request";
  let refreshInFlight = null;
  let volatileCheckoutRequest = null;

  function resolveApiPath(path, body) {
    if (path === "/api/web/login") return `${WEB_API}/auth/telegram/create-session`;
    if (path === "/api/web/login/check") return `${WEB_API}/auth/telegram/check-session`;
    if (path === "/api/web/login/qr") return `${WEB_API}/auth/telegram/qr`;
    if (path === "/api/web/logout") return `${WEB_API}/auth/logout`;
    if (path === "/api/auth/login") return `${WEB_API}/auth/login`;
    if (path === "/api/auth/register") return `${WEB_API}/auth/register`;
    if (path === "/api/auth/reset") return `${WEB_API}/auth/password-reset/request`;
    if (path === "/api/auth/reset/confirm") return `${WEB_API}/auth/password-reset/confirm`;
    if (path === "/api/auth/profile") return `${WEB_API}/profile`;
    if (path === "/api/me") return `${WEB_API}/bootstrap`;
    if (path === "/api/devices") return `${WEB_API}/devices`;
    if (path === "/api/tariffs") return `${WEB_API}/plans`;
    if (path === "/api/quote") return `${WEB_API}/quote`;
    if (path === "/api/checkout") return `${WEB_API}/payment/create`;
    if (path === "/api/payments") return `${WEB_API}/payment/history`;
    if (path === "/api/gifts") return `${WEB_API}/gifts`;
    if (path === "/api/partner") return `${WEB_API}/partner`;
    if (path === "/api/trial") return `${WEB_API}/subscription/trial`;
    if (path === "/api/connection") return `${WEB_API}/connection`;
    const unlink = path.match(/^\/api\/devices\/([^/]+)\/unlink$/);
    if (unlink) return `${WEB_API}/devices/${unlink[1]}/unlink`;
    const giftRedeem = path.match(/^\/api\/gift\/([^/]+)\/redeem$/);
    if (giftRedeem) return `${WEB_API}/gift/${giftRedeem[1]}/redeem`;
    const giftOpen = path.match(/^\/api\/gift\/([^/]+)$/);
    if (giftOpen) return `${WEB_API}/gift/${giftOpen[1]}`;
    return path;
  }

  async function refreshWebSession() {
    if (!refreshInFlight) {
      refreshInFlight = fetch(`${WEB_API}/auth/refresh`, {
        method: "POST",
        cache: "no-store",
        credentials: "same-origin",
      }).then((response) => response.ok).catch(() => false).finally(() => {
        refreshInFlight = null;
      });
    }
    return refreshInFlight;
  }

  async function api(path, body, allowRefresh = true) {
    let target = resolveApiPath(path, body);
    let payload = body;

    if (path === "/api/checkout" && body) {
      const provider = body.method === "crypto" ? "crypto" : "yookassa";
      const requestKey = `${body.code}|${body.devices || 2}|${provider}`;
      let saved = memo(CHECKOUT_REQUEST_KEY) || volatileCheckoutRequest;
      if (!saved || saved.key !== requestKey) {
        const requestId = `web_${crypto.randomUUID().replace(/-/g, "")}`;
        saved = { key: requestKey, request_id: requestId };
        volatileCheckoutRequest = saved;
        memo(CHECKOUT_REQUEST_KEY, saved);
      }
      payload = {
        code: body.code,
        devices: body.devices || 2,
        provider,
        request_id: saved.request_id,
      };
      if (body.code.startsWith("gift:")) {
        payload.design = body.design;
        payload.message = body.message || "";
      }
    }

    let response;
    try {
      response = await fetch(target, {
        method: body === undefined ? "GET" : "POST",
        headers: body === undefined ? {} : { "Content-Type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(payload),
        cache: "no-store",
        credentials: "same-origin",
      });
      if (response.status === 401 && allowRefresh && target !== `${WEB_API}/auth/refresh`) {
        if (await refreshWebSession()) return api(path, body, false);
      }
    } catch (failure) {
      if (failure && failure.status !== undefined) throw failure;
      throw Object.assign(new Error("Нет связи. Проверьте интернет и попробуйте ещё раз."), { status: 0 });
    }
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const said = data.error || data.detail;
      const human = typeof said === "string" && /[а-яё]/i.test(said);
      throw Object.assign(new Error(human ? said : "Что-то пошло не так. Попробуйте ещё раз."), { status: response.status });
    }
    return data;
  }

  function screen(name) {
    for (const el of $$("[data-screen]")) {
      const show = el.dataset.screen === name;
      if (show && el.hidden) replay(el, "is-in");
      el.hidden = !show;
    }
    if (name !== "home") document.title = name === "auth" ? `${state.mode === "register" ? "Регистрация" : "Вход"} — ByMeVPN` : "ByMeVPN";
  }

  // --- Шаги входа. Адрес страницы меняется вместе с шагом: «Назад» браузера возвращает на прошлый

  // Один кабинет работает и как /my/ на основном домене, и как корень my.<домен>.
  const ON_MY_SUBDOMAIN = location.hostname.startsWith("my.");
  const BASE = ON_MY_SUBDOMAIN ? "" : "/my";
  const HOME = `${BASE}/`;
  const pagePath = (page = "") => page ? `${BASE}/${page}` : HOME;
  const normalizePath = (path) => {
    if (!ON_MY_SUBDOMAIN) return path;
    if (path === "/my" || path === HOME) return "/";
    return path.startsWith("/my/") ? path.slice(3) : path;
  };
  const PATHS = { login: pagePath("login"), register: pagePath("register"), forgot: pagePath("forgot"), telegram: pagePath("telegram"), reset: pagePath("reset") };
  const STEP_OF_PATH = { "/": "login", [HOME]: "login", [BASE || "/"]: "login", [PATHS.login]: "login", [PATHS.register]: "register", [PATHS.forgot]: "forgot", [PATHS.telegram]: "telegram", [PATHS.reset]: "reset" };
  // Корень кабинета зависит от хоста: / на my.<домен> и /my/ на основном домене.
  const isRootPath = (pathname = location.pathname) => pathname === "/" || pathname === HOME || pathname === BASE;
  const account = $('[data-form="account"]');
  const state = { mode: "login", email: "", password: "", tgUntil: 0, tgBusy: false };

  // Шаг входа: тот, что был виден, сменяется новым с коротким движением
  function showStep(shown) {
    for (const el of $$("[data-step]")) {
      const show = el.dataset.step === shown;
      if (show && el.hidden) replay(el, "is-in");
      el.hidden = !show;
    }
  }

  function step(name, { push = true } = {}) {
    const mode = name === "register" ? "register" : name === "login" ? "login" : null;
    const shown = mode ? "login" : name;
    showStep(shown);
    for (const el of $$("[data-error]")) el.textContent = "";
    if (mode) setMode(mode);
    if (push && PATHS[name] && location.pathname !== PATHS[name]) history.pushState({ step: name }, "", PATHS[name]);
    screen("auth");
    if (name === "telegram") startTelegram();
    const first = $(`[data-step="${shown}"] input:not([type="checkbox"])`);
    if (first && matchMedia("(hover: hover)").matches) first.focus();
  }

  function setMode(mode) {
    state.mode = mode;
    for (const tab of $$("[data-tab]")) tab.setAttribute("aria-selected", String(tab.dataset.tab === mode));
    $("[data-tabs]").dataset.mode = mode;
    // Поля только входа или только регистрации раскрываются и складываются по высоте, без скачка
    for (const el of $$("[data-only]")) {
      const closed = el.dataset.only !== mode;
      el.classList.toggle("is-closed", closed);
      el.inert = closed;
    }
    document.title = `${mode === "register" ? "Регистрация" : "Вход"} — ByMeVPN`;
    $("[data-title]").textContent = mode === "login" ? "Вход в ByMeVPN" : "Регистрация";
    $("[data-lead]").textContent = mode === "login"
      ? "Подписка, оплата и устройства без Telegram"
      : "Почта и пароль — и кабинет готов. Пробный период доступен при входе через Telegram";
    $("[data-submit]").textContent = mode === "login" ? "Войти" : "Создать аккаунт";
    account.elements.password.autocomplete = mode === "login" ? "current-password" : "new-password";
  }

  for (const tab of $$("[data-tab]")) tab.addEventListener("click", () => step(tab.dataset.tab));
  for (const link of $$("[data-go]")) link.addEventListener("click", () => step(link.dataset.go));
  addEventListener("popstate", () => {
    if (!$('[data-screen="auth"]').hidden) step(STEP_OF_PATH[location.pathname] || "login", { push: false });
  });

  // «Показать» пароль
  for (const eye of $$("[data-eye]")) {
    eye.addEventListener("click", () => {
      const field = eye.previousElementSibling;
      const show = field.type === "password";
      field.type = show ? "text" : "password";
      eye.textContent = show ? "Скрыть" : "Показать";
    });
  }

  function busy(button, on) {
    button.disabled = on;
    button.classList.toggle("is-busy", on);
  }

  // Как в Apple Pay: индикатор на кнопке становится галочкой, и только потом что-то меняется
  async function done(button) {
    button.classList.remove("is-busy");
    button.classList.add("is-done");
    await wait(620);
    button.classList.remove("is-done");
  }

  // «Скопировать» на секунду становится «Скопировано»
  function flash(button, text = "Скопировано") {
    if (!button.dataset.label) button.dataset.label = button.textContent;
    button.textContent = text;
    button.classList.add("is-flash");
    clearTimeout(button.flashTimer);
    button.flashTimer = setTimeout(() => {
      button.textContent = button.dataset.label;
      button.classList.remove("is-flash");
      delete button.dataset.label;
    }, 1500);
  }

  function failed(form, error, field = null) {
    const box = $("[data-error]", form.closest(".step"));
    box.textContent = error.message;
    replay(box, "is-in");
    const frame = field && field.closest(".input, .otp");
    if (frame) {
      replay(frame, "is-wrong");
      field.addEventListener("input", () => frame.classList.remove("is-wrong"), { once: true });
    }
  }

  // --- Вход и регистрация

  account.addEventListener("submit", async (event) => {
    event.preventDefault();
    const { email, password, consent } = account.elements;
    const error = $("[data-error]", account);
    error.textContent = "";
    if (!email.value.trim()) return failed(account, new Error("Введите почту."), email);
    if (password.value.length < 10 && state.mode === "register") return failed(account, new Error("Пароль — не короче 10 знаков."), password);
    if (!password.value) return failed(account, new Error("Введите пароль."), password);
    if (state.mode === "register" && !consent.checked) return failed(account, new Error("Отметьте согласие с условиями."));
    const button = $("[data-submit]");
    busy(button, true);
    try {
      if (state.mode === "login") {
        await api("/api/auth/login", { email: email.value, password: password.value });
        await enter();
      } else {
        state.email = email.value.trim();
        state.password = password.value;
        const signup = await sendSignup();
        if (signup.verification_required) {
          state.password = "";
          showCode();
        } else {
          await enter();
        }
      }
    } catch (failure) {
      failed(account, failure, state.mode === "login" ? password : null);
    } finally {
      busy(button, false);
    }
  });

  async function sendSignup() {
    const sent = await api("/api/auth/register", { email: state.email, password: state.password, consent: true });
    if (sent.verification_required) resendTimer(0);
    return sent;
  }

  // --- Код из письма

  const codeForm = $('[data-form="code"]');
  const resend = $("[data-resend]");

  function showCode() {
    $("[data-code-lead]").textContent = `Отправили письмо на ${state.email}. Откройте его и нажмите ссылку подтверждения. Затем вернитесь в кабинет и обновите страницу.`;
    codeForm.elements.code.value = "";
    codeForm.elements.code.disabled = true;
    otp.hidden = true;
    $(".btn", codeForm).hidden = true;
    resend.hidden = true;
    showStep("code");
  }

  // Клетки повторяют поле: цифра на месте, мигающая черта — где будет следующая
  const otp = $("[data-otp]");
  const cells = $$(".otp__cells i", otp);
  function paintCode() {
    const field = codeForm.elements.code;
    const digits = field.value.replace(/\D/g, "").slice(0, 6);
    if (field.value !== digits) field.value = digits;
    const focused = document.activeElement === field;
    cells.forEach((cell, i) => {
      const had = cell.textContent;
      cell.textContent = digits[i] || "";
      cell.classList.toggle("is-filled", Boolean(digits[i]));
      cell.classList.toggle("is-active", focused && i === Math.min(digits.length, 5) && digits.length < 6);
      if (digits[i] && !had) replay(cell, "is-pop");
    });
  }
  for (const type of ["input", "focus", "blur"]) codeForm.elements.code.addEventListener(type, paintCode);

  function resendTimer(seconds) {
    clearInterval(resend.timer);
    const until = Date.now() + seconds * 1000;
    const tick = () => {
      const left = Math.ceil((until - Date.now()) / 1000);
      resend.disabled = left > 0;
      resend.textContent = left > 0 ? `Отправить снова через ${left} с` : "Отправить снова";
      if (left <= 0) clearInterval(resend.timer);
    };
    tick();
    resend.timer = setInterval(tick, 1000);
  }

  resend.addEventListener("click", async () => {
    resend.disabled = true;
    try {
      await sendSignup();
    } catch (failure) {
      failed(codeForm, failure);
      resend.disabled = false;
    }
  });

  async function confirmCode() {
    const field = codeForm.elements.code;
    const code = field.value.replace(/\D/g, "");
    if (code.length !== 6) return;
    const button = $(".btn", codeForm);
    busy(button, true);
    try {
      await api("/api/auth/register/confirm", { email: state.email, code, ref: memo(REF_KEY) || undefined });
      memo(REF_KEY, null);
      state.password = "";
      await enter();
    } catch (failure) {
      field.value = "";
      paintCode();
      failed(codeForm, failure, field);
    } finally {
      busy(button, false);
    }
  }
  codeForm.addEventListener("submit", (event) => {
    event.preventDefault();
    confirmCode();
  });
  // Шесть цифр — подтверждаем сами: код из подсказки над клавиатурой вставляется целиком
  codeForm.elements.code.addEventListener("input", () => {
    if (codeForm.elements.code.value.replace(/\D/g, "").length === 6) confirmCode();
  });

  // --- Забыли пароль

  const forgot = $('[data-form="forgot"]');
  forgot.addEventListener("submit", async (event) => {
    event.preventDefault();
    const email = forgot.elements.email.value.trim();
    if (!email) return failed(forgot, new Error("Введите почту."), forgot.elements.email);
    const button = $(".btn", forgot);
    busy(button, true);
    try {
      await api("/api/auth/reset", { email });
      $("[data-sent-lead]").textContent = `Если ${email} зарегистрирована, ссылка для нового пароля уже в письме. Она действует 30 минут`;
      showStep("forgot-sent");
    } catch (failure) {
      failed(forgot, failure);
    } finally {
      busy(button, false);
    }
  });
  // Почта из формы входа переезжает в «Забыли пароль», чтобы не вводить её дважды
  $('[data-go="forgot"]').addEventListener("click", () => {
    forgot.elements.email.value = account.elements.email.value;
  });

  // --- Новый пароль по ссылке из письма

  const reset = $('[data-form="reset"]');
  // Токен — после #: эта часть адреса не уходит на сервер и в журналы. Сразу убираем его из адреса
  const resetToken = normalizePath(location.pathname) === PATHS.reset ? location.hash.slice(1) : "";
  if (resetToken) history.replaceState({ step: "reset" }, "", PATHS.reset);

  reset.addEventListener("submit", async (event) => {
    event.preventDefault();
    const field = reset.elements.password;
    if (field.value.length < 10) return failed(reset, new Error("Пароль — не короче 10 знаков."), field);
    const button = $(".btn", reset);
    busy(button, true);
    try {
      await api("/api/auth/reset/confirm", { token: resetToken, password: field.value });
      await enter();
    } catch (failure) {
      failed(reset, failure, field);
    } finally {
      busy(button, false);
    }
  });

  // --- Вход через Telegram: ссылка в бота готовится заранее и стоит в настоящей ссылке — по нажатию
  // Telegram открывается надёжнее, чем из скрипта. Пока шаг открыт, раз в 2 секунды спрашиваем, нажали ли «Войти»

  const tgStep = $('[data-step="telegram"]');
  const tgLink = $("[data-tg-link]");

  async function startTelegram() {
    if (state.tgBusy) return;
    state.tgBusy = true;
    tgLink.classList.add("is-busy");
    try {
      const data = await api("/api/web/login", {});
      state.tgToken = data.session_token;
      tgLink.href = data.bot_url;
      state.tgUntil = Date.now() + 10 * 60 * 1000;
      $("[data-tg-qr]").hidden = true;
      if (matchMedia("(hover: hover) and (pointer: fine)").matches) {
        try {
          const qr = await api("/api/web/login/qr", { token: data.session_token });
          if (qr.qr_svg) {
            $("[data-tg-qr-img]").innerHTML = qr.qr_svg;
            $("[data-tg-qr]").hidden = false;
          }
        } catch (_) {
          $("[data-tg-qr]").hidden = true;
        }
      }
    } catch (failure) {
      $("[data-error]", tgStep).textContent = failure.message;
    } finally {
      state.tgBusy = false;
      tgLink.classList.remove("is-busy");
    }
  }
  tgLink.addEventListener("click", () => ($("[data-tg-wait]").hidden = false));

  async function checkTelegram() {
    if (tgStep.hidden || $('[data-screen="auth"]').hidden || state.tgBusy || document.visibilityState !== "visible") return;
    if (Date.now() > state.tgUntil) return startTelegram(); // ссылка живёт 10 минут
    try {
      const { status } = await api("/api/web/login/check", { token: state.tgToken });
      if (status === "authenticated") await enter();
      else if (status === "expired") await startTelegram();
    } catch (_) {
      // Нет связи — спросим в следующий раз
    }
  }
  setInterval(checkTelegram, 3000);
  document.addEventListener("visibilitychange", checkTelegram);

  // --- Кабинет: разделы — свои адреса, переход без перезагрузки

  const AUTH_PATHS = new Set(Object.values(PATHS));
  const PAGE_OF_PATH = {
    [HOME]: "home", [BASE || "/"]: "home",
    [pagePath("connect")]: "connect", [pagePath("pay")]: "pay",
    [pagePath("friends")]: "friends", [pagePath("gifts")]: "gifts",
    [pagePath("gift")]: "gift", [pagePath("profile")]: "profile",
  };
  const SOON = {};
  const me = { profile: null, data: null, os: null, qr: null, devices: null };

  const rub = (kop) => `${(kop / 100).toLocaleString("ru-RU", { maximumFractionDigits: 2 })} ₽`;
  // Пока сумма добегает — целые рубли, в конце — точная, с копейками
  const rubRolling = (final) => (kop) => (kop === final ? rub(kop) : `${Math.round(kop / 100).toLocaleString("ru-RU")} ₽`);
  const plural = (n, one, few, many) => {
    const m10 = n % 10, m100 = n % 100;
    if (m10 === 1 && m100 !== 11) return one;
    if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
    return many;
  };
  const dayMonth = (iso) => new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long" }).format(new Date(iso));
  const ago = (iso) => {
    const minutes = Math.round((Date.now() - new Date(iso)) / 60000);
    if (minutes < 10) return "в сети сейчас";
    if (minutes < 60 * 24) return "сегодня";
    const days = Math.floor(minutes / 1440);
    return days === 1 ? "вчера" : `${days} ${plural(days, "день", "дня", "дней")} назад`;
  };

  function toast(text) {
    const box = $("[data-toast]");
    box.textContent = text;
    box.classList.remove("is-on");
    void box.offsetWidth;
    box.classList.add("is-on");
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => box.classList.remove("is-on"), 2800);
  }

  function el(tag, attrs = {}, text = "") {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
    node.textContent = text;
    return node;
  }

  async function enter() {
    const [profile, data] = await Promise.all([api("/api/auth/profile"), api("/api/me")]);
    me.profile = profile;
    me.data = data;
    friends.data = null;
    friends.qr = null;
    renderMe();
    renderHome();
    screen("home");
    memo(GIFT_KEY, null);
    const currentPath = normalizePath(location.pathname);
    const path = AUTH_PATHS.has(currentPath) ? HOME : currentPath;
    route(path, { replace: true });
    watchPayment();
  }

  async function refresh() {
    me.data = await api("/api/me");
    me.qr = null;
    me.devices = null;
    renderMe();
    renderHome();
  }

  const TITLES = { home: "Главная", connect: "Подключение", pay: "Оплата", friends: "Друзья", gifts: "Подарки", gift: "Подарок", profile: "Профиль" };
  const scrolls = new Map(); // где человек остановился в каждом разделе: «Назад» возвращает туда же
  let shownPage = null;
  if ("scrollRestoration" in history) history.scrollRestoration = "manual";

  function navigate(path) {
    const [rawPathname, hash] = path.split("#");
    const pathname = normalizePath(rawPathname);
    const nextUrl = pathname + (hash ? `#${hash}` : "");
    if (nextUrl !== location.pathname + location.hash) history.pushState({}, "", nextUrl);
    route(pathname, { hash });
  }

  function route(pathname, { replace = false, hash = location.hash.slice(1), back = false } = {}) {
    pathname = normalizePath(pathname);
    let page = PAGE_OF_PATH[pathname] || "home";
    const same = page === shownPage;
    if (shownPage && !same) scrolls.set(shownPage, window.scrollY);
    if (replace) history.replaceState({}, "", (PAGE_OF_PATH[pathname] ? pathname : HOME) + (hash ? `#${hash}` : ""));
    for (const section of $$("[data-page]")) {
      const show = section.dataset.page === page;
      if (show && !same) replay(section, back ? "is-back" : "is-in");
      section.hidden = !show;
    }
    for (const link of $$("[data-tab-of]")) link.toggleAttribute("aria-current", link.dataset.tabOf === page);
    shownPage = page;
    document.title = `${TITLES[page] || "Кабинет"} — ByMeVPN`;
    slideAll();
    if (page === "soon") $("[data-soon-title]").textContent = SOON[pathname] || "";
    if (page === "connect") renderConnect();
    if (page === "pay") renderPay();
    if (page === "friends") renderFriends();
    if (page === "gifts") renderGifts();
    if (page === "gift") renderGiftOpen(hash);
    if (page === "profile") renderProfile();
    if (page === "home") loadQr($('[data-page="home"]'));
    const target = hash && document.getElementById(hash);
    if (target) target.scrollIntoView({ block: "start", behavior: same && !still() ? "smooth" : "auto" });
    else if (!same) window.scrollTo(0, back ? scrolls.get(page) || 0 : 0);
  }

  // Подложка под выбранным разделом переезжает, а не перескакивает
  function slideAll() {
    for (const nav of $$("[data-slide]")) {
      const slider = $(".slider", nav);
      const link = $("a[aria-current]", nav);
      if (!link || !nav.offsetWidth) {
        slider.style.opacity = "0";
        continue;
      }
      slider.style.opacity = "1";
      slider.style.width = `${link.offsetWidth}px`;
      slider.style.transform = `translateX(${link.offsetLeft}px)`;
      if (!nav.dataset.ready) requestAnimationFrame(() => (nav.dataset.ready = "1"));
    }
  }
  addEventListener("resize", slideAll);
  if (document.fonts) document.fonts.ready.then(slideAll);

  // Шапка становится стеклянной, когда страницу прокрутили
  const top = $(".top");
  const onScroll = () => top.classList.toggle("is-scrolled", window.scrollY > 8);
  addEventListener("scroll", onScroll, { passive: true });

  document.addEventListener("click", (event) => {
    const link = event.target.closest("a[data-link]");
    if (!link || event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    closeMenu();
    navigate(link.getAttribute("href"));
  });
  addEventListener("popstate", () => {
    if (!$('[data-screen="home"]').hidden) route(location.pathname, { back: true });
  });

  // Меню профиля: почта и «Выйти» (весь профиль — в следующей части)
  const meButton = $("[data-me]");
  const meMenu = $("[data-me-menu]");
  function closeMenu() {
    meMenu.hidden = true;
    meButton.setAttribute("aria-expanded", "false");
  }
  meButton.addEventListener("click", (event) => {
    event.stopPropagation();
    meMenu.hidden = !meMenu.hidden;
    meButton.setAttribute("aria-expanded", String(!meMenu.hidden));
  });
  document.addEventListener("click", (event) => {
    if (!meMenu.hidden && !event.target.closest(".me")) closeMenu();
  });
  addEventListener("keydown", (event) => event.key === "Escape" && closeMenu());

  function renderMe() {
    const { email, telegram } = me.profile;
    meButton.textContent = (email || "B").slice(0, 1).toUpperCase();
    $("[data-me-who]").textContent = email ? email : telegram ? "Вход через Telegram" : "";
    const friendsTab = $('[data-tab-of="friends"]');
    if (friendsTab) friendsTab.style.display = telegram ? "" : "none";
    const balanceLabel = $("[data-balance]");
    if (balanceLabel) balanceLabel.textContent = me.data.balance_kop > 0 ? rub(me.data.balance_kop) : "";
  }

  // --- Главная

  function subscription() {
    return me.data && me.data.subscription;
  }

  function actionButton(text, { href = null, ghost = false, onClick = null } = {}) {
    const node = href ? el("a", { class: `btn${ghost ? " btn--ghost" : ""}`, href, "data-link": "" }, text) : el("button", { class: `btn${ghost ? " btn--ghost" : ""}`, type: "button" }, text);
    if (onClick) node.addEventListener("click", () => onClick(node));
    return node;
  }

  function renderHome() {
    const data = me.data;
    const sub = subscription();
    const card = $("[data-pass]");
    const chip = $("[data-chip]");
    const days = $("[data-days]");
    const active = sub && sub.status === "active";
    const trial = active && sub.is_trial === true;
    card.classList.remove("is-silver", "is-gold", "is-off");
    if (active && sub.tier !== "green") card.classList.add(`is-${sub.tier}`);
    if (!active) card.classList.add("is-off");
    $("[data-pass-frog]").src = active ? "/img/frog-play-still.webp" : "/img/frog-sleep.webp";
    chip.className = `chip${!active ? " is-off" : sub.renew_soon ? " is-warn" : ""}`;
    chip.textContent = !sub ? "Нет подписки" : !active ? "Не активна" : trial ? "Пробный период" : "Активна";
    days.classList.toggle("is-text", !active);
    if (active) {
      let number = $(".num", days);
      if (!number) {
        number = el("span", { class: "num" });
        days.replaceChildren(number, el("small"));
      }
      countUp(number, sub.days_left);
      $("small", days).textContent = plural(sub.days_left, "день остался", "дня осталось", "дней осталось");
      $("[data-till]").textContent = `До ${dayMonth(sub.expire_at)}`;
    } else {
      days.textContent = sub ? "Подписка закончилась" : "Подписки пока нет";
      $("[data-till]").textContent = sub ? `Закончилась ${dayMonth(sub.expire_at)}` : "";
    }

    const title = $("[data-hero-title]");
    const text = $("[data-hero-text]");
    const actions = $("[data-hero-actions]");
    const price = sub && sub.last_plan ? sub.last_plan.rub : data.month_rub;
    if (active) {
      title.textContent = sub.renew_soon ? "Пора продлить" : "Всё работает";
      text.textContent = trial
        ? `Пробный период до ${dayMonth(sub.expire_at)}. Выберите срок, чтобы доступ не прервался.`
        : `${sub.last_plan ? `Подписка на ${sub.last_plan.title.toLowerCase()}, до` : "Подписка до"} ${dayMonth(sub.expire_at)}. Продлите заранее — дни добавятся к оставшимся.`;
      actions.replaceChildren(
        actionButton(trial ? `Выбрать срок от ${data.month_rub} ₽` : `Продлить за ${price.toLocaleString("ru-RU")} ₽`, { href: pagePath("pay") }),
        actionButton("Подключить устройство", { href: pagePath("connect"), ghost: true }),
      );
    } else if (sub) {
      title.textContent = "Вернуть доступ";
      text.textContent = "Устройства и настройки сохранены: после оплаты всё заработает само.";
      actions.replaceChildren(actionButton(`Продлить от ${data.month_rub} ₽`, { href: pagePath("pay") }));
    } else {
      title.textContent = data.trial_available ? "Три дня бесплатно" : "Выберите срок";
      text.textContent = data.trial_available
        ? "Попробуйте все страны без оплаты. Подписка не продлевается сама."
        : `Подписка от ${data.month_rub} ₽ в месяц: 2 устройства и трафик без лимита.`;
      actions.replaceChildren(
        ...(data.trial_available ? [actionButton("Попробовать бесплатно", { onClick: startTrial })] : []),
        actionButton(`Выбрать срок${data.trial_available ? "" : ` от ${data.month_rub} ₽`}`, { href: pagePath("pay"), ghost: data.trial_available }),
      );
    }

    // Ссылку подписки копировать нечего, пока подписки нет
    for (const button of $$("[data-copy]")) button.hidden = !sub;

    // Плитки
    const limit = sub ? sub.devices_limit || 2 : 2;
    const count = sub ? sub.devices : 0;
    $("[data-dev-count]").textContent = count == null ? `— из ${limit}` : `${count} из ${limit}`;
    $("[data-dev-dots]").replaceChildren(...Array.from({ length: limit }, (_, i) => el("i", count != null && i < count ? {} : { class: "off" })));
    $("[data-dev-names]").textContent = count == null ? "Сверьте список в разделе «Подключение»" : count ? "Посмотреть и отвязать" : "Пока ни одного";
    const friendsTile = $("[data-friends]")?.closest(".tile");
    if (data.friends) {
      const invited = data.friends.invited;
      $("[data-friends]").textContent = data.friends.earned_kop > 0 ? `+${rub(data.friends.earned_kop)}` : `${invited} ${plural(invited, "друг", "друга", "друзей")}`;
      $("[data-friends-note]").textContent = data.friends.earned_kop > 0
        ? `${invited} ${plural(invited, "друг", "друга", "друзей")} с вами`
        : "Приглашайте друзей по ссылке бота — начисления учитываются автоматически";
      if (friendsTile) friendsTile.style.display = "";
    } else if (friendsTile) {
      friendsTile.style.display = "none";
    }
  }

  async function startTrial(button) {
    busy(button, true);
    try {
      await api("/api/trial", {});
      await done(button);
      await refresh();
      await moment({ title: "Пробный период включён", big: "3 дня", note: "Все страны без оплаты. Теперь подключите устройство — это минута." });
      navigate(pagePath("connect"));
    } catch (failure) {
      toast(failure.message);
    } finally {
      busy(button, false);
    }
  }

  // QR ссылки подписки: на компьютере, чтобы подключить телефон камерой. Рисунок SVG с нашего сервера
  async function loadQr(page) {
    const box = $(".qr", page);
    if (!subscription() || !matchMedia("(hover: hover) and (pointer: fine)").matches) {
      box.hidden = true;
      const note = $("[data-qr-note]", page);
      if (note) note.hidden = true;
      return;
    }
    try {
      if (!me.qr) {
        const connection = await api("/api/connection");
        me.qr = connection.qr_svg || null;
      }
      if (!me.qr) return;
      $("[data-qr-img]", page).innerHTML = me.qr;
      box.hidden = false;
      const note = $("[data-qr-note]", page);
      if (note) note.hidden = false;
    } catch (_) {
      // Без QR остаются кнопки
    }
  }

  for (const button of $$("[data-copy]")) {
    button.addEventListener("click", async () => {
      const sub = subscription();
      if (!sub || !sub.url) return toast("Сначала оформите подписку");
      try {
        await navigator.clipboard.writeText(sub.url);
        flash(button);
      } catch (_) {
        toast("Не получилось скопировать");
      }
    });
  }

  // --- Подключение

  const OSES = [["ios", "iPhone"], ["android", "Android"], ["windows", "Windows"], ["mac", "Mac"], ["linux", "Linux"], ["tv", "Телевизор"]];
  function detectOs() {
    const ua = navigator.userAgent;
    if (/iPhone|iPad|iPod/.test(ua) || (/Mac/.test(ua) && navigator.maxTouchPoints > 1)) return "ios";
    if (/Android/.test(ua)) return /TV|AFT/.test(ua) ? "tv" : "android";
    if (/Windows/.test(ua)) return "windows";
    if (/Mac/.test(ua)) return "mac";
    return "linux";
  }

  function renderConnect() {
    const sub = subscription();
    $("[data-no-sub]").hidden = Boolean(sub);
    $("[data-has-sub]").hidden = !sub;
    if (!sub) {
      const data = me.data;
      $("[data-none-actions]").replaceChildren(
        ...(data.trial_available ? [actionButton("Попробовать бесплатно", { onClick: startTrial })] : []),
        actionButton("Выбрать срок", { href: pagePath("pay"), ghost: data.trial_available }),
      );
      return;
    }
    me.os = me.os || detectOs();
    $("[data-os]").replaceChildren(...OSES.map(([key, name]) => {
      const tab = el("button", { type: "button", role: "tab", "aria-selected": String(key === me.os) }, name);
      tab.addEventListener("click", () => {
        me.os = key;
        renderConnect();
      });
      return tab;
    }));
    const tv = me.os === "tv";
    const stores = window.ByMeStores && window.ByMeStores.forPlatform(tv ? "android" : me.os);
    $("[data-install-note]").textContent = tv
      ? "Установите Happ на телевизор из магазина приложений или файлом .apk."
      : "Бесплатное приложение, через которое работает подписка.";
    $("[data-stores]").replaceChildren(...(stores ? [stores.main, ...stores.more] : []).map(([name, hint, url], i) => {
      const link = el("a", { class: `store${i === 0 ? " is-main" : ""}`, href: url, target: "_blank", rel: "noopener" });
      link.append(el("b", {}, name), el("span", {}, hint));
      return link;
    }));
    $("[data-step-add]").hidden = tv;
    $("[data-step-tv]").hidden = !tv;
    loadQr($('[data-page="connect"]'));
    loadDevices();
  }

  $("[data-add]").addEventListener("click", () => {
    const sub = subscription();
    if (sub && sub.url) location.href = `happ://add/${sub.url}`;
  });

  const tvForm = $("[data-tv-form]");
  if (tvForm) tvForm.closest(".block")?.remove();
  tvForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const field = tvForm.elements.code;
    const button = $(".btn", tvForm);
    $("[data-error]", tvForm.parentElement).textContent = "";
    busy(button, true);
    try {
      await api("/api/tv", { code: field.value.trim() });
      field.value = "";
      toast("Подписка отправлена на телевизор");
    } catch (failure) {
      $("[data-error]", tvForm.parentElement).textContent = failure.message;
    } finally {
      busy(button, false);
    }
  });

  async function loadDevices() {
    const list = $("[data-dev-list]");
    if (!me.devices) skeleton(list, 2, "li");
    try {
      if (!me.devices) me.devices = await api("/api/devices");
    } catch (failure) {
      list.replaceChildren(el("li", { class: "empty" }, failure.message));
      return;
    }
    const { devices, limit } = me.devices;
    $("[data-dev-limit]").textContent = limit ? `${devices.length} из ${limit}` : "";
    if (!devices.length) {
      list.replaceChildren(el("li", { class: "empty" }, "Пока ни одного. Добавьте подписку в приложение — устройство появится здесь."));
      return;
    }
    list.replaceChildren(...devices.map((device) => {
      const row = el("li");
      const about = el("div", {}, device.name);
      about.append(el("small", {}, device.seen_at || "Подключено"));
      const unlink = el("button", { class: "unlink", type: "button" }, "Отвязать");
      unlink.addEventListener("click", async () => {
        const sure = await ask({
          title: `Отвязать ${device.name}?`,
          text: "На этом устройстве перестанет работать VPN. Место освободится для другого.",
          yes: "Отвязать", danger: true,
        });
        if (!sure) return;
        unlink.disabled = true;
        try {
          await api(`/api/devices/${encodeURIComponent(device.key)}/unlink`, {});
          row.classList.add("is-leaving");
          await wait(260);
          me.devices = null;
          await refresh();
          loadDevices();
          toast("Устройство отвязано");
        } catch (failure) {
          unlink.disabled = false;
          toast(failure.message);
        }
      });
      row.append(about, unlink);
      return row;
    }));
  }

  // --- Оплата. Выбранная покупка — справа в «К оплате»: срок, место для устройства или пополнение

  const pay = { tariffs: null, item: null };
  const PAY_KEY = "bymevpn-web:pay-return";

  // Расчёт цены с сервера (/api/quote) для панели оплаты root: строки цены, итог, выбор устройств и
  // сколько выйдет с комиссией каждой платёжки. Тот же расчёт сервер выставит при оплате.
  // item() — что покупают сейчас ({code, devices}), changed() — перерисовать панель
  function quotePanel(root, item, changed) {
    const state = { quote: null, ask: 0, key: null };
    const keyOf = (it) => `${it.code}|${it.devices ?? ""}`;
    async function load() {
      const it = item();
      if (!it) return;
      const ask = ++state.ask;
      state.key = keyOf(it);
      try {
        const result = await api("/api/quote", { code: it.code, devices: it.devices ?? null });
        if (ask !== state.ask) return; // пока ждали, выбрали другое
        state.quote = result;
        if (result.devices) it.devices = result.devices.value;
        state.key = keyOf(it);
        changed();
      } catch (_) {
        if (ask === state.ask) state.key = null;
      }
    }
    function step(delta) {
      const it = item();
      const range = state.quote && state.quote.devices;
      if (!it || !range) return;
      const options = range.options || [range.min, 5, range.max];
      const next = delta > 0
        ? options.find((value) => value > range.value)
        : [...options].reverse().find((value) => value < range.value);
      if (next === undefined) return;
      it.devices = next;
      root.querySelector("[data-pick-value]").textContent = String(next);
      load();
    }
    root.querySelector("[data-pick-less]").addEventListener("click", () => step(-1));
    root.querySelector("[data-pick-more]").addEventListener("click", () => step(1));
    // Рисует выбор устройств и расчёт; возвращает расчёт, если он для того, что выбрано сейчас
    function render(data) {
      const it = item();
      const quote = it && state.quote && state.quote.code === it.code && state.key === keyOf(it) ? state.quote : null;
      if (it && !quote && state.key !== keyOf(it)) load();
      const range = quote && quote.devices;
      root.querySelector("[data-pick]").hidden = !range;
      if (range) {
        root.querySelector("[data-pick-value]").textContent = String(range.total);
        root.querySelector("[data-pick-less]").disabled = range.value <= range.min;
        root.querySelector("[data-pick-more]").disabled = range.value >= range.max;
      }
      const bill = root.querySelector("[data-bill]");
      const note = root.querySelector("[data-bill-note]");
      bill.hidden = !quote;
      note.hidden = !(quote && quote.note);
      if (!quote) return null;
      note.textContent = quote.note || "";
      const rows = quote.lines.map((line) => [line.title, `${line.rub < 0 ? "−" : ""}${Math.abs(line.rub).toLocaleString("ru-RU")} ₽`, ""]);
      rows.push(["Итого", `${quote.rub.toLocaleString("ru-RU")} ₽`, "bill__total"]);
      bill.replaceChildren(...rows.flatMap(([title, value, mark]) => {
        const dt = el("dt", mark ? { class: mark } : {}, title);
        const dd = el("dd", mark ? { class: mark } : {}, value);
        return [dt, dd];
      }));
      return quote;
    }
    return { render, load };
  }

  function memo(key, value) {
    try {
      if (value === undefined) return JSON.parse(localStorage.getItem(key));
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify(value));
    } catch (_) {
      return null; // Хранилище браузера недоступно (частный режим) — обходимся без него
    }
    return null;
  }

  async function renderPay() {
    if (!pay.tariffs) skeleton($("[data-plans]"), 4, "span", "sk sk--plan");
    try {
      if (!pay.tariffs) pay.tariffs = await api("/api/tariffs");
    } catch (failure) {
      $("[data-pay-error]").textContent = failure.message;
      return;
    }
    const data = pay.tariffs;
    const sub = subscription();
    const rawLast = sub && sub.last_plan ? sub.last_plan.code : "3m";
    const last = ({ "1m": "month", "3m": "m3", "6m": "m6", "12m": "m12" })[rawLast] || rawLast;
    if (!pay.item) pay.item = planItem(data.tariffs.find((plan) => plan.code === last) || data.tariffs[1] || data.tariffs[0]);

    $("[data-plans]").replaceChildren(...data.tariffs.map((plan) => {
      const button = el("button", {
        type: "button", role: "radio", class: `plan card${plan.tier === "green" ? "" : ` is-${plan.tier}`}`,
        "aria-checked": String(pay.item.code === plan.code),
      });
      button.append(el("span", { class: "plan__title" }, plan.title), el("span", { class: "plan__price" }, `от ${plan.rub.toLocaleString("ru-RU")} ₽`));
      const foot = el("span", { class: "plan__foot" });
      foot.append(el("span", { class: "plan__per" }, plan.months > 1 ? `${plan.per_month} ₽/мес` : `${plan.days} дней`));
      if (plan.save > 0) foot.append(el("span", { class: "plan__save" }, `−${plan.save}%`));
      button.append(foot);
      button.addEventListener("click", () => choose(planItem(plan)));
      return button;
    }));
    $("[data-plans-note]").textContent = sub && sub.status === "active"
      ? "Новый срок добавится к оставшимся дням. Цена от тарифа на 2 устройства. Лимит — 2, 5 или 10 устройств, выберите в блоке оплаты."
      : "Чем дольше срок, тем дешевле месяц. Цена от тарифа на 2 устройства; лимит можно изменить ниже.";

    const device = data.devices;
    $("[data-device-block]").hidden = !device.available && !device.reason;
    $("[data-device-note]").textContent = device.available
      ? `Сейчас ${device.base + device.extra} устройства. Ещё одно — ${device.month_rub} ₽ в месяц, до конца подписки ${device.rub} ₽.`
      : device.reason || "";
    const deviceBuy = $("[data-device-buy]");
    deviceBuy.hidden = !device.available;
    deviceBuy.textContent = device.available ? `Добавить место за ${device.rub} ₽` : "";

    $("[data-amounts]").replaceChildren(...data.topup.amounts.map((amount) => {
      const button = el("button", { type: "button" }, `${amount.toLocaleString("ru-RU")} ₽`);
      button.addEventListener("click", () => choose(topupItem(amount)));
      return button;
    }));
    renderCheckout();
    loadHistory();
  }

  function planItem(plan) {
    return { code: plan.code, rub: plan.rub, what: `Подписка на ${plan.title.toLowerCase()}`, kind: "plan" };
  }
  function topupItem(amount) {
    return { code: `topup:${amount}`, rub: amount, what: "Пополнение баланса", kind: "topup" };
  }

  function choose(item) {
    pay.item = item;
    $("[data-pay-error]").textContent = "";
    for (const plan of $$(".plan")) plan.setAttribute("aria-checked", "false");
    if (item.kind === "plan") renderPay();
    else renderCheckout();
    // На телефоне итог под сроками: показываем его, чтобы было видно, что выбрано
    if (!matchMedia("(min-width: 900px)").matches) $("[data-checkout]").scrollIntoView({ behavior: "smooth", block: "center" });
  }

  const mainQuote = quotePanel($("[data-checkout]"), () => pay.item, () => renderCheckout());

  function renderCheckout() {
    const { item } = pay;
    const data = pay.tariffs;
    const quote = mainQuote.render(data);
    const sum = quote ? quote.rub : item.rub;
    countUp($("[data-sum]"), sum, (value) => `${value.toLocaleString("ru-RU")} ₽`);
    $("[data-what]").textContent = item.what;
    const discount = $("[data-discount]");
    discount.hidden = !(item.kind === "plan" && data.discount > 0);
    discount.textContent = `Скидка ${data.discount}% по промокоду уже в цене`;
    // Основная оплата — ЮKassa, как в Telegram-боте. На кнопке — сумма с комиссией,
    // которую считает сервер; пока расчёт не пришёл, платить нельзя.
    const total = (method) => (quote && quote.pay[method] ? rub(quote.pay[method].total_kop) : "…");
    const main = $('[data-pay="yookassa"]');
    main.textContent = `YooKassa · ${total("yookassa")}`;
    main.hidden = !data.methods.yookassa;
    main.disabled = !quote;
    const second = $('[data-pay="crypto"]');
    second.textContent = `CryptoBot · ${total("crypto")}`;
    second.hidden = !data.methods.crypto;
    second.disabled = !quote;
    const balance = $('[data-pay="balance"]');
    balance.hidden = item.kind === "topup" || data.balance_kop < sum * 100;
    balance.disabled = !quote;
    balance.textContent = `С баланса (${rub(data.balance_kop)})`;
    $('[data-pay="test"]').hidden = !data.methods.test;
  }

  $("[data-device-buy]").addEventListener("click", () => {
    const device = pay.tariffs.devices;
    choose({ code: "device", rub: device.rub, what: "Место для ещё одного устройства", kind: "device" });
  });

  const topupForm = $("[data-topup-form]");
  if (topupForm) topupForm.closest(".block")?.remove();
  topupForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const { min, max } = pay.tariffs.topup;
    const amount = Number(topupForm.elements.amount.value.replace(/\D/g, ""));
    const error = $("[data-topup-error]");
    error.textContent = "";
    if (!amount || amount < min || amount > max) {
      error.textContent = `Сумма — от ${min} до ${max.toLocaleString("ru-RU")} ₽.`;
      return;
    }
    choose(topupItem(amount));
  });

  for (const button of $$("[data-pay]")) {
    button.addEventListener("click", async () => {
      const method = button.dataset.pay;
      const { item } = pay;
      const error = $("[data-pay-error]");
      error.textContent = "";
      busy(button, true);
      try {
        const result = await api("/api/checkout", { code: item.code, method, devices: item.devices ?? 2 });
        if (result.payment_url) {
          memo(PAY_KEY, { until: Date.now() + 15 * 60 * 1000, paid: me.data.paid_count || 0, kind: item.kind, rub: item.rub, before: snapshot() });
          location.assign(result.payment_url);
          return;
        }
        const before = snapshot();
        await done(button);
        pay.tariffs = null;
        await refresh();
        navigate("/my/");
        await celebrate(item.kind, before, result.pending, item.rub);
      } catch (failure) {
        error.textContent = failure.message;
      } finally {
        busy(button, false);
      }
    });
  }

  // Вернулись со страницы оплаты: об оплате платёжная система сообщает серверу сама, страница ждёт её до 15 минут
  async function watchPayment() {
    const saved = memo(PAY_KEY);
    if (!saved || Date.now() > saved.until) return memo(PAY_KEY, null);
    // Подарок не повышает paid_count: его статус подтверждает вебхук, а
    // страница «Подарки» сама перечитывает список после возврата с оплаты.
    if (saved.kind === "gift") return memo(PAY_KEY, null);
    if ((me.data.paid_count || 0) > saved.paid) {
      memo(PAY_KEY, null);
      memo(CHECKOUT_REQUEST_KEY, null);
      volatileCheckoutRequest = null;
      pay.tariffs = null;
      await celebrate(saved.kind || "plan", saved.before || null, false, saved.rub, "Оплата получена");
      return;
    }
    clearTimeout(watchPayment.timer);
    watchPayment.timer = setTimeout(async () => {
      if (document.visibilityState === "visible") await refresh().catch(() => {});
      watchPayment();
    }, 5000);
  }

  // Промокоды в веб-кабинете пока не поддерживаются сервером — убираем
  // весь блок, а не оставляем пустой заголовок «Промокод».
  const promoForm = $("[data-promo-form]");
  promoForm.closest(".block")?.remove();
  promoForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const field = promoForm.elements.code;
    const error = $("[data-promo-error]");
    error.textContent = "";
    if (!field.value.trim()) return;
    const button = $(".btn", promoForm);
    busy(button, true);
    try {
      const result = await api("/api/promo", { code: field.value.trim() });
      field.value = "";
      pay.tariffs = null;
      pay.item = null;
      if (result.kind === "discount") {
        toast(`Скидка ${result.value}% на следующую оплату подписки`);
      } else if (result.kind === "partner") {
        toast("Промокод применён");
      } else {
        await refresh();
        toast(result.pending ? "Промокод принят, дни зачислятся в течение нескольких минут" : `Промокод применён: +${result.value} ${plural(result.value, "день", "дня", "дней")}`);
      }
      renderPay();
    } catch (failure) {
      error.textContent = failure.message;
    } finally {
      busy(button, false);
    }
  });

  async function loadHistory() {
    const list = $("[data-history]");
    if (!list.children.length) skeleton(list, 3, "li");
    try {
      const { items } = await api("/api/payments");
      if (!items.length) {
        list.replaceChildren(el("li", { class: "empty" }, "Платежей пока нет."));
        return;
      }
      list.replaceChildren(...items.map((item) => {
        const row = el("li", item.refunded ? { class: "is-refunded" } : {});
        const about = el("div", {}, item.title);
        about.append(el("small", {}, `${dayMonth(item.created_at)}, ${item.method}${item.refunded ? ", возвращён" : ""}`));
        row.append(about, el("b", {}, item.amount.replace(/ RUB$/, " ₽")));
        return row;
      }));
    } catch (failure) {
      list.replaceChildren(el("li", { class: "empty" }, failure.message));
    }
  }

  function signedOut() {
    closeMenu();
    me.profile = me.data = me.qr = me.devices = null;
    pay.tariffs = pay.item = null;
    step("login");
  }
  for (const button of $$("[data-logout]")) {
    button.addEventListener("click", async () => {
      await api("/api/web/logout", {}).catch(() => {});
      signedOut();
    });
  }

  // --- Друзья

  const REF_KEY = "bymevpn-web:ref";
  const GIFT_KEY = "bymevpn-web:gift";
  const friends = { data: null, qr: null };

  async function share(url, text) {
    if (navigator.share) {
      try {
        await navigator.share({ text, url });
        return;
      } catch (error) {
        if (error && error.name === "AbortError") return;
      }
    }
    await copy(url, "Ссылка скопирована: отправьте её в любом мессенджере");
  }

  async function copy(text, said = "Скопировано", button = null) {
    try {
      await navigator.clipboard.writeText(text);
      if (button && button.classList.contains("btn")) flash(button);
      else toast(said);
    } catch (_) {
      toast("Не получилось скопировать");
    }
  }

  async function renderFriends() {
    try {
      if (!friends.data) friends.data = await api("/api/partner");
    } catch (failure) {
      toast(failure.message);
      return;
    }
    const data = friends.data;
    if (data.available === false) {
      $("[data-fr-invited]").textContent = "—";
      $("[data-fr-paying]").textContent = "—";
      $("[data-fr-earned]").textContent = "—";
      $("[data-fr-hold]").textContent = "";
      $("[data-fr-rule]").textContent = data.reason;
      $("[data-fr-link]").textContent = "";
      $("[data-fr-share]").hidden = true;
      $("[data-fr-copy]").hidden = true;
      $("[data-fr-qr]").hidden = true;
      return;
    }
    $("[data-fr-share]").hidden = false;
    $("[data-fr-copy]").hidden = false;
    countUp($("[data-fr-invited]"), data.invited);
    countUp($("[data-fr-paying]"), data.paying);
    countUp($("[data-fr-earned]"), data.partner_kop, rubRolling(data.partner_kop));
    $("[data-fr-hold]").textContent = data.hold_kop > 0 ? `ещё ${rub(data.hold_kop)} станут доступны позже` : "бонус, доступный сейчас";
    $("[data-fr-rule]").textContent =
      `Друг получает пробный период, а вы — ${data.percent}% с каждой подтверждённой оплаты. Начисление доступно сразу; вывод — через бота при балансе от 200 ₽.`;
    $("[data-fr-link]").textContent = data.link;
    $("[data-fr-qr]").hidden = true;
  }
  $("[data-fr-share]").addEventListener("click", () => share(friends.data.link, "Попробуй ByMeVPN: подключение за минуту, три дня бесплатно."));
  $("[data-fr-copy]").addEventListener("click", (event) => copy(friends.data.link, "Ссылка скопирована", event.currentTarget));

  // --- Подарки

  const DESIGNS = [["largo", "ByMeVPN"], ["birthday", "С днём рождения"], ["thanks", "Спасибо"], ["friend", "Другу"]];
  const gift = { design: "largo", term: "m3", items: null, devices: null };
  // Что дарим сейчас: срок и на сколько устройств карта (места сверху базовых)
  const giftItem = { code: "gift:m3", devices: null };
  const giftQuote = quotePanel($("[data-gift-checkout]"), () => {
    giftItem.code = `gift:${gift.term}`;
    return giftItem;
  }, () => renderGiftPay());
  // В каталоге сроки называются month/m3/m6/m12, а файлы карт — m1/m3/m6/m12.
  const cardTerm = (term) => (term === "month" || term === "1m" ? "m1" : ["m3", "m6", "m12"].includes(term) ? term : "m3");
  const cardImage = (design, term) => `/img/cards/${design === "largo" ? "byme" : design}-${cardTerm(term)}.svg`;

  async function renderGifts() {
    try {
      if (!pay.tariffs) pay.tariffs = await api("/api/tariffs");
    } catch (failure) {
      $("[data-gift-error]").textContent = failure.message;
      return;
    }
    $("[data-designs]").replaceChildren(...DESIGNS.map(([key, name]) => {
      const button = el("button", { type: "button", role: "radio", "aria-checked": String(key === gift.design), "aria-label": name });
      button.append(el("img", { src: cardImage(key, gift.term), alt: "", width: "1280", height: "840", loading: "lazy" }));
      button.addEventListener("click", () => {
        gift.design = key;
        renderGifts();
      });
      return button;
    }));
    $("[data-gift-terms]").replaceChildren(...pay.tariffs.tariffs.map((plan) => {
      const button = el("button", { type: "button", role: "radio", "aria-selected": String(plan.code === gift.term) }, plan.title);
      button.addEventListener("click", () => {
        gift.term = plan.code;
        renderGifts();
      });
      return button;
    }));
    $("[data-gift-preview]").src = cardImage(gift.design, gift.term);
    renderGiftPay();
    clearTimeout(loadMyGifts.timer);
    loadMyGifts();
    // Вернулись со страницы ЮKassa: подтверждение приходит вебхуком, поэтому
    // несколько раз перечитываем список, пока подарок не станет оплаченным.
    if (new URLSearchParams(location.search).get("paid") === "1") {
      let attempts = 0;
      const tick = async () => {
        gift.items = null;
        await loadMyGifts();
        const pending = (gift.items || []).some((item) => item.status === "pending");
        if (pending && ++attempts < 8) loadMyGifts.timer = setTimeout(tick, 3000);
        else history.replaceState(null, "", location.pathname + location.hash);
      };
      loadMyGifts.timer = setTimeout(tick, 2500);
    }
  }

  // Итог подарка: срок, на сколько устройств карта, расчёт и кнопки с суммой вместе с комиссией
  function renderGiftPay() {
    if (!pay.tariffs) return;
    const plan = pay.tariffs.tariffs.find((item) => item.code === gift.term);
    const quote = giftQuote.render(pay.tariffs);
    const sum = quote ? quote.rub : plan.gift_rub;
    $("[data-gift-sum]").textContent = `${sum.toLocaleString("ru-RU")} ₽`;
    $("[data-gift-what]").textContent = `Подарочная карта на ${plan.title.toLowerCase()}`;
    const total = (method) => (quote && quote.pay[method] ? rub(quote.pay[method].total_kop) : "…");
    const main = $('[data-gift-pay="yookassa"]');
    main.textContent = `ЮKassa · ${total("yookassa")}`;
    main.hidden = !pay.tariffs.methods.yookassa;
    main.disabled = !quote;
    const balance = $('[data-gift-pay="balance"]');
    balance.hidden = pay.tariffs.balance_kop < sum * 100;
    balance.disabled = !quote;
    balance.textContent = `С баланса (${rub(pay.tariffs.balance_kop)})`;
    $('[data-gift-pay="test"]').hidden = !pay.tariffs.methods.test;
  }

  async function loadMyGifts() {
    try {
      if (!gift.items) gift.items = (await api("/api/gifts")).gifts;
    } catch (_) {
      return;
    }
    $("[data-my-gifts-block]").hidden = !gift.items.length;
    const terms = Object.fromEntries((pay.tariffs ? pay.tariffs.tariffs : []).map((plan) => [plan.title, plan.code]));
    $("[data-my-gifts]").replaceChildren(...gift.items.map((item) => {
      const row = el("li");
      row.append(el("img", { src: cardImage(item.design, terms[item.title] || "m3"), alt: "", width: "1280", height: "840" }));
      const about = el("div");
      about.append(el("p", {}, `Подписка на ${item.title.toLowerCase()}`));
      if (item.message) about.append(el("small", { class: "quiet" }, `«${item.message}»`));
      if (item.status === "pending") {
        about.append(el("small", { class: "quiet" }, "Ожидает подтверждения оплаты"));
      } else if (item.status === "redeemed") {
        about.append(el("small", { class: "quiet" }, "Подарок уже активирован"));
      }
      const site = `${location.origin}${pagePath("gift")}#${item.code}`;
      const buttons = el("div", { class: "tile__btns" });
      const send = el("button", { class: "btn btn--small", type: "button" }, "Отправить");
      send.disabled = item.status !== "active";
      send.addEventListener("click", () => share(site, "Дарю тебе подписку ByMeVPN! Открой подарок:"));
      const tg = el("button", { class: "btn btn--small btn--ghost", type: "button" }, "Ссылка для Telegram");
      tg.disabled = item.status !== "active";
      tg.addEventListener("click", () => copy(item.link, "Ссылка для Telegram скопирована", tg));
      buttons.append(send, tg);
      about.append(buttons);
      row.append(about);
      return row;
    }));
  }

  for (const button of $$("[data-gift-pay]")) {
    button.addEventListener("click", async () => {
      const method = button.dataset.giftPay;
      const error = $("[data-gift-error]");
      error.textContent = "";
      busy(button, true);
      try {
        const message = $("[data-gift-message]").value.trim();
        const result = await api("/api/checkout", { code: `gift:${gift.term}`, method, design: gift.design, message, devices: giftItem.devices ?? null });
        const paymentUrl = result.payment_url || result.url;
        if (paymentUrl) {
          memo(CHECKOUT_REQUEST_KEY, null);
          memo(PAY_KEY, { until: Date.now() + 15 * 60 * 1000, paid: me.data.paid_count || 0, kind: "gift", before: snapshot() });
          location.assign(paymentUrl);
          return;
        }
        await done(button);
        pay.tariffs = null;
        gift.items = null;
        $("[data-gift-message]").value = "";
        await refresh();
        await moment({
          title: result.pending ? "Оплата прошла" : "Карта готова",
          note: result.pending ? "Карта появится через несколько минут." : "Отправьте её другу: она ниже, в «Готовых картах».",
        });
        await renderGifts();
        document.getElementById("my-gifts").scrollIntoView({ behavior: "smooth", block: "start" });
      } catch (failure) {
        error.textContent = failure.message;
      } finally {
        busy(button, false);
      }
    });
  }

  // Код подарка из ссылки любого вида: my.<домен>/gift#…, t.me/бот?start=gift_… или сам код
  const giftCode = (text) => {
    const value = String(text || "").trim();
    const found = value.match(/gift_([A-Za-z0-9_-]+)/) || value.match(/\/gift#([A-Za-z0-9_-]+)/);
    return found ? found[1] : /^[A-Za-z0-9_-]{4,64}$/.test(value) ? value : "";
  };

  async function redeem(code) {
    const before = snapshot();
    const result = await api(`/api/gift/${encodeURIComponent(code)}/redeem`, {});
    memo(GIFT_KEY, null);
    await refresh();
    navigate("/my/");
    await celebrate("gift-redeem", before, result.pending);
  }

  const redeemForm = $("[data-redeem-form]");
  redeemForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const error = $("[data-redeem-error]");
    error.textContent = "";
    const code = giftCode(redeemForm.elements.code.value);
    if (!code) {
      error.textContent = "Вставьте ссылку на подарок или его код.";
      return;
    }
    const button = $(".btn", redeemForm);
    busy(button, true);
    try {
      await redeem(code);
      redeemForm.elements.code.value = "";
    } catch (failure) {
      error.textContent = failure.message;
    } finally {
      busy(button, false);
    }
  });

  async function renderGiftOpen(code) {
    const error = $("[data-open-error]");
    const button = $("[data-open-redeem]");
    error.textContent = "";
    button.hidden = true;
    memo(GIFT_KEY, null); // Подарок показан — после следующего входа сюда больше не ведём
    if (!code) return navigate(`${pagePath("gifts")}#redeem`);
    try {
      const [card, tariffs] = await Promise.all([api(`/api/gift/${encodeURIComponent(code)}`), pay.tariffs ? pay.tariffs : api("/api/tariffs")]);
      pay.tariffs = tariffs;
      const term = (tariffs.tariffs.find((plan) => plan.title === card.title) || {}).code || "m3";
      $("[data-open-card]").src = cardImage(card.design, term);
      $("[data-open-title]").textContent = card.mine ? "Ваша подарочная карта" : "Вам подарили ByMeVPN";
      const msg = $("[data-open-msg]");
      msg.hidden = !card.message;
      msg.textContent = card.message ? `«${card.message}»` : "";
      $("[data-open-note]").textContent = card.status === "redeemed"
        ? "Этот подарок уже получен."
        : card.mine
          ? `Подписка на ${card.title.toLowerCase()}. Отправьте ссылку другу — он получит подписку сам.`
          : `Подписка на ${card.title.toLowerCase()}. Дни добавятся к вашей подписке.`;
      button.hidden = card.mine || card.status !== "active";
      button.onclick = async () => {
        busy(button, true);
        try {
          await redeem(code);
        } catch (failure) {
          error.textContent = failure.message;
        } finally {
          busy(button, false);
        }
      };
    } catch (failure) {
      memo(GIFT_KEY, null);
      $("[data-open-title]").textContent = "Подарок не найден";
      $("[data-open-note]").textContent = "Проверьте ссылку: возможно, её скопировали не полностью.";
      error.textContent = failure.status === 404 ? "" : failure.message;
    }
  }

  // --- Профиль

  const emailForm = $("[data-pr-email-form]");
  const emailCodeForm = $("[data-pr-code-form]");
  const passForm = $("[data-pr-pass-form]");
  let newEmail = "";

  let linking = null; // привязка Telegram, пока ждём кнопку в боте: { token, until }

  function renderProfile() {
    const { email, telegram } = me.profile;
    $("[data-pr-email]").textContent = email
      ? `Аккаунт зарегистрирован на ${email}.`
      : "Для этого аккаунта используется вход через Telegram.";
    emailForm.remove();
    emailCodeForm.remove();
    passForm.remove();
    $("[data-pr-pass-title]").textContent = "Пароль";
    $("[data-pr-pass-note]").textContent = email
      ? "Пароль можно восстановить по этой почте на экране входа."
      : "Для этого аккаунта используется вход через Telegram; пароль не требуется.";
    $("[data-pr-telegram]").textContent = telegram
      ? "Telegram подключён. Через него можно безопасно входить в ByMeVPN."
      : "Для аккаунта не найден привязанный Telegram.";
    $("[data-pr-link]").remove();
    $("[data-pr-linking]").remove();
    $("[data-logout-all]").remove();
  }

  // --- Привязать Telegram: ссылка в бота и номер привязки. Номер только в памяти страницы и в
  // заголовке X-Link. Пока ждём, раз в 2 секунды спрашиваем, нажали ли «Привязать»
  $("[data-pr-link]").addEventListener("click", async (event) => {
    const button = event.currentTarget;
    const error = $("[data-pr-link-error]");
    error.textContent = "";
    busy(button, true);
    try {
      const data = await api("/api/auth/telegram/link", {});
      linking = { token: data.token, until: Date.now() + data.expires_in * 1000 };
      $("[data-pr-link-open]").href = data.url;
      const desktop = matchMedia("(hover: hover) and (pointer: fine)").matches;
      $("[data-pr-link-qr-img]").innerHTML = desktop ? data.qr : "";
      $("[data-pr-link-qr]").hidden = !desktop;
      renderProfile();
    } catch (failure) {
      error.textContent = failure.message;
    } finally {
      busy(button, false);
    }
  });

  $("[data-pr-link-cancel]").addEventListener("click", () => {
    linking = null;
    renderProfile();
  });

  async function checkLink() {
    if (!linking || state.linkBusy || document.visibilityState !== "visible") return;
    if (Date.now() > linking.until) {
      linking = null;
      renderProfile();
      $("[data-pr-link-error]").textContent = "Ссылка устарела. Нажмите «Привязать Telegram» ещё раз.";
      return;
    }
    state.linkBusy = true;
    try {
      const response = await fetch("/api/auth/telegram/link", {
        headers: { Authorization: "Web", "X-Link": linking.token }, cache: "no-store", credentials: "same-origin",
      });
      const { status } = await response.json();
      if (status === "linked") {
        linking = null;
        // Cookie этого браузера уже ведёт в объединённый аккаунт: перечитываем всё
        me.profile = await api("/api/auth/profile");
        await refresh();
        renderProfile();
        await moment({ title: "Telegram привязан", note: "Теперь входите как удобно: по почте или через Telegram." });
      } else if (status === "closed") {
        linking = null;
        renderProfile();
      }
    } catch (_) {
      // Нет связи — спросим в следующий раз
    } finally {
      state.linkBusy = false;
    }
  }
  setInterval(checkLink, 2000);
  document.addEventListener("visibilitychange", checkLink);

  emailForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const error = $("[data-pr-email-error]");
    error.textContent = "";
    const email = emailForm.elements.email.value.trim();
    if (!email) return;
    const button = $(".btn", emailForm);
    busy(button, true);
    try {
      await api("/api/email/code", { email });
      newEmail = email;
      emailCodeForm.hidden = false;
      emailCodeForm.elements.code.focus();
      toast(`Код отправлен на ${email}`);
    } catch (failure) {
      error.textContent = failure.message;
    } finally {
      busy(button, false);
    }
  });

  emailCodeForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const error = $("[data-pr-email-error]");
    error.textContent = "";
    const code = emailCodeForm.elements.code.value.replace(/\D/g, "");
    if (code.length !== 6) return;
    const button = $(".btn", emailCodeForm);
    busy(button, true);
    try {
      let saved = await api("/api/email/confirm", { email: newEmail, code });
      if (saved.merge) {
        // У почты свой аккаунт (регистрировались по ней на сайте): итог и «Объединить»
        const m = saved.merge;
        const parts = [];
        if (m.days) parts.push(`подписка ${m.days} ${plural(m.days, "день", "дня", "дней")} — дни сложатся`);
        if (m.balance_kop) parts.push(`баланс ${rub(m.balance_kop).replace(" ₽", "\u00a0₽")}`);
        if (m.replaced_email) parts.push(`вход по почте ${m.email} вместо ${m.replaced_email}`);
        const text = `У почты ${m.email} уже есть свой аккаунт ByMeVPN. После объединения${parts.length ? ": " + parts.join(", ") : " он станет частью этого"}.`
          + (m.relink ? " Подписка станет одна: устройства, подключённые ко второй, нужно будет подключить заново." : "")
          + " Отменить нельзя.";
        emailCodeForm.hidden = true;
        emailCodeForm.elements.code.value = "";
        if (!(await ask({ title: "Объединить аккаунты?", text, yes: "Объединить" }))) return;
        saved = await api("/api/email/merge", { email: newEmail });
        await refresh();
        toast("Аккаунты объединены");
      }
      me.profile = await api("/api/auth/profile");
      emailForm.elements.email.value = "";
      emailCodeForm.elements.code.value = "";
      emailCodeForm.hidden = true;
      renderMe();
      renderProfile();
      toast("Почта сохранена");
    } catch (failure) {
      error.textContent = failure.message;
    } finally {
      busy(button, false);
    }
  });

  passForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const error = $("[data-pr-pass-error]");
    error.textContent = "";
    const { old, new: fresh } = passForm.elements;
    if (fresh.value.length < 8) {
      error.textContent = "Пароль — не короче 8 знаков.";
      return;
    }
    const button = $(".btn", passForm);
    busy(button, true);
    try {
      await api("/api/auth/password", { old: old.value, new: fresh.value });
      old.value = "";
      fresh.value = "";
      me.profile.password = true;
      renderProfile();
      toast("Пароль сохранён");
    } catch (failure) {
      error.textContent = failure.message;
    } finally {
      busy(button, false);
    }
  });

  $("[data-logout-all]").addEventListener("click", async (event) => {
    const sure = await ask({
      title: "Выйти на всех устройствах?",
      text: "Включая этот браузер. Подписка и VPN на устройствах продолжат работать, войти снова можно по почте или через Telegram.",
      yes: "Выйти везде", danger: true,
    });
    if (!sure) return;
    busy(event.currentTarget, true);
    try {
      await api("/api/auth/logout-all", {});
      signedOut();
    } catch (failure) {
      toast(failure.message);
    } finally {
      busy(event.currentTarget, false);
    }
  });

  // --- Серые плашки на месте данных, пока они едут с сервера

  function skeleton(container, count, tag, cls = "sk") {
    container.replaceChildren(...Array.from({ length: count }, () => el(tag, { class: cls, "aria-hidden": "true" })));
  }

  // --- Большой момент: что изменилось после оплаты, подарка или пробного периода

  const TIER_RANK = { green: 0, silver: 1, gold: 2 };
  const TIER_NAME = { silver: "серебряной", gold: "золотой" };

  function snapshot() {
    const sub = subscription();
    return { days: sub && sub.status === "active" ? sub.days_left : 0, tier: sub ? sub.tier : "green", balance: me.data ? me.data.balance_kop : 0 };
  }

  async function celebrate(kind, before, pending, rubles = 0, title = null) {
    const sub = subscription();
    const after = snapshot();
    if (pending) {
      await moment({ title: title || "Оплата прошла", note: "Зачислим в течение нескольких минут — страница обновится сама." });
      return;
    }
    if (kind === "topup") {
      const added = before ? Math.round((after.balance - before.balance) / 100) : rubles;
      await moment({ title: title || "Баланс пополнен", count: added > 0 ? added : rubles, unit: (n) => `+${n.toLocaleString("ru-RU")} ₽`, note: "Им можно оплатить подписку, место для устройства или подарок." });
      return;
    }
    if (kind === "device") {
      await moment({ title: title || "Место добавлено", big: `${sub ? sub.devices_limit : ""} устройства`, note: "Подключите ещё одно устройство в разделе «Подключение»." });
      return;
    }
    if (kind === "gift") {
      await moment({ title: title || "Карта готова", note: "Отправьте её другу в разделе «Подарки»." });
      return;
    }
    const added = before ? Math.max(after.days - before.days, 0) : 0;
    const upgraded = before && TIER_RANK[after.tier] > TIER_RANK[before.tier];
    await moment({
      title: title || (kind === "gift-redeem" ? "Подарок получен" : "Оплата прошла"),
      count: added || null,
      unit: (n) => `+${n} ${plural(n, "день", "дня", "дней")}`,
      note: upgraded ? `Карта стала ${TIER_NAME[after.tier]}. До ${sub ? dayMonth(sub.expire_at) : ""}.` : sub ? `Подписка до ${dayMonth(sub.expire_at)}.` : "",
    });
  }

  function overlay(box, open) {
    if (open) {
      box.hidden = false;
      requestAnimationFrame(() => requestAnimationFrame(() => box.classList.add("is-open")));
      document.documentElement.classList.add("is-locked");
      return Promise.resolve();
    }
    box.classList.remove("is-open");
    document.documentElement.classList.remove("is-locked");
    return wait(280).then(() => (box.hidden = true));
  }

  const momentBox = $("[data-moment]");
  function moment({ title, big = "", count = null, unit = String, note = "" }) {
    $("[data-moment-title]").textContent = title;
    const bigNode = $("[data-moment-big]");
    bigNode.dataset.value = "0";
    bigNode.textContent = count ? unit(0) : big;
    bigNode.hidden = !big && !count;
    $("[data-moment-note]").textContent = note;
    $("[data-moment-note]").hidden = !note;
    overlay(momentBox, true);
    if (count) setTimeout(() => countUp(bigNode, count, unit), still() ? 0 : 380);
    const close = $("[data-moment-close]");
    setTimeout(() => close.focus({ preventScroll: true }), 50);
    return new Promise((resolve) => {
      const finish = () => {
        close.removeEventListener("click", finish);
        momentBox.removeEventListener("keydown", onKey);
        overlay(momentBox, false).then(resolve);
      };
      const onKey = (event) => (event.key === "Escape" || event.key === "Enter") && finish();
      close.addEventListener("click", finish);
      momentBox.addEventListener("keydown", onKey);
    });
  }

  // Подтверждение: на телефоне шторка снизу, на компьютере окно по центру. Отмена — Esc или мимо окна
  const askBox = $("[data-ask]");
  function ask({ title, text = "", yes = "Да", danger = false }) {
    $("[data-ask-title]").textContent = title;
    $("[data-ask-text]").textContent = text;
    const yesButton = $("[data-ask-yes]");
    const noButton = $("[data-ask-no]");
    yesButton.textContent = yes;
    yesButton.classList.toggle("btn--danger-solid", danger);
    const before = document.activeElement;
    overlay(askBox, true);
    setTimeout(() => noButton.focus({ preventScroll: true }), 50);
    return new Promise((resolve) => {
      const finish = (answer) => {
        yesButton.removeEventListener("click", onYes);
        noButton.removeEventListener("click", onNo);
        askBox.removeEventListener("click", onBackdrop);
        askBox.removeEventListener("keydown", onKey);
        overlay(askBox, false);
        if (before && before.focus) before.focus({ preventScroll: true });
        resolve(answer);
      };
      const onYes = () => finish(true);
      const onNo = () => finish(false);
      const onBackdrop = (event) => event.target === askBox && finish(false);
      const onKey = (event) => event.key === "Escape" && finish(false);
      yesButton.addEventListener("click", onYes);
      noButton.addEventListener("click", onNo);
      askBox.addEventListener("click", onBackdrop);
      askBox.addEventListener("keydown", onKey);
    });
  }

  // --- Живая карта: на компьютере наклоняется за мышью, по металлу бежит блик; на телефоне откликается на нажатие

  const pass = $("[data-pass]");
  function tilt(event) {
    if (still() || !finePointer.matches) return;
    const box = pass.getBoundingClientRect();
    const x = (event.clientX - box.left) / box.width - 0.5;
    const y = (event.clientY - box.top) / box.height - 0.5;
    pass.classList.add("is-tilting");
    pass.style.setProperty("--ry", `${(x * 12).toFixed(2)}deg`);
    pass.style.setProperty("--rx", `${(-y * 10).toFixed(2)}deg`);
    pass.style.setProperty("--gx", `${((x + 0.5) * 100).toFixed(1)}%`);
    pass.style.setProperty("--gy", `${((y + 0.5) * 100).toFixed(1)}%`);
    pass.style.setProperty("--tilt", x.toFixed(3));
  }
  pass.addEventListener("pointermove", tilt);
  pass.addEventListener("pointerleave", () => {
    pass.classList.remove("is-tilting");
    for (const prop of ["--rx", "--ry", "--tilt"]) pass.style.removeProperty(prop);
  });

  // --- Старт: вошёл ли браузер раньше

  (async () => {
    const balanceTile = $('[data-bal]')?.closest(".tile");
    if (balanceTile) balanceTile.remove();
    const balancePill = $("[data-balance]");
    if (balancePill) balancePill.remove();
    const ref = new URLSearchParams(location.search).get("ref");
    if (ref && /^[A-Za-z0-9_-]{1,32}$/.test(ref)) memo(REF_KEY, ref);
    if (normalizePath(location.pathname) === pagePath("gift") && giftCode(location.hash.slice(1))) memo(GIFT_KEY, giftCode(location.hash.slice(1)));
    if (resetToken) return step("reset", { push: false });
    try {
      await enter();
    } catch (failure) {
      step(STEP_OF_PATH[location.pathname] || "login", { push: false });
      // Нет связи или бан администратором (403): показываем причину под формой входа
      if (failure.status === 0 || failure.status === 403) $("[data-error]", account).textContent = failure.message;
    }
  })();
})();
