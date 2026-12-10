/* Приложение в обычном браузере: то, что в Telegram рисует сам. Полоса сверху с «Назад» и
   настройками, большие кнопки снизу и подмена window.Telegram.WebApp, чтобы app.js работал
   как в Telegram.

   Два режима:
   - web: личный кабинет на сайте. Вход через бота, сессия в cookie (miniapp/api.py, /api/web/login),
     app.js ходит в API с заголовком «Authorization: Web»;
   - demo (/?demo): пример данных без сервера, данные подставляет demo.js.

   В Telegram у приложения есть подпись initData, и тогда этот файл ничего не делает. */
(() => {
  "use strict";

  const real = window.Telegram && window.Telegram.WebApp;
  if (real && real.initData) return;

  const params = new URLSearchParams(location.search);
  const mode = params.has("demo") ? "demo" : "web";

  // С 18.11.2026 личный кабинет в браузере — отдельный сайт my.<домен> (web/). Мини-приложение,
  // открытое в обычном браузере на app.<домен>, сразу ведёт туда, сохраняя раздел и подарок
  if (mode === "web" && location.hostname.startsWith("app.")) {
    const cabinet = `${location.protocol}//my.${location.hostname.slice(4)}`;
    const open = params.get("open");
    const giftCode = params.get("gift");
    const path = giftCode ? `/gift#${encodeURIComponent(giftCode)}` : open === "pay" ? "/pay" : open === "connect" ? "/connect" : open === "gift" ? "/gifts" : "/";
    location.replace(cabinet + path);
    return;
  }
  const root = document.documentElement;
  root.classList.add(mode === "demo" ? "is-demo" : "is-web");
  root.style.setProperty("--tg-content-safe-area-inset-top", "52px");
  root.style.setProperty("--tg-content-safe-area-inset-bottom", "72px");

  function element(tag, className, text = "") {
    const el = document.createElement(tag);
    el.className = className;
    el.textContent = text;
    return el;
  }
  const bar = element("div", "demo-bar");
  const backButton = element("button", "demo-bar__back", "‹ Назад");
  backButton.type = "button";
  backButton.hidden = true;
  const label = element("span", "demo-bar__label", mode === "demo" ? "Демо · пример данных" : "LargoVPN");
  const settingsButton = element("button", "demo-bar__more", "⋯");
  settingsButton.type = "button";
  settingsButton.hidden = true;
  settingsButton.setAttribute("aria-label", "Настройки");
  const side = element("div", "demo-bar__side");
  side.append(settingsButton);
  bar.append(backButton, label, side);

  const bottom = element("div", "demo-buttons");
  const note = element("div", "demo-note");
  note.hidden = true;

  const shell = {
    mode,
    bar: side,
    // Короткая подсказка сверху
    tell(text) {
      note.textContent = text;
      note.hidden = false;
      clearTimeout(shell.tell.timer);
      shell.tell.timer = setTimeout(() => (note.hidden = true), 3200);
    },
    // Ссылки наружу. demo.js подменяет их своими.
    // Свои страницы (happ.html) — в этой же вкладке: окно, открытое не сразу по нажатию, а после
    // ответа сервера, Safari блокирует. Чужие — в новой вкладке
    open(url) {
      if (new URL(url, location.href).origin === location.origin) location.assign(url);
      else window.open(url, "_blank", "noopener");
    },
    // «Поделиться» в Telegram (t.me/share/url) — в браузере меню «Поделиться» телефона или
    // компьютера, а где его нет — ссылка в буфер обмена
    openTelegram(url) {
      const share = new URL(url);
      if (share.origin + share.pathname !== "https://t.me/share/url") {
        window.open(url, "_blank", "noopener");
        return;
      }
      shareLink(share.searchParams.get("url") || "", share.searchParams.get("text") || "");
    },
  };

  async function shareLink(link, text) {
    if (navigator.share) {
      try {
        await navigator.share({ text, url: link });
        return;
      } catch (error) {
        if (error && error.name === "AbortError") return; // Передумал — ничего не делаем
      }
    }
    try {
      await navigator.clipboard.writeText(`${text} ${link}`.trim());
      shell.tell("Ссылка скопирована: отправьте её в любом мессенджере.");
    } catch (_) {
      shell.tell(link);
    }
  }
  window.LargoShell = shell;

  function bigButton(secondary) {
    const el = element("button", `demo-button${secondary ? " demo-button--second" : ""}`);
    el.type = "button";
    el.hidden = true;
    let handler = null;
    el.addEventListener("click", () => handler && handler());
    const button = {
      isVisible: false,
      onClick(fn) { handler = fn; return button; },
      offClick() { handler = null; return button; },
      show() { button.isVisible = true; el.hidden = false; return button; },
      hide() { button.isVisible = false; el.hidden = true; return button; },
      setText(text) { el.textContent = text; return button; },
      showProgress() { el.classList.add("is-busy"); return button; },
      hideProgress() { el.classList.remove("is-busy"); return button; },
      enable() { el.disabled = false; return button; },
      disable() { el.disabled = true; return button; },
      setParams(params) {
        if ("text" in params) el.textContent = params.text;
        if (params.color) el.style.background = params.color;
        if (params.text_color) el.style.color = params.text_color;
        if ("is_active" in params) el.disabled = !params.is_active;
        if (params.position) el.style.order = params.position === "left" ? "-1" : "1";
        el.classList.toggle("is-shine", Boolean(params.has_shine_effect));
        if ("is_visible" in params) (params.is_visible ? button.show() : button.hide());
        return button;
      },
    };
    bottom.append(el);
    return button;
  }

  const events = {};
  const ua = navigator.userAgent;
  const platform = /iPhone|iPad|iPod/.test(ua) ? "ios" : /Android/.test(ua) ? "android" : /Mac/.test(ua) ? "macos" : "tdesktop";
  const store = (key) => `largo-${mode}:${key}`;

  const orientation = {
    beta: 0, gamma: 0, alpha: 0,
    // На телефоне блик ходит по настоящему наклону, если браузер его отдаёт без разрешения
    start() {
      window.addEventListener("deviceorientation", orientation.onMove);
    },
    stop() {
      window.removeEventListener("deviceorientation", orientation.onMove);
    },
    onMove(event) {
      if (event.beta === null) return;
      orientation.beta = (event.beta * Math.PI) / 180;
      orientation.gamma = (event.gamma * Math.PI) / 180;
      if (events.deviceOrientationChanged) events.deviceOrientationChanged();
    },
  };

  function storage(action) {
    try {
      return action();
    } catch (_) {
      return ""; // Хранилище браузера недоступно (частный режим) — работаем без него
    }
  }

  window.Telegram = window.Telegram || {};
  window.Telegram.WebApp = {
    // По initData app.js понимает, где он: "web" — кабинет на сайте, "demo" — пример данных
    initData: mode,
    initDataUnsafe: mode === "demo" ? { user: { id: 0, first_name: "Аня" }, start_param: "" } : { start_param: "" },
    platform, version: "9.0", colorScheme: "dark", themeParams: {},
    isVersionAtLeast: () => true,
    ready() {}, expand() {}, close() {},
    setHeaderColor() {}, setBackgroundColor() {}, setBottomBarColor() {},
    disableVerticalSwipes() {}, enableVerticalSwipes() {}, lockOrientation() {}, unlockOrientation() {},
    enableClosingConfirmation() {}, disableClosingConfirmation() {},
    onEvent(name, fn) { events[name] = fn; },
    offEvent(name) { delete events[name]; },
    MainButton: bigButton(false),
    SecondaryButton: bigButton(true),
    BackButton: {
      onClick(fn) { backButton.onclick = fn; },
      offClick() { backButton.onclick = null; },
      show() { backButton.hidden = false; },
      hide() { backButton.hidden = true; },
    },
    SettingsButton: {
      onClick(fn) { settingsButton.onclick = fn; },
      offClick() { settingsButton.onclick = null; },
      show() { settingsButton.hidden = false; },
      hide() { settingsButton.hidden = true; },
    },
    HapticFeedback: { impactOccurred() {}, notificationOccurred() {}, selectionChanged() {} },
    CloudStorage: {
      getItems(keys, done) {
        const values = {};
        for (const key of keys) values[key] = storage(() => localStorage.getItem(store(key))) || "";
        done(null, values);
      },
      setItem(key, value, done) {
        storage(() => localStorage.setItem(store(key), value));
        if (done) done(null, true);
      },
      removeItem(key, done) {
        storage(() => localStorage.removeItem(store(key)));
        if (done) done(null, true);
      },
    },
    DeviceOrientation: orientation,
    checkHomeScreenStatus(done) { done("unsupported"); },
    addToHomeScreen() {},
    openLink(url) { shell.open(url); },
    openTelegramLink(url) { shell.openTelegram(url); },
  };

  document.addEventListener("DOMContentLoaded", () => document.body.append(bar, note, bottom));
})();
