/* ByMeVPN — мини-приложение: главная, подключение, продление, пополнение, устройства, подарки,
   приглашения, уведомления и помощь.
   Данные — с нашего сервера (/api/...) по подписи Telegram, без счётчиков и трекеров. */
(() => {
  "use strict";

  const tg = window.Telegram && window.Telegram.WebApp;
  const $ = (sel, root = document) => root.querySelector(sel);
  const BG = "#07111d";
  const ACCENT = "#27d5e8";
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

  function show(name) {
    for (const view of document.querySelectorAll("[data-view]")) view.hidden = view.dataset.view !== name;
  }

  // Скрипт Telegram и shell.js не загрузились: показываем ссылку на бота
  if (!tg || !tg.initData) {
    show("outside");
    return;
  }
  // Личный кабинет на сайте (shell.js): вход через бота, сессия в cookie
  const web = tg.initData === "web";
  // Кабинет на сайте: my. рядом с адресом приложения (app.), на стенде — боевой адрес
  const SITE_HOST = location.hostname.startsWith("app.") ? `my.${location.hostname.slice(4)}` : location.hostname;

  // Шапка, фон и нижняя полоса Telegram — в цвет приложения
  tg.ready();
  tg.expand();
  for (const method of ["setHeaderColor", "setBackgroundColor", "setBottomBarColor"]) {
    try {
      if (typeof tg[method] === "function") tg[method](BG);
    } catch (_) {
      // Старая версия Telegram этого не умеет — не страшно
    }
  }

  // Телефон на боку: экран остаётся вертикальным, карты и плитки рассчитаны на него
  try {
    if (tg.isVersionAtLeast("8.0") && /ios|android/.test(tg.platform)) tg.lockOrientation();
  } catch (_) {
    // Этот Telegram так не умеет
  }

  // На слабых Android размытие заметно тормозит: там вместо стекла обычный фон
  if (/Android/.test(navigator.userAgent) && ((navigator.deviceMemory || 8) < 4 || (navigator.hardwareConcurrency || 8) < 6)) {
    document.documentElement.classList.add("no-glass");
  }

  // Приложение не сворачивается, если потянуть его вниз при прокрутке. Закрывается крестиком Telegram
  try {
    tg.disableVerticalSwipes();
  } catch (_) {
    // Старая версия Telegram этого не умеет
  }
  // Без этого iPhone не показывает нажатое состояние кнопок
  document.addEventListener("touchstart", () => {}, { passive: true });
  // Долгое нажатие на картинку не открывает системное меню
  document.addEventListener("contextmenu", (event) => {
    if (event.target.tagName === "IMG") event.preventDefault();
  });

  // --- Мелочи

  const plural = (n, one, few, many) => {
    const m10 = n % 10;
    const m100 = n % 100;
    if (m10 === 1 && m100 !== 11) return one;
    if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
    return many;
  };
  const rub = (kop) => `${(kop / 100).toLocaleString("ru-RU", { maximumFractionDigits: 2 })} ₽`;
  const money = (value) => `${value.toLocaleString("ru-RU")} ₽`;
  // Даты — по часам телефона
  const dateTime = (iso) =>
    new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
  const date = (iso) => new Intl.DateTimeFormat("ru-RU").format(new Date(iso));
  const MONTHS = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
  const dateLong = (value) => new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", year: "numeric" }).format(value).replace(" г.", "");
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  // Запоминает мелочи на этом телефоне. Если хранилище недоступно, приложение работает и без него
  const memo = {
    get(key) {
      try {
        return localStorage.getItem(`bymevpn:${key}`);
      } catch (_) {
        return null;
      }
    },
    set(key, value) {
      try {
        localStorage.setItem(`bymevpn:${key}`, value);
      } catch (_) {
        // Не запомнили — не страшно
      }
    },
  };

  // Прошлый ответ сервера: главная открывается сразу, а свежие данные приходят следом. Ключ с id человека:
  // в одном Telegram бывает несколько аккаунтов. Ссылка подписки — по сути пароль, на телефоне её не держим
  const meKey = `me:${tg.initDataUnsafe.user ? tg.initDataUnsafe.user.id : 0}`;

  function keepable(me) {
    const sub = me.subscription;
    return JSON.stringify(sub ? { ...me, subscription: { ...sub, url: null } } : me);
  }

  function savedMe() {
    try {
      const me = JSON.parse(memo.get(meKey));
      const sub = me && me.subscription;
      if (sub) {
        const left = new Date(sub.expire_at) - Date.now();
        sub.days_left = Math.max(Math.floor(left / 86400000), 0);
        if (left <= 0 && sub.status === "active") sub.status = "expired";
      }
      return me;
    } catch (_) {
      return null;
    }
  }

  // Отклик выключается в настройках. Выбор хранится на этом телефоне
  let hapticsOn = memo.get("haptics") !== "off";
  // Вибрация. У каждого действия своё ощущение: select — щелчок при выборе, soft/light/medium/heavy —
  // толчок нужной силы, success/warning/error — уведомление
  function haptic(kind = "light") {
    if (!hapticsOn) return;
    try {
      if (kind === "select") tg.HapticFeedback.selectionChanged();
      else if (["success", "warning", "error"].includes(kind)) tg.HapticFeedback.notificationOccurred(kind);
      else tg.HapticFeedback.impactOccurred(kind);
    } catch (_) {
      // Вибрации нет — ничего страшного
    }
  }
  const hapticLater = (kind, ms) => setTimeout(() => haptic(kind), ms);
  // Главные моменты: покупка и активация подарка
  function hapticBig() {
    haptic("heavy");
    hapticLater("success", 140);
  }

  // Индикатор на кнопке, пока идёт запрос
  function busy(button, on) {
    button.disabled = on;
    button.classList.toggle("is-busy", on);
  }

  // Серые плашки на месте данных, пока они загружаются
  function skeletons(kind, count, tag = "span") {
    return Array.from({ length: count }, () => {
      const item = document.createElement(tag);
      item.className = `sk sk--${kind}`;
      return item;
    });
  }

  // Капсула сверху: раскрывается, держится и сжимается обратно. action — что сделать по нажатию,
  // sticky — не прятать, пока причина не исчезнет, live — идёт ожидание: вместо точки индикатор
  function toast(text, { action = null, sticky = false, live = false } = {}) {
    const box = $("[data-toast]");
    if (!box.hidden && box.textContent !== text) {
      // Новый текст: капсула раскрывается заново
      box.style.animation = "none";
      void box.offsetWidth;
      box.style.animation = "";
    }
    box.textContent = text;
    box.classList.remove("is-leaving");
    box.classList.toggle("is-action", Boolean(action));
    box.classList.toggle("is-warn", sticky && !live);
    box.classList.toggle("is-live", live);
    box.onclick = action;
    box.hidden = false;
    clearTimeout(toast.timer);
    if (!sticky) toast.timer = setTimeout(hideToast, 2600);
  }

  function hideToast() {
    const box = $("[data-toast]");
    clearTimeout(toast.timer);
    box.classList.add("is-leaving");
    toast.timer = setTimeout(() => (box.hidden = true), 260);
  }

  // Подтверждения и сообщения — стеклянный лист снизу, как в iOS, а не серые окна системы.
  // Большие кнопки Telegram на это время прячутся, иначе они закрыли бы лист
  const askSheet = $("[data-ask]");
  let askDone = null;
  function glassSheet(message, { yes, danger = false, cancel = true }) {
    if (askDone) askDone(false);
    return new Promise((resolve) => {
      $("[data-ask-text]").textContent = message;
      const action = $("[data-ask-yes]");
      action.textContent = yes;
      action.classList.toggle("is-danger", danger);
      askSheet.querySelector(".ask__cancel").hidden = !cancel;
      const main = Boolean(tg.MainButton.isVisible);
      const second = Boolean(tg.SecondaryButton && tg.SecondaryButton.isVisible);
      tg.MainButton.hide();
      if (second) tg.SecondaryButton.hide();
      askSheet.hidden = false;
      void askSheet.offsetWidth;
      askSheet.classList.add("is-open");
      haptic(danger ? "warning" : "soft");
      action.focus({ preventScroll: true });
      // restore — вернуть большие кнопки Telegram. Не нужно, если лист закрылся из-за перехода
      // на другой экран: у того свои кнопки
      askDone = (answer, restore = true) => {
        askDone = null;
        askSheet.classList.remove("is-open");
        setTimeout(() => {
          if (!askDone) askSheet.hidden = true;
        }, 320);
        if (restore && main) tg.MainButton.show();
        if (restore && second) tg.SecondaryButton.show();
        resolve(answer);
      };
    });
  }
  $("[data-ask-yes]").addEventListener("click", () => askDone && askDone(true));
  for (const el of document.querySelectorAll("[data-ask-cancel]")) el.addEventListener("click", () => askDone && askDone(false));
  const popup = (message) => glassSheet(message, { yes: "Понятно", cancel: false });
  // yes — что случится, если согласиться: «Отвязать», «Отправить». danger — действие нельзя отменить
  const ask = (message, yes = "Да", danger = false) => glassSheet(message, { yes, danger });

  // Кнопка на мгновение становится галочкой
  function tick(button) {
    const label = button.dataset.label || button.textContent;
    button.dataset.label = label;
    button.textContent = "✓ Скопировано";
    button.classList.add("is-done");
    clearTimeout(button.tickTimer);
    button.tickTimer = setTimeout(() => {
      button.textContent = label;
      button.classList.remove("is-done");
    }, 1600);
  }

  async function copyQuiet(text) {
    try {
      await navigator.clipboard.writeText(text);
    } catch (_) {
      const field = document.createElement("textarea");
      field.value = text;
      document.body.append(field);
      field.select();
      document.execCommand("copy");
      field.remove();
    }
    haptic("success");
  }

  async function copyText(text, button) {
    await copyQuiet(text);
    tick(button);
  }

  function openOutside(url) {
    try {
      tg.openLink(url);
    } catch (_) {
      window.open(url, "_blank", "noopener");
    }
  }

  async function api(path, options = {}) {
    let response;
    try {
      response = await fetch(path, {
        method: options.method || "GET",
        headers: {
          Authorization: web ? "Web" : `tma ${tg.initData}`,
          ...(options.body ? { "Content-Type": "application/json" } : {}),
        },
        body: options.body ? JSON.stringify(options.body) : undefined,
        cache: "no-store",
      });
    } catch (_) {
      throw new Error("Нет связи. Проверьте интернет и попробуйте ещё раз.");
    }
    if (options.raw && response.ok) return response;
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      // Человеку — только понятный русский текст. Служебное («panel», «Not Found») заменяем общим
      const said = data.error || data.detail;
      const human = typeof said === "string" && /[а-яё]/i.test(said);
      const error = new Error(human ? said : response.status === 503
        ? "Сервис временно недоступен. Попробуйте через минуту."
        : "Что-то пошло не так. Попробуйте ещё раз.");
      error.status = response.status;
      throw error;
    }
    return data;
  }

  // --- Состояние и переходы между экранами

  const giftParam = (tg.initDataUnsafe.start_param || "").match(/^gift_(.+)$/);
  const params = new URLSearchParams(location.search);
  // Экраны, которые может открыть кнопка бота или ссылка на приложение
  const START_VIEWS = ["connect", "pay", "gift", "notices", "how", "invite"];
  const startView = params.get("open") || tg.initDataUnsafe.start_param;
  const state = {
    me: null, tariffs: null, tariffsLoad: null, checkout: null, qr: null, payUntil: 0,
    gifts: 0, giftDesign: window.bymeHoliday ? "newyear" : "largo", giftTerm: "m3", opening: null, sharing: null, scrollGifts: false,
    moment: false, momentThen: null, watchUntil: 0, canAddHome: false,
    shownBalance: 0, shownGift: 0, lastNotice: 0, live: null, receipt: false, stale: false, inviteQr: null,
    // Кнопка «Попробовать бесплатно» в боте: включить пробный период сразу
    wantsTrial: params.get("trial") === "1",
    // Код подарка: из ссылки на главное мини-приложение или из кнопки бота
    giftCode: params.get("gift") || (giftParam && giftParam[1]),
    startView: START_VIEWS.includes(startView) ? startView : null,
  };
  const stack = ["home"];
  const positions = new Map(); // Где человек остановился на каждом экране: «Назад» возвращает туда же
  // Свежие данные пришли: ссылка подписки есть только в них
  let markLoaded = null;
  const loaded = new Promise((resolve) => (markLoaded = resolve));

  // Пока идёт переход между экранами, большие кнопки Telegram не трогаем. От их появления и скрытия
  // меняется высота окна приложения, браузер из-за этого отменяет переход, и экран подменяется без
  // анимации (в демо кнопки нарисованы на странице, поэтому там этого не было). Изменения копятся
  // и применяются, когда переход закончился
  let heldButtons = null;
  const buttons = (change) => (heldButtons ? heldButtons.push(change) : change());

  // Человек всё ещё на этом экране? Ответ сервера мог прийти, когда он уже ушёл: тогда его
  // большие кнопки и ошибки к текущему экрану не относятся
  const onScreen = (view) => document.documentElement.dataset.screen === view;
  const COPY_LINK = "Скопировать ссылку подписки";

  let navigations = 0; // сколько раз открывали экран: ответ, пришедший позже, видит, что человек ушёл
  function open(view, top = 0) {
    navigations += 1;
    // Главная без данных (они так и не загрузились) — пустой экран без кнопок. Пробуем загрузить снова
    if (view === "home" && !state.me) {
      loadHome();
      return;
    }
    // Лист вопроса и меню плитки принадлежат прошлому экрану
    if (askDone) askDone(false, false);
    closePeek();
    show(view);
    if (view === "home") fitTiles();
    document.documentElement.dataset.screen = view;
    window.scrollTo(0, top);
    if (stack.length > 1) tg.BackButton.show();
    else tg.BackButton.hide();
    secondButton(null);
    if (view === "home" || view === "how") homeButton();
    else if (view === "connect" && subscription()) mainButton(COPY_LINK, copyLinkFromBottom, false);
    else buttons(() => tg.MainButton.hide());
    tiltCards(view);
    watchTitle(view);
    const load = LOADERS[view];
    if (load) {
      load()
        .then(() => top && window.scrollTo(0, top))
        .catch(async (error) => {
          if (!onScreen(view)) return;
          await popup(error.message);
          if (onScreen(view)) back();
        });
    }
  }

  // Большой заголовок при прокрутке уезжает в узкую стеклянную полоску сверху, как в приложениях Apple
  const navbar = $("[data-navbar]");
  let watchedTitle = null;
  const titleWatch = new IntersectionObserver(([entry]) => {
    navbar.classList.remove("is-capsule");
    navbar.textContent = entry.target.textContent;
    navbar.classList.toggle("is-on", !entry.isIntersecting && entry.boundingClientRect.top < 0);
  }, { rootMargin: "-44px 0px 0px 0px" });

  function watchTitle(view) {
    if (watchedTitle) titleWatch.unobserve(watchedTitle);
    passWatch.disconnect();
    navbar.classList.remove("is-on", "is-capsule");
    watchedTitle = $(`[data-view="${view}"] .title`);
    if (watchedTitle) titleWatch.observe(watchedTitle);
    else if (view === "home") passWatch.observe($("[data-pass]"));
  }

  // Главная: карта при прокрутке уходит в капсулу сверху — сколько осталось, как мини-плеер.
  // Нажатие на капсулу возвращает наверх
  // Капсула появляется, когда карта ушла наверх больше чем наполовину: число дней уже не видно
  const passWatch = new IntersectionObserver(([entry]) => {
    const gone = entry.intersectionRatio < 0.45 && entry.boundingClientRect.top < 0 && Boolean(state.me);
    if (gone) fillCapsule();
    navbar.classList.toggle("is-capsule", gone || navbar.classList.contains("is-on"));
    navbar.classList.toggle("is-on", gone);
  }, { rootMargin: "-56px 0px 0px 0px", threshold: [0, 0.2, 0.45, 0.7, 1] });

  function fillCapsule() {
    const sub = subscription();
    const active = sub && sub.status === "active";
    const card = document.createElement("i");
    card.className = `navbar__card${active ? sub.tier && sub.tier !== "green" ? ` is-${sub.tier}` : "" : " is-off"}`;
    const text = document.createElement("b");
    text.textContent = active ? leftParts(sub).join(" ") : (CHIPS[sub ? sub.status : "none"] || CHIPS.disabled)[0];
    navbar.replaceChildren(card, text);
  }
  navbar.addEventListener("click", () => {
    if (!navbar.classList.contains("is-capsule")) return;
    haptic("soft");
    window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
  });

  // Поза лягушки по адресу картинки: frog-pipe-s.webp на плитке и frog-pipe.webp в заголовке — одна лягушка
  const poseOf = (img) => ((img && img.getAttribute("src")) || "").replace(/^.*\/frog-|(-s)?\.webp$/g, "");

  // Какая лягушка куда летит: с плитки в заголовок открывшегося экрана, а «Назад» — обратно в плитку
  function frogFlight(view, origin, from) {
    const target = $(`[data-view="${view}"]`);
    const pair = origin
      ? [origin.querySelector(".tile__frog"), target.querySelector(".title-frog")]
      : from && view === "home"
        ? [$(`[data-view="${from}"] .title-frog`), $(`.tile[data-go="${from}"] .tile__frog`)]
        : [];
    const [start, end] = pair;
    return start && end && poseOf(start) && poseOf(start) === poseOf(end) ? { start, end } : null;
  }

  // Плавный переход: нажатая плитка разворачивается в экран. Где браузер этого не умеет,
  // экран просто открывается
  function openSmooth(view, origin, top = 0, direction = "forward", from = null) {
    // Как в iOS: вперёд экран приезжает справа, назад уезжает вправо. Плитка разворачивается в экран
    document.documentElement.dataset.nav = origin ? "grow" : direction;
    if (!document.startViewTransition || reduceMotion) {
      open(view, top);
      return;
    }
    if (origin) origin.style.viewTransitionName = "grow";
    const screen = $(`[data-view="${view}"]`);
    const frog = frogFlight(view, origin, from);
    if (frog) frog.start.style.viewTransitionName = "frog";
    let opened = false;
    const apply = () => {
      if (opened) return;
      opened = true;
      if (origin) origin.style.viewTransitionName = "";
      if (origin) screen.style.viewTransitionName = "grow";
      if (frog) {
        frog.start.style.viewTransitionName = "";
        frog.end.style.viewTransitionName = "frog";
      }
      open(view, top);
    };
    // Снимок страницы для перехода Safari рисует без 3D: на это время отвёрнутые стороны карт прячутся
    document.documentElement.classList.add("is-navigating");
    const held = [];
    heldButtons = held;
    const transition = document.startViewTransition(apply);
    // Переход сорвался (вкладка в фоне, окно поменяло размер): экран всё равно откроется и въедет сам
    transition.ready.catch(() => enterAnyway(screen, origin, direction));
    transition.updateCallbackDone.catch(() => {});
    transition.finished.catch(() => {}).finally(() => {
      screen.style.viewTransitionName = "";
      if (frog) frog.end.style.viewTransitionName = "";
      document.documentElement.classList.remove("is-navigating");
      if (heldButtons === held) heldButtons = null;
      for (const change of held) change();
    });
    // Переход начинается со следующего кадра. Если кадра нет, экран всё равно должен открыться
    setTimeout(apply, 250);
  }
  if (document.startViewTransition && !reduceMotion) document.documentElement.classList.add("has-vt");

  // Запасной въезд экрана, если плавный переход не состоялся: как в iOS, вперёд справа, назад слева
  function enterAnyway(screen, origin, direction) {
    if (!screen.animate || document.visibilityState !== "visible") return;
    const from = origin
      ? { opacity: 0, transform: "scale(.96)" }
      : { opacity: 0, transform: `translateX(${direction === "back" ? -24 : 24}px)` };
    screen.animate([from, { opacity: 1, transform: "none" }], { duration: 380, easing: "cubic-bezier(.2, .8, .2, 1)" });
  }

  function go(view, quiet = false, origin = null) {
    if (!quiet) haptic();
    positions.set(stack[stack.length - 1], window.scrollY);
    stack.push(view);
    // На сайте у каждого экрана своя запись в истории: «Назад» браузера и жест назад в Safari
    // работают как «Назад» приложения
    if (web) history.pushState({ largo: stack.length }, "");
    openSmooth(view, origin);
  }
  function back() {
    // Сначала закрывается то, что лежит поверх экрана. Большой момент «Оплата прошла» закрывается
    // своей кнопкой: «Назад» под ним менял бы экран, которого не видно
    if (state.moment) {
      $("[data-moment-close]").click();
      return;
    }
    if (askDone) {
      askDone(false);
      return;
    }
    if (state.receipt) {
      closeReceipt();
      return;
    }
    if (state.checkout) {
      closeSheet();
      return;
    }
    const from = stack.length > 1 ? stack.pop() : null;
    const view = stack[stack.length - 1];
    openSmooth(view, null, positions.get(view) || 0, "back", from);
  }
  function home() {
    stack.length = 1;
    positions.clear();
    open("home");
  }
  // На сайте «Назад» в полосе сверху идёт через историю браузера, иначе она разойдётся с экранами
  tg.BackButton.onClick(web ? () => history.back() : back);
  if (web) {
    window.addEventListener("popstate", () => {
      const depth = stack.length;
      back();
      // Закрылся лист оплаты или вопрос, а экран остался тот же: запись истории возвращаем
      if (stack.length === depth && depth > 1) history.pushState({ largo: depth }, "");
    });
  }
  for (const tile of document.querySelectorAll("[data-go]")) {
    tile.addEventListener("click", () => go(tile.dataset.go, false, tile.matches(".tile") ? tile : null));
  }

  // --- Главная

  let mainAction = null;
  tg.MainButton.onClick(() => {
    haptic();
    if (mainAction) mainAction();
  });
  function mainButton(text, action, shine = true) {
    mainAction = action;
    buttons(() => tg.MainButton.setParams({ text, color: ACCENT, text_color: BG, has_shine_effect: shine, is_active: true, is_visible: true }));
  }
  // Вторая большая кнопка Telegram рядом с главной: там, где действий два
  const canPair = Boolean(tg.SecondaryButton) && Boolean(tg.isVersionAtLeast) && tg.isVersionAtLeast("7.10");
  let secondAction = null;
  if (canPair) {
    tg.SecondaryButton.onClick(() => {
      haptic();
      if (secondAction) secondAction();
    });
  }
  function secondButton(text, action = null) {
    secondAction = action;
    if (!canPair) return;
    if (text) buttons(() => tg.SecondaryButton.setParams({ text, color: "#142638", text_color: "#f3f7fb", position: "left", is_active: true, is_visible: true }));
    else buttons(() => tg.SecondaryButton.hide());
  }
  // Пора продлевать: подписка закончилась или вот-вот закончится
  const needsRenewal = (sub) => sub.status !== "active" || sub.renew_soon;

  function homeButton() {
    const sub = state.me && state.me.subscription;
    if (!state.me) return;
    if (state.moment) {
      tg.MainButton.hide();
      return;
    }
    if (!sub) {
      if (state.me.trial_available) mainButton("Попробовать бесплатно", startTrial);
      else mainButton("Купить подписку", () => go("pay"));
    } else if (sub.status !== "active") {
      mainButton(`Вернуть доступ от ${money(state.me.month_rub)}`, () => go("pay"));
    } else if (sub.renew_soon) {
      mainButton("Продлить подписку", () => go("pay"));
    } else if (sub.devices_limit && sub.devices >= sub.devices_limit) {
      // Все места заняты: подключать новое некуда, кнопка ведёт к устройствам
      mainButton(`Устройства ${sub.devices} из ${sub.devices_limit}`, () => go("devices"), false);
    } else {
      // Блестит, пока устройство не подключено: дальше это обычная кнопка, а не призыв
      mainButton(connectLabel(sub), () => go("connect"), !sub.devices);
    }
  }

  // Кнопка называет устройство, с которого открыто приложение: «Подключить iPhone», «Подключить этот Mac».
  // Если такое устройство уже подключено, скорее всего, это оно и есть — тогда «Подключить ещё устройство»
  function thisDevice() {
    const ua = navigator.userAgent;
    if (/iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return ["ios", "iPad"];
    if (/iPhone|iPod/.test(ua) || tg.platform === "ios") return ["ios", "iPhone"];
    if (/Android/.test(ua)) return ["android", /Mobile/.test(ua) ? "этот телефон" : "этот планшет"];
    if (tg.platform === "macos" || /Mac/.test(ua)) return ["mac", "этот Mac"];
    if (/Windows/.test(ua)) return ["windows", "этот компьютер"];
    if (/Linux|CrOS/.test(ua)) return ["linux", "этот компьютер"];
    return ["", ""];
  }

  const familyOf = (name) => {
    const value = (name || "").toLowerCase();
    if (/ios|ipad|iphone/.test(value)) return "ios";
    if (/mac|darwin/.test(value)) return "mac";
    return ["android", "windows", "linux"].find((family) => value.includes(family)) || "";
  };

  function connectLabel(sub) {
    const [family, name] = thisDevice();
    if (!sub.devices) return name ? `Подключить ${name}` : "Подключить устройство";
    const connected = (sub.platforms || []).some((platform) => familyOf(platform) === family);
    return name && !connected ? `Подключить ${name}` : "Подключить ещё устройство";
  }

  // Название на плитке — в одну строку. На узком экране и с крупным шрифтом в системе оно чуть уменьшается
  // Пока главная скрыта, размеров у плиток нет — подгоняем, когда она откроется (open)
  function fitTiles() {
    for (const title of document.querySelectorAll(".tile b")) {
      if (!title.clientWidth) continue;
      title.style.fontSize = "";
      let size = parseFloat(getComputedStyle(title).fontSize);
      while (title.scrollWidth > title.clientWidth + 1 && size > 11) {
        size -= 1;
        title.style.fontSize = `${size}px`;
      }
    }
  }
  addEventListener("resize", fitTiles);
  // Фирменный шрифт грузится, только когда текст им впервые нарисован: до этого ширина
  // меряется по запасному, более узкому. Подгоняем ещё раз, когда шрифт пришёл
  if (document.fonts) {
    document.fonts.ready.then(fitTiles);
    const sample = document.querySelector(".tile b");
    if (sample) document.fonts.load(getComputedStyle(sample).font, sample.textContent || "Как").then(fitTiles, () => {});
  }

  function setTile(tile, [view, title, hint, frog]) {
    tile.dataset.go = view;
    tile.querySelector("b").textContent = title;
    tile.querySelector("span").textContent = hint;
    tile.querySelector("img").src = `/img/frog-${frog}-s.webp`;
  }

  // Первые две плитки зависят от подписки. Первая не повторяет большую кнопку внизу и не ведёт
  // в никуда: пока подписка не действует, подключать нечего
  function renderTiles(sub, trialAvailable) {
    const active = sub && sub.status === "active";
    let first = ["help", "Помощь", "Вопросы и поддержка", "shrug"];
    if (active && sub.renew_soon) first = ["connect", "Подключить", "Приложение за минуту", "play-still"];
    else if (active) first = ["pay", "Продлить", sub.last_plan ? `${sub.last_plan.title.replace(/месяц\S*/, "мес")}\n${money(sub.last_plan.rub)}` : "Сроки и цены", "pipe"];
    else if (!sub && trialAvailable) first = ["pay", "Купить", "Сроки и цены", "pipe"];
    const devices = sub ? (sub.devices_limit ? `${sub.devices} из ${sub.devices_limit}` : String(sub.devices)) : "";
    setTile($("[data-tile-first]"), first);
    setTile($("[data-tile-second]"), sub ? ["devices", "Устройства", devices, "cable"] : ["how", "Как это работает", "Три шага", "play-still"]);
    if (sub && sub.devices_limit) deviceDots($("[data-tile-second] span"), sub);
    $("[data-help-row]").hidden = first[0] === "help";
    const { invited, earned_kop: earned } = state.me.friends;
    $("[data-tile-invite] span").textContent = state.me.giveaway ? `Розыгрыш ${state.me.giveaway.stars.toLocaleString("ru-RU")} ⭐` : invited ? `${invited} ${plural(invited, "друг", "друга", "друзей")}\n${rub(earned)}` : "Бонус с оплат друзей";
    fitTiles();
  }

  // Плитка устройств как виджет: занятые места видно сразу
  function deviceDots(hint, sub) {
    const dots = document.createElement("i");
    dots.className = "tile__dots";
    for (let place = 0; place < Math.min(sub.devices_limit, 6); place += 1) {
      const dot = document.createElement("u");
      dot.classList.toggle("is-on", place < sub.devices);
      dots.append(dot);
    }
    hint.prepend(dots);
  }

  // Готовые карты: цифра на плитке и карта, выглядывающая из-за карты подписки
  // Даритель смотрит глазами друга: тот же экран, что у получателя, но без активации
  function previewGift(gift) {
    state.opening = { ...gift, status: "active", mine: false, preview: true };
    go("giftopen");
  }

  function renderGiftPeek(gifts) {
    state.giftList = gifts; // Для меню плитки на главной
    const count = gifts.length;
    $("[data-tile-gift] span").textContent = count
      ? `${count} ${plural(count, "карта готова", "карты готовы", "карт готово")}`
      : "Подарочная карта";
    const peek = $("[data-gift-peek]");
    peek.hidden = !count;
    if (!count) return;
    const design = ALL_DESIGNS[gifts[0].design] ? gifts[0].design : "largo";
    peek.className = `gift-peek gcard--${design === "largo" ? "byme" : design}`;
    peek.firstElementChild.textContent = count > 1 ? `${count} ${plural(count, "карта ждёт", "карты ждут", "карт ждут")}` : `Карта на ${gifts[0].title}`;
  }
  $("[data-gift-peek]").addEventListener("click", (event) => {
    state.scrollGifts = true;
    go("gift", false, event.currentTarget);
  });

  // Число меняется как в iOS: каждая изменившаяся цифра уезжает, новая приходит из лёгкой дымки.
  // Телефон отщёлкивает их, как кольца на Apple Watch
  function countUp(el, from, to, format = String, ticks = true) {
    clearTimeout(el.rollTimer);
    const next = format(to);
    if (reduceMotion || from === to) {
      el.textContent = next;
      return;
    }
    const before = [...format(from)];
    const chars = [...next];
    const shift = before.length - chars.length; // Числа сравниваются с правого края
    let changed = 0;
    el.replaceChildren(
      ...chars.map((char, index) => {
        const was = before[index + shift];
        if (was === char) return document.createTextNode(char);
        const digit = document.createElement("span");
        digit.className = "roll";
        digit.style.setProperty("--turn", String(chars.length - 1 - index));
        digit.innerHTML = "<i class=\"roll__new\"></i>";
        digit.firstChild.textContent = char;
        if (was) {
          const gone = document.createElement("i");
          gone.className = "roll__old";
          gone.textContent = was;
          digit.prepend(gone);
        }
        changed += 1;
        return digit;
      }),
    );
    el.rollTimer = setTimeout(() => (el.textContent = next), 1000);
    const screen = el.closest("[data-view]");
    if (!ticks || (screen && screen.hidden)) return;
    for (let turn = 0; turn < changed; turn += 1) hapticLater("select", turn * 60);
  }

  const CHIPS = {
    active: ["Активна", ""],
    expired: ["Закончилась", "chip--warn"],
    limited: ["Приостановлена", "chip--warn"],
    disabled: ["Отключена", "chip--off"],
    none: ["Нет подписки", "chip--off"],
  };

  // Какая доля кольца заполнена: полное — месяц и больше (на пробном периоде — весь пробный)
  function ringShare(sub) {
    if (!sub || sub.status !== "active") return 0;
    const left = new Date(sub.expire_at) - Date.now();
    return Math.min(Math.max(left, 0) / (sub.period_days * 86400000), 1);
  }

  // Кольцо вокруг числа дней. Начинает убывать за месяц до конца, когда пора продлевать — жёлтое
  function renderRing(sub, active) {
    const ring = $("[data-ring]");
    const share = ringShare(sub);
    ring.classList.toggle("is-soon", active && sub.renew_soon);
    ring.classList.toggle("is-empty", share === 0);
    // Значение ставим после отрисовки, чтобы кольцо заполнялось плавно. Не requestAnimationFrame:
    // в фоновой вкладке он не срабатывает
    setTimeout(() => (ring.style.strokeDashoffset = String(100 - share * 100)), 60);
  }

  function setFrog(name) {
    const frog = $("[data-frog]");
    if (frog.dataset.name === name) return;
    frog.dataset.name = name;
    // Новый год (holiday.js): у обычной лягушки праздничная поза недели. Грустная и спящая остаются
    const holiday = name === "play" && window.bymeHoliday;
    if (holiday) {
      frog.src = holiday.frog;
      return;
    }
    frog.src = `/img/frog-${name === "play" ? "play-still" : name}.webp`;
    const connection = navigator.connection;
    const thrifty = connection && (connection.saveData || /2g|3g/.test(connection.effectiveType || ""));
    if (name !== "play" || reduceMotion || thrifty) return;
    // Анимация весит около 680 КБ: подставляем её, когда она загрузилась. В режиме экономии
    // трафика и на медленной сети остаётся картинка
    const animated = new Image();
    animated.onload = () => {
      if (frog.dataset.name === "play") frog.src = animated.src;
    };
    animated.src = "/img/frog-play.webp";
  }

  // Цвет карты по купленному сроку: 6 месяцев — серебряная, 12 — золотая
  const TIERS = { silver: "Серебряная", gold: "Золотая" };

  function renderPass(sub, active) {
    const pass = $("[data-pass]");
    const tier = active ? sub.tier : "";
    document.documentElement.dataset.ambient = active ? tier : "off"; // Цвет карты растекается по фону
    pass.classList.toggle("is-off", !active);
    pass.classList.toggle("is-silver", tier === "silver");
    pass.classList.toggle("is-gold", tier === "gold");
    $("[data-tier]").hidden = !TIERS[tier];
    $("[data-tier]").textContent = TIERS[tier] || "";
    $("[data-pass-hint]").hidden = !active;
    if (!active) pass.classList.remove("is-flipped");
    // Мелкая строка, как на банковской карте: имя и с каких пор человек с нами
    const name = ownerName();
    const joined = sub && sub.since ? new Date(sub.since) : null;
    const since = joined && !Number.isNaN(joined.getTime()) ? `с нами с ${MONTHS[joined.getMonth()]} ${joined.getFullYear()}` : "";
    const owner = $("[data-owner]");
    // Имя выдавлено в карте и ловит блик при наклоне телефона, как на Apple Card
    owner.innerHTML = "<b class=\"pass__name\"></b><span></span>";
    owner.firstChild.textContent = name;
    owner.lastChild.textContent = name && since ? ` · ${since}` : since;
    owner.hidden = !name && !since;
  }

  // Имя из Telegram: только для показа, никуда не отправляется
  function ownerName() {
    const user = tg.initDataUnsafe && tg.initDataUnsafe.user;
    return user && user.first_name ? user.first_name.toLocaleUpperCase("ru-RU") : "";
  }

  // QR-код — рисунок SVG с нашего сервера. Вставляется прямо в страницу: картинки blob: запрещены
  async function qrMarkup() {
    if (!state.qr) state.qr = await (await api("/api/qr", { raw: true })).text();
    return state.qr;
  }

  async function fillPassQr() {
    $("[data-pass-qr]").innerHTML = await qrMarkup();
  }

  // Карту можно крутить пальцем: она поворачивается вслед за ним и докручивается с инерцией.
  // Долгое нажатие вызывает onHold. dataset.spun говорит обработчику нажатия, что это был жест
  function makeSpinnable(card, { ready = () => true, prepare = () => {}, onHold = null } = {}) {
    const inner = card.firstElementChild;
    let drag = null;
    let hold = null;
    let holdFrom = null;
    const quietClick = () => {
      card.dataset.spun = "1";
      setTimeout(() => delete card.dataset.spun, 80);
    };
    card.addEventListener("pointerdown", (event) => {
      if (onHold) {
        holdFrom = { x: event.clientX, y: event.clientY };
        hold = setTimeout(() => {
          hold = "fired";
          drag = null;
          onHold();
        }, 430);
      }
      if (!ready()) return;
      drag = {
        id: event.pointerId, x: event.clientX, y: event.clientY, base: card.classList.contains("is-flipped") ? 180 : 0,
        angle: 0, moved: false, lastX: event.clientX, lastTime: event.timeStamp, speed: 0, side: 0,
      };
    });
    card.addEventListener("pointermove", (event) => {
      if (hold && hold !== "fired" && Math.hypot(event.clientX - holdFrom.x, event.clientY - holdFrom.y) > 8) {
        clearTimeout(hold);
        hold = null;
      }
      if (!drag || event.pointerId !== drag.id) return;
      const dx = event.clientX - drag.x;
      if (!drag.moved) {
        if (Math.abs(dx) < 8) {
          if (Math.abs(event.clientY - drag.y) > 8) drag = null; // Человек листает вниз
          return;
        }
        drag.moved = true;
        card.setPointerCapture(drag.id);
        card.classList.add("is-spinning");
        prepare();
      }
      drag.angle = drag.base + (dx / card.offsetWidth) * 180;
      drag.speed = (event.clientX - drag.lastX) / Math.max(event.timeStamp - drag.lastTime, 1);
      drag.lastX = event.clientX;
      drag.lastTime = event.timeStamp;
      inner.style.transform = `rotateY(${drag.angle}deg)`;
      const side = Math.round(drag.angle / 180);
      if (side !== drag.side) {
        drag.side = side;
        haptic("select");
      }
    });
    const release = () => {
      if (hold === "fired") quietClick();
      clearTimeout(hold);
      hold = null;
      if (!drag) return;
      const { moved, angle, speed } = drag;
      drag = null;
      if (!moved) return;
      quietClick();
      card.classList.remove("is-spinning");
      const target = Math.round((angle + speed * 240) / 180) * 180;
      inner.style.transform = `rotateY(${target}deg)`;
      haptic("soft");
      let settled = false;
      const settle = () => {
        if (settled) return;
        settled = true;
        // Угол мог уйти за оборот: возвращаем обычное положение незаметно
        inner.style.transition = "none";
        inner.style.transform = "";
        card.classList.toggle("is-flipped", Math.abs(target % 360) === 180);
        void inner.offsetWidth;
        inner.style.transition = "";
      };
      inner.addEventListener("transitionend", settle, { once: true });
      setTimeout(settle, 1000);
    };
    card.addEventListener("pointerup", release);
    card.addEventListener("pointercancel", release);
  }

  const activeSub = () => {
    const sub = subscription();
    return sub && sub.status === "active" ? sub : null;
  };

  // Долгое нажатие на карту: экран размывается, карта приподнимается, рядом меню
  const peek = $("[data-peek]");
  const peekMenu = $("[data-peek-menu]");

  // items — пункты меню: [название, действие, опасное ли]. Меню встаёт под тем, на что нажали,
  // а если снизу места мало — над ним
  let peekTarget = null;
  function openPeek(target, items) {
    if (!peek.hidden || !items.length) return;
    peekMenu.replaceChildren(...items.map(([label, act, danger]) => {
      const button = document.createElement("button");
      button.type = "button";
      button.setAttribute("role", "menuitem");
      button.textContent = label;
      button.classList.toggle("is-danger", Boolean(danger));
      button.addEventListener("click", () => {
        haptic();
        closePeek();
        Promise.resolve().then(act).catch((error) => popup(error.message));
      });
      return button;
    }));
    haptic("medium");
    tg.MainButton.hide();
    peek.hidden = false;
    peekTarget = target;
    target.classList.add("is-lifted");
    const box = target.getBoundingClientRect();
    const width = peekMenu.offsetWidth;
    const height = peekMenu.offsetHeight;
    // Сверху — полоса Telegram с кнопками «Закрыть» и «⋯»: меню под неё не заходит
    const root = getComputedStyle(document.documentElement);
    const safeTop = 16 + (parseFloat(root.getPropertyValue("--tg-content-safe-area-inset-top")) || 0)
      + (parseFloat(root.getPropertyValue("--tg-safe-area-inset-top")) || 0);
    const above = box.bottom + 14 + height > window.innerHeight - 16;
    peekMenu.style.top = `${above ? Math.max(box.top - height - 14, safeTop) : box.bottom + 14}px`;
    peekMenu.style.left = `${Math.min(Math.max(box.left + box.width / 2, width / 2 + 16), window.innerWidth - width / 2 - 16)}px`;
    peekMenu.style.transformOrigin = above ? "50% 100%" : "50% 0";
    void peek.offsetWidth;
    peek.classList.add("is-open");
    const first = peekMenu.querySelector("button");
    if (first) first.focus({ preventScroll: true });
  }

  function closePeek() {
    if (peek.hidden) return;
    peek.classList.remove("is-open");
    if (peekTarget) peekTarget.classList.remove("is-lifted");
    peekTarget = null;
    setTimeout(() => (peek.hidden = true), 240);
    if (stack[stack.length - 1] === "home") homeButton();
  }
  $("[data-peek-close]").addEventListener("click", closePeek);

  function passItems() {
    const sub = subscription();
    const items = activeSub() ? [
      ["Показать QR-код", async () => {
        await fillPassQr();
        $("[data-pass]").classList.add("is-flipped");
      }],
      ["Скопировать ссылку", async () => {
        const linked = await linkedSub();
        if (!linked) return;
        await copyQuiet(linked.url);
        toast("Ссылка скопирована");
      }],
    ] : [];
    return [...items, [sub ? "Продлить" : "Купить подписку", () => go("pay", true)], ["Подарить", () => go("gift", true)]];
  }

  // Плитки главной: у каждой свои быстрые действия, как у иконок на iPhone
  function tileItems(view) {
    const sub = subscription();
    if (view === "pay") {
      const plan = sub && sub.last_plan && state.tariffs && state.tariffs.tariffs.find((item) => item.code === sub.last_plan.code);
      const items = plan ? [[`Как в прошлый раз: ${plan.title}, ${money(plan.rub)}`, () => {
        go("pay", true);
        setTimeout(() => onScreen("pay") && !state.checkout && checkout({ code: plan.code, kind: "Подписка", title: plan.title, rub: plan.rub, balance: true, tier: plan.tier, days: plan.days }), 450);
      }]] : [];
      return [...items, ["Все сроки и цены", () => go("pay", true)]];
    }
    if (view === "devices") {
      const devices = (state.devices || []).slice(0, 3);
      return [
        ...devices.map((device) => [`Отвязать «${device.shown || device.name}»`, () => unlinkDevice(device), true]),
        ["Подключить устройство", () => go("connect", true)],
        ["Подключить телевизор", () => go("tv", true)],
      ];
    }
    if (view === "gift") {
      const [ready] = state.giftList || [];
      return [
        ...(ready ? [
          ["Отправить готовую карту", () => sendGift(ready)],
          ["Посмотреть глазами друга", () => previewGift(ready)],
        ] : []),
        ["Новая подарочная карта", () => go("gift", true)],
      ];
    }
    if (view === "invite") {
      return [
        ["Поделиться приглашением", async () => shareInvite((await api("/api/partner")).link)],
        ["Скопировать ссылку", async () => {
          await copyQuiet((await api("/api/partner")).link);
          toast("Ссылка скопирована");
        }],
      ];
    }
    if (view === "connect") return [["Подключить телевизор", () => go("tv", true)]];
    return [];
  }

  // Долгое нажатие без сдвига пальца, а на компьютере правая кнопка мыши. Обычное нажатие после
  // долгого не срабатывает
  function holdable(el, onHold) {
    let timer = null;
    let from = null;
    el.addEventListener("pointerdown", (event) => {
      from = { x: event.clientX, y: event.clientY };
      clearTimeout(timer);
      timer = setTimeout(() => {
        timer = "fired";
        onHold();
      }, 430);
    });
    el.addEventListener("pointermove", (event) => {
      if (timer && timer !== "fired" && Math.hypot(event.clientX - from.x, event.clientY - from.y) > 8) {
        clearTimeout(timer);
        timer = null;
      }
    });
    for (const type of ["pointerup", "pointercancel", "pointerleave"]) {
      el.addEventListener(type, () => {
        if (timer !== "fired") clearTimeout(timer);
      });
    }
    el.addEventListener("click", (event) => {
      if (timer !== "fired") return;
      timer = null;
      event.preventDefault();
      event.stopImmediatePropagation();
    }, true);
    el.addEventListener("contextmenu", (event) => {
      event.preventDefault();
      onHold();
    });
  }
  for (const tile of document.querySelectorAll(".tiles .tile")) holdable(tile, () => openPeek(tile, tileItems(tile.dataset.go)));

  makeSpinnable($("[data-pass]"), { ready: () => Boolean(activeSub()), prepare: () => fillPassQr().catch(() => {}), onHold: () => openPeek($("[data-pass]"), passItems()) });
  // На компьютере то же меню открывает правая кнопка мыши, а карту переворачивает клавиатура
  $("[data-pass]").addEventListener("contextmenu", (event) => {
    event.preventDefault();
    openPeek(event.currentTarget, passItems());
  });
  $("[data-pass]").addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    event.currentTarget.click();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (!peek.hidden) closePeek();
    else back();
  });

  // Нажатие на карту показывает на обороте QR-код для другого устройства
  $("[data-pass]").addEventListener("click", async (event) => {
    const pass = event.currentTarget;
    const sub = subscription();
    if (!sub || sub.status !== "active" || pass.dataset.spun) return;
    haptic("soft");
    if (!pass.classList.contains("is-flipped")) {
      try {
        await fillPassQr();
      } catch (error) {
        await popup(error.message);
        return;
      }
    }
    pass.classList.toggle("is-flipped");
  });

  // Сколько осталось в самых крупных единицах: дни, в последние сутки часы, в последний час минуты
  function leftParts(sub) {
    if (sub.days_left > 0) return [sub.days_left, plural(sub.days_left, "день", "дня", "дней")];
    const left = Math.max(new Date(sub.expire_at) - Date.now(), 0);
    const hours = Math.floor(left / 3600000);
    if (hours > 0) return [hours, plural(hours, "час", "часа", "часов")];
    const minutes = Math.max(Math.ceil(left / 60000), 1);
    return [minutes, plural(minutes, "минута", "минуты", "минут")];
  }

  // Точный остаток для строки под кольцом: «Осталось 27 дней 4 часа», в последние сутки — часы и минуты
  function exactLeft(sub) {
    const left = Math.max(new Date(sub.expire_at) - Date.now(), 0);
    const days = Math.floor(left / 86400000);
    const hours = Math.floor((left % 86400000) / 3600000);
    const minutes = Math.floor((left % 3600000) / 60000);
    const parts = (days ? [[days, "день", "дня", "дней"], [hours, "час", "часа", "часов"]] : [[hours, "час", "часа", "часов"], [minutes, "минута", "минуты", "минут"]])
      .filter(([n]) => n > 0)
      .map(([n, ...forms]) => `${n} ${plural(n, ...forms)}`);
    return parts.length ? `Осталось ${parts.join(" ")}` : "Осталось меньше минуты";
  }

  // Строка меняется мягко: старая растворяется, новая проявляется
  function swapText(el, text) {
    if (reduceMotion || !el.animate) {
      el.textContent = text;
      return;
    }
    el.animate({ opacity: [1, 0], filter: ["blur(0)", "blur(3px)"] }, { duration: 140, easing: "ease-in" }).onfinish = () => {
      el.textContent = text;
      el.animate({ opacity: [0, 1], filter: ["blur(3px)", "blur(0)"] }, { duration: 240, easing: "ease-out" });
    };
  }

  // Нажатие на дату показывает точный остаток, через несколько секунд дата возвращается. Карта при этом
  // не переворачивается
  $("[data-note]").addEventListener("click", (event) => {
    const sub = subscription();
    if (!sub || sub.status !== "active") return;
    event.stopPropagation();
    const note = event.currentTarget;
    const showingLeft = note.dataset.left === "1";
    haptic("select");
    clearTimeout(note.backTimer);
    note.dataset.left = showingLeft ? "" : "1";
    swapText(note, showingLeft ? `Активна до ${dateTime(sub.expire_at)}` : exactLeft(sub));
    if (showingLeft) return;
    note.backTimer = setTimeout(() => {
      note.dataset.left = "";
      swapText(note, `Активна до ${dateTime(sub.expire_at)}`);
    }, 4000);
  });

  function greeting() {
    const hour = new Date().getHours();
    if (hour < 5) return "Доброй ночи";
    if (hour < 12) return "Доброе утро";
    if (hour < 18) return "Добрый день";
    return hour < 23 ? "Добрый вечер" : "Доброй ночи";
  }

  function renderHome(previousDays = 0) {
    const me = state.me;
    const sub = me.subscription;
    const status = sub ? sub.status : "none";
    const active = status === "active";
    const user = tg.initDataUnsafe && tg.initDataUnsafe.user;
    $("[data-hello]").textContent = user && user.first_name ? `${greeting()}, ${user.first_name}` : greeting();

    const [chipText, chipClass] = CHIPS[status] || CHIPS.disabled;
    const chip = $("[data-chip]");
    chip.textContent = chipText;
    chip.className = `chip ${chipClass}`.trim();
    renderPass(sub, active);
    renderRing(sub, active);

    $("[data-days-box]").hidden = !sub;
    $("[data-headline]").hidden = Boolean(sub);
    // Лягушка показывает состояние: нет подписки — машет, закончилась — разводит руками,
    // устройство ещё не подключено — спит, всё работает — играет на лютне
    setFrog(!sub ? "wave" : !active ? "shrug" : sub.devices ? "play" : "sleep");

    const note = $("[data-note]");
    if (!sub) {
      note.textContent = me.trial_available ? "Три дня бесплатно: все страны — 10 ГБ, мобильная строка — до 3 ГБ." : "Выберите срок подписки.";
    } else if (active) {
      const [count, word] = leftParts(sub);
      $("[data-days-word]").textContent = word;
      // Цифры докручиваются только между днями: часы и минуты встают сразу
      countUp($("[data-days]"), sub.days_left ? previousDays : count, count);
      $("[data-days]").classList.toggle("is-long", count >= 100);
      note.textContent = `Активна до ${dateTime(sub.expire_at)}`;
    } else {
      $("[data-days]").textContent = "0";
      $("[data-days-word]").textContent = "дней";
      note.textContent = status === "expired" ? `Закончилась ${dateTime(sub.expire_at)}` : "Доступ сейчас не работает.";
    }
    // Диктор читает карту целиком: кольцо и цифры по отдельности ни о чём не говорят
    note.dataset.left = "";
    $("[data-pass]").setAttribute("aria-label", active
      ? `${note.textContent}, осталось ${leftParts(sub).join(" ")}. Нажмите, чтобы показать QR-код. Долгое нажатие открывает меню`
      : note.textContent);
    $("[data-kept]").hidden = status !== "expired";

    renderTiles(sub, me.trial_available);
    // Новому человеку нулевой баланс ни о чём не говорит
    $("[data-balance-row]").hidden = !sub && !me.balance_kop;
    countUp($("[data-balance]"), state.shownBalance, me.balance_kop, rub, false);
    state.shownBalance = me.balance_kop;
    renderBalanceHint();
    setUnread(me.unread);
  }

  // Баланс подсказывает, на что хватит: самый долгий срок, который можно оплатить целиком
  function renderBalanceHint() {
    const hint = $("[data-balance-hint]");
    const plans = state.tariffs ? state.tariffs.tariffs : [];
    const best = plans.filter((plan) => plan.rub * 100 <= state.me.balance_kop).pop();
    hint.hidden = !best;
    if (best) hint.textContent = `хватит на ${best.title}`;
  }

  // Сначала браузер рисует экран в начальном положении, затем включается появление.
  // Без requestAnimationFrame: в фоновой вкладке он не срабатывает, и экран остался бы невидимым
  function reveal() {
    void document.body.offsetWidth;
    document.body.classList.add("is-first", "is-shown");
    fitTiles(); // До этой строки страница скрыта и размеров у плиток нет
    setTimeout(fitTiles, 700); // И ещё раз, когда карта встала и шрифт точно на месте
    setTimeout(() => document.body.classList.remove("is-first"), 1800);
    hapticLater("soft", 840); // Карта встала на место
    // Срок на исходе: один раз за запуск, после того как докрутятся цифры
    const sub = state.me.subscription;
    if (sub && needsRenewal(sub)) hapticLater("warning", 1000);
    if (state.me.unread) setTimeout(ringBell, 1300);
  }

  // Ссылка подписки приходит только со свежими данными: на телефоне она не хранится
  async function linkedSub() {
    await loaded;
    const sub = subscription();
    if (!sub) await popup("Сначала оформите подписку или включите пробный период.");
    else if (!sub.url) await popup("Нет связи. Проверьте интернет и попробуйте ещё раз.");
    return sub && sub.url ? sub : null;
  }

  // Обязательная подписка на канал: пока её нет, вместо приложения один экран и одна кнопка.
  // Вернулся из канала — проверяем снова и открываем приложение само
  function channelGate() {
    show("channel");
    document.body.classList.add("is-shown");
    secondButton(null);
    mainButton("Подписаться", () => tg.openTelegramLink(state.me.channel));
  }
  document.addEventListener("visibilitychange", async () => {
    if (document.visibilityState !== "visible" || !state.me || !state.me.channel) return;
    try {
      const fresh = await api("/api/me");
      if (!fresh.channel) loadHome();
    } catch (_) {
      // Проверим, когда вернётся связь
    }
  });

  async function loadHome() {
    document.body.classList.remove("is-shown");
    tg.MainButton.hide();
    // Открыл — и всё уже на месте: сразу прошлые данные, свежие приходят следом.
    // Если кнопка бота ведёт на другой экран, главную показывать незачем
    const saved = state.startView || state.giftCode || state.wantsTrial ? null : savedMe();
    const savedText = memo.get(meKey);
    if (saved) {
      state.me = saved;
      renderHome();
      home();
      reveal();
    } else {
      show("loading");
    }
    try {
      state.me = await api("/api/me");
      memo.set(meKey, keepable(state.me));
      state.stale = false;
    } catch (error) {
      markLoaded();
      if (web && error.status === 401) {
        showLogin();
        return;
      }
      // Бан администратором: сервер больше не пускает — сохранённые данные не показываем
      if (error.status === 403) {
        memo.set(meKey, "");
        const view = $('[data-view="error"]');
        $("h1", view).textContent = error.message;
        $("p", view).textContent = "";
        $("[data-retry]", view).hidden = true;
        show("error");
        return;
      }
      if (!saved) {
        show("error");
        return;
      }
      state.stale = true;
      toast("Нет связи. Показываем последние данные");
      return;
    }
    markLoaded();
    if (state.me.channel) {
      channelGate();
      return;
    }
    if (!saved) {
      renderHome();
      home();
      reveal();
    } else if (keepable(state.me) !== savedText) {
      renderHome(saved.subscription ? saved.subscription.days_left : 0);
      homeButton();
    }
    const sub = state.me.subscription;
    state.watchUntil = Date.now() + WATCH_MS;
    prefetch();
    syncClock();
    watchNotices(true);
    await openGift();
    if (web && (await paidOnReturn())) return;
    if (state.wantsTrial) {
      state.wantsTrial = false;
      state.startView = null;
      if (!sub && state.me.trial_available) await startTrial();
      else go("connect", true);
      return;
    }
    // Вернулись из Happ по ссылке: устройство уже появилось, приложение открылось заново
    if (sub && sub.devices && awaitingFor() < 24 * 3600 * 1000) {
      memo.set("awaiting", "");
      state.startView = null;
      deviceMoment();
      return;
    }
    if (state.startView) {
      state.scrollGifts = state.startView === "gift";
      go(state.startView, true);
      state.startView = null;
    } else {
      celebrate();
    }
  }

  // Бот пишет время по часам этого телефона: смещение уходит на сервер, только когда оно изменилось
  function syncClock() {
    const offset = -new Date().getTimezoneOffset();
    const settings = state.me.settings;
    if (!settings || settings.tz_offset === offset) return;
    api("/api/settings", { method: "POST", body: { tz_offset: offset } })
      .then((saved) => (settings.tz_offset = saved.tz_offset))
      .catch(() => {}); // Не вышло — отправим при следующем открытии
  }

  // Сколько времени назад человек нажал «Добавить в Happ»
  const awaitingFor = () => Date.now() - Number(memo.get("awaiting") || 0);

  // Данные соседних экранов загружаются заранее, пока человек смотрит на главную, а картинки
  // попадают в кэш. /api/partner здесь нет: он создаёт запись о человеке, а это только по его действию
  const READY_MS = 60 * 1000;
  const ready = new Map();

  function prefetch() {
    for (const path of ["/api/devices", "/api/gifts"]) {
      ready.set(path, { at: Date.now(), data: api(path).catch(() => null) });
    }
    ready.get("/api/gifts").data.then((list) => list && renderGiftPeek(list.gifts));
    ready.get("/api/devices").data.then((list) => list && (state.devices = list.devices));
    loadTariffs().then(renderBalanceHint).catch(() => {});
    if (activeSub()) fillPassQr().catch(() => {});
    for (const name of ["wave", "sleep", "cable", "pipe", "jump", "shrug", "play-still"]) {
      new Image().src = `/img/frog-${name}.webp`;
      new Image().src = `/img/frog-${name}-s.webp`;
    }
  }

  // Данные экрана: готовые, если они свежие, иначе запрос. Каждые готовые данные — на один показ
  async function take(path) {
    const saved = ready.get(path);
    ready.delete(path);
    const data = saved && Date.now() - saved.at < READY_MS ? await saved.data : null;
    return data || api(path);
  }

  // Маленький праздник: сколько дней человек с нами. Каждая отметка показывается один раз
  const MILESTONES = [
    [30, "30 дней с ByMeVPN"],
    [90, "90 дней с ByMeVPN"],
    [180, "Полгода с ByMeVPN"],
    [365, "Год с ByMeVPN"],
    [730, "Два года с ByMeVPN"],
  ];

  function celebrate() {
    const sub = subscription();
    if (!sub || sub.status !== "active") return;
    const reached = MILESTONES.filter(([days]) => days <= sub.days_with_us).pop();
    if (!reached || reached[0] <= Number(memo.get("milestone") || 0)) return;
    memo.set("milestone", String(reached[0]));
    setTimeout(() => {
      if (state.moment || state.checkout || stack[stack.length - 1] !== "home") return;
      hapticBig();
      showMoment({ title: reached[1], note: "Спасибо, что вы с нами." });
    }, 1500);
  }

  // --- Большие моменты: первое подключение, оплата, активация подарка

  const momentBox = $("[data-moment]");
  const MOMENT_HEADER = "#102b3b"; // Верх заливки: шапка Telegram сливается с ней
  const CONFETTI = {
    green: ["#6be6bc", "#f3f7fb", "#ffc266", "#6be6bc"],
    silver: ["#f3f7fb", "#c8d2d8", "#8fa0aa", "#6be6bc"],
    gold: ["#ffd878", "#f6e3a1", "#c9a24a", "#ffffff"],
  };

  function paintHeader(color) {
    clearTimeout(paintHeader.timer);
    try {
      tg.setHeaderColor(color);
    } catch (_) {
      // Старая версия Telegram этого не умеет
    }
  }

  // Конфетти на больших моментах. Рисуется на холсте и само исчезает
  function confetti(colors) {
    const canvas = $("[data-confetti]");
    if (reduceMotion) return;
    const ctx = canvas.getContext("2d");
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const { innerWidth: width, innerHeight: height } = window;
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    ctx.scale(ratio, ratio);
    const pieces = Array.from({ length: 120 }, () => ({
      x: width / 2 + (Math.random() - 0.5) * 80,
      y: height * 0.32,
      vx: (Math.random() - 0.5) * 11,
      vy: -3 - Math.random() * 12,
      size: 5 + Math.random() * 6,
      turn: Math.random() * 6.3,
      spin: (Math.random() - 0.5) * 0.35,
      color: colors[Math.floor(Math.random() * colors.length)],
    }));
    const started = performance.now();
    const frame = (now) => {
      const age = (now - started) / 1000;
      ctx.clearRect(0, 0, width, height);
      ctx.globalAlpha = Math.max(1 - Math.max(age - 1.8, 0), 0);
      for (const piece of pieces) {
        piece.vy += 0.24;
        piece.vx *= 0.985;
        piece.x += piece.vx;
        piece.y += piece.vy;
        piece.turn += piece.spin;
        ctx.save();
        ctx.translate(piece.x, piece.y);
        ctx.rotate(piece.turn);
        ctx.scale(1, Math.cos(piece.turn * 1.7));
        ctx.fillStyle = piece.color;
        ctx.fillRect(-piece.size / 2, -piece.size / 3, piece.size, piece.size * 0.66);
        ctx.restore();
      }
      if (age < 2.8 && !momentBox.hidden) requestAnimationFrame(frame);
      else ctx.clearRect(0, 0, width, height);
    };
    requestAnimationFrame(frame);
  }

  // offerInvite — вторая кнопка «Позвать друга»: человек доволен прямо сейчас. Вторая кнопка
  // всегда одна, поэтому приглашение заменяет «Добавить значок» (он есть и в настройках)
  function showMoment({ frog = "jump", wakeFrom = null, title, note = "", then = null, offerHome = false, offerInvite = false, party = "green" }) {
    state.moment = true;
    state.momentThen = then;
    tg.MainButton.hide();
    tiltCards("moment");
    const image = $("[data-moment-frog]");
    $("[data-moment-ring-box]").hidden = true;
    $("[data-moment-card]").hidden = true;
    $("[data-moment-title]").textContent = title;
    $("[data-moment-note]").textContent = note;
    $("[data-moment-invite]").hidden = !offerInvite;
    $("[data-moment-add]").hidden = offerInvite || !(offerHome && state.canAddHome);
    momentBox.classList.remove("is-on");
    momentBox.hidden = false;
    const start = () => {
      image.src = `/img/frog-${frog}.webp`;
      momentBox.classList.remove("is-waking");
      void momentBox.offsetWidth; // Чтобы анимация началась заново
      momentBox.classList.add("is-on");
      confetti(CONFETTI[party]);
      paintHeader.timer = setTimeout(() => paintHeader(MOMENT_HEADER), 320); // Когда заливка дойдёт до верха
    };
    if (!wakeFrom) {
      start();
      return;
    }
    // Лягушка просыпается: сначала она спит, потом вскакивает и всё заливается цветом
    image.src = `/img/frog-${wakeFrom}.webp`;
    momentBox.classList.add("is-waking");
    setTimeout(() => {
      start();
      hapticBig();
    }, 1100);
  }

  // Сколько дней прибавилось: кольцо заполняется, цифры докручиваются
  function showAddedDays(before, after) {
    if (!after || after.status !== "active") return;
    const added = after.days_left - (before ? before.days_left : 0);
    const ring = $("[data-moment-ring]");
    $("[data-moment-ring-box]").hidden = false;
    ring.style.transition = "none";
    ring.style.strokeDashoffset = String(100 - ringShare(before) * 100);
    void ring.getBoundingClientRect();
    ring.style.transition = "";
    setTimeout(() => (ring.style.strokeDashoffset = String(100 - ringShare(after) * 100)), 200);
    $("[data-moment-word]").textContent = plural(after.days_left, "день", "дня", "дней");
    countUp($("[data-moment-days]"), before ? before.days_left : 0, after.days_left);
    $("[data-moment-days]").classList.toggle("is-long", after.days_left >= 100);
    if (added > 0) $("[data-moment-note]").textContent = `+${added} ${plural(added, "день", "дня", "дней")}, активна до ${dateTime(after.expire_at)}`;
  }

  // Карта стала серебряной или золотой: прежняя стирается полосой света, под ней новая
  const TIER_RANK = { green: 0, silver: 1, gold: 2 };

  function showUpgrade(before, sub) {
    const box = $("[data-moment-card]");
    const fromTier = before ? before.tier : "green";
    const added = sub.days_left - (before ? before.days_left : 0);
    if (added > 0) $("[data-moment-note]").textContent = `+${added} ${plural(added, "день", "дня", "дней")}`;
    const paint = (card, tier) => {
      card.classList.toggle("is-silver", tier === "silver");
      card.classList.toggle("is-gold", tier === "gold");
    };
    paint($("[data-moment-new]"), sub.tier);
    paint($("[data-moment-old]"), fromTier);
    $("[data-moment-tier]").textContent = TIERS[sub.tier];
    $("[data-moment-until]").textContent = `Активна до ${dateLong(new Date(sub.expire_at))}`;
    $("[data-moment-owner]").textContent = ownerName();
    $("[data-moment-title]").textContent = sub.tier === "gold" ? "Карта стала золотой" : "Карта стала серебряной";
    box.classList.remove("is-changed");
    box.hidden = false;
    setTimeout(() => {
      void box.offsetWidth;
      box.classList.add("is-changed");
      hapticBig();
      confetti(CONFETTI[sub.tier]);
    }, 1000);
  }

  $("[data-moment-close]").addEventListener("click", () => {
    haptic();
    momentBox.hidden = true;
    state.moment = false;
    paintHeader(BG);
    const then = state.momentThen;
    state.momentThen = null;
    if (then) then();
    else if (stack[stack.length - 1] === "home") homeButton();
    else if (stack[stack.length - 1] === "connect" && subscription()) mainButton(COPY_LINK, copyLinkFromBottom, false);
    tiltCards(stack[stack.length - 1]);
  });

  // «Позвать друга» на экране-празднике: карточка-приглашение, праздник закрывается
  $("[data-moment-invite]").addEventListener("click", async () => {
    haptic();
    $("[data-moment-close]").click();
    try {
      await shareInvite((await api("/api/partner")).link);
    } catch (error) {
      await popup(error.message);
    }
  });

  // Лягушка просыпается: пока подписка есть, а устройств нет, приложение ждёт первое.
  // Оно появляется в панели, когда Happ забирает подписку
  const WATCH_MS = 5 * 60 * 1000;

  async function watchDevice() {
    const sub = subscription();
    const onConnect = stack[stack.length - 1] === "connect";
    if (!sub || sub.status !== "active" || (sub.devices > 0 && !onConnect)) return;
    if (state.moment || state.checkout || document.visibilityState !== "visible" || Date.now() > state.watchUntil) return;
    try {
      const fresh = await api("/api/me");
      const now = fresh.subscription;
      if (!now || now.devices <= sub.devices || state.moment) return;
      state.me = fresh;
      renderHome(now.days_left);
      closeStep("install");
      closeStep("add");
      memo.set("awaiting", "");
      if (sub.devices > 0) {
        haptic("success");
        liveStatus();
        toast("Новое устройство подключено");
        return;
      }
      // Капсула раскрывается в «Готово», шаг закрывается галочкой, потом большой момент
      liveStatus();
      toast("Готово");
      await wait(900);
      hideToast();
      home();
      deviceMoment();
    } catch (_) {
      // Проверим в следующий раз
    }
  }

  function deviceMoment() {
    showMoment({
      wakeFrom: "sleep",
      title: "Устройство подключено",
      note: "Лягушка проснулась. Осталось включить VPN в приложении.",
      offerHome: true,
      offerInvite: true,
    });
  }
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") state.watchUntil = Date.now() + WATCH_MS;
    watchDevice();
    liveStatus();
  });
  setInterval(watchDevice, 6000);

  // Живая капсула: пока приложение ждёт устройство или оплату на странице RollyPay, сверху держится капсула,
  // а по краям экрана идёт свечение. Человек видит, что происходит, и не гадает, зависло ли всё
  function liveStatus() {
    const sub = activeSub();
    const device = sub && !sub.devices && awaitingFor() < 10 * 60 * 1000 && Date.now() < state.watchUntil;
    const paying = Date.now() < state.payUntil;
    const quiet = state.moment || state.checkout || document.visibilityState !== "visible";
    const text = quiet ? null : paying ? "Проверяем оплату…" : device ? "Ждём устройство…" : null;
    $("[data-glow]").hidden = !text;
    if (text && (text !== state.live || $("[data-toast]").hidden)) toast(text, { sticky: true, live: true });
    else if (!text && state.live) hideToast();
    state.live = text;
  }
  setInterval(liveStatus, 2000);

  // Приложение открыто долго: срок на карте сам по себе не меняется. Раз в минуту сверяемся с часами —
  // подписка закончилась или сменилось число оставшихся дней, значит, пора взять свежие данные
  let lastDayCheck = 0;
  setInterval(() => {
    const sub = state.me && state.me.subscription;
    if (!sub || !sub.expire_at || document.visibilityState !== "visible" || !onScreen("home")) return;
    if (state.moment || state.checkout || askDone || Date.now() - lastDayCheck < 5 * 60 * 1000) return;
    const left = new Date(sub.expire_at).getTime() - Date.now();
    const ended = left <= 0 && sub.status === "active";
    if (ended || Math.max(Math.floor(left / 86400000), 0) < sub.days_left) {
      lastDayCheck = Date.now();
      refreshHome(null, true).catch(() => {});
    }
  }, 60000);

  // Значок приложения на экране телефона

  function checkHomeScreen() {
    if (!tg.isVersionAtLeast || !tg.isVersionAtLeast("8.0")) return;
    try {
      tg.checkHomeScreenStatus((status) => {
        state.canAddHome = status === "missed" || status === "unknown";
        $("[data-home-group]").hidden = !state.canAddHome;
      });
      tg.onEvent("homeScreenAdded", () => {
        state.canAddHome = false;
        $("[data-home-group]").hidden = true;
        $("[data-moment-add]").hidden = true;
        toast("Значок добавлен");
      });
    } catch (_) {
      // Этот Telegram так не умеет
    }
  }
  for (const button of document.querySelectorAll("[data-home-add]")) {
    button.addEventListener("click", () => {
      haptic();
      try {
        tg.addToHomeScreen();
      } catch (_) {
        // Этот Telegram так не умеет
      }
    });
  }

  // Блик на картах бежит при наклоне телефона, как на настоящей пластиковой карте.
  // Датчик работает, только пока карта на экране
  const TILT_VIEWS = ["home", "pay", "gift", "giftopen"];
  const canTilt = !reduceMotion && Boolean(tg.DeviceOrientation) && Boolean(tg.isVersionAtLeast) && tg.isVersionAtLeast("8.0");
  let tiltOn = false;
  let restBeta = null;
  let restGamma = null;

  function tiltCards(view) {
    if (!canTilt) return;
    const wanted = TILT_VIEWS.includes(view) && document.visibilityState === "visible";
    if (wanted === tiltOn) return;
    try {
      if (wanted) tg.DeviceOrientation.start({ refresh_rate: 40 });
      else tg.DeviceOrientation.stop();
      tiltOn = wanted;
    } catch (_) {
      // Этот телефон так не умеет
    }
  }

  if (canTilt) {
    tg.onEvent("deviceOrientationChanged", () => {
      const { beta, gamma } = tg.DeviceOrientation;
      if (restBeta === null) {
        restBeta = beta;
        restGamma = gamma;
      }
      // Положение покоя медленно догоняет телефон: блик реагирует на движение, как бы человек его ни держал
      restBeta += (beta - restBeta) * 0.03;
      restGamma += (gamma - restGamma) * 0.03;
      const shift = (value) => Math.max(-1, Math.min(1, value / 0.4)).toFixed(3);
      const root = document.documentElement.style;
      root.setProperty("--tilt-x", shift(gamma - restGamma));
      root.setProperty("--tilt-y", shift(beta - restBeta));
    });
    document.addEventListener("visibilitychange", () => tiltCards(stack[stack.length - 1]));
  }

  // Обновить данные главной (после оплаты, промокода, сброса ссылки) и вернуться на неё
  // Свежие данные и главная. stay — не переходить на главную (связь вернулась: человек где-то
  // в приложении). Если человек сам ушёл на другой экран, пока ждали данных, тоже остаёмся
  async function refreshHome(changed, stay = false) {
    const at = navigations;
    const before = state.me;
    const beforeDays = before && before.subscription ? before.subscription.days_left : 0;
    // Оплату зачисляет сервер после уведомления от платёжной системы — ждём, пока данные обновятся
    for (let attempt = 0; attempt < 6; attempt++) {
      try {
        state.me = await api("/api/me");
      } catch (_) {
        break;
      }
      if (!changed || changed(before, state.me)) break;
      await wait(1500);
    }
    memo.set(meKey, keepable(state.me));
    state.tariffs = null;
    renderHome(beforeDays);
    if (!stay && navigations === at) home();
    else if (onScreen("home")) homeButton();
    prefetch();
    watchNotices(true);
  }

  async function startTrial() {
    tg.MainButton.showProgress();
    try {
      await api("/api/trial", { method: "POST" });
      haptic("success");
      // Что входит в пробный период — сразу, чтобы человек не искал остальные страны в Happ
      // (тот же текст в боте: TRIAL_INCLUDES в bot/texts.py)
      await popup("Пробный период включён на три дня. В него входят 🇫🇮 Финляндия и 📶 строка для мобильного интернета, остальные страны откроются после оплаты.");
      await refreshHome();
      go("connect");
    } catch (error) {
      await popup(error.message);
    } finally {
      tg.MainButton.hideProgress();
    }
  }

  // --- Подключение

  const PLATFORM_NAMES = { ios: "iPhone", mac: "Mac", android: "Android", windows: "Windows", linux: "Linux" };

  function platform() {
    const name = tg.platform || "";
    if (name === "ios") return "ios";
    if (name.startsWith("android")) return "android";
    if (name === "macos") return "mac";
    const ua = navigator.userAgent;
    if (/iPhone|iPad|iPod/.test(ua)) return "ios";
    if (/Android/.test(ua)) return "android";
    if (/Windows/.test(ua)) return "windows";
    if (/Mac/.test(ua)) return "mac";
    if (/Linux/.test(ua)) return "linux";
    return "ios";
  }

  function subscription() {
    return state.me && state.me.subscription;
  }

  // Готовый шаг получает галочку и сворачивается. Нажатие на него разворачивает описание снова
  function closeStep(name, instant = false) {
    const step = $(`[data-step="${name}"]`);
    if (step.classList.contains("is-done")) return;
    step.classList.add("is-done");
    const body = $(".step__body", step);
    if (instant || reduceMotion || step.closest("[data-view]").hidden) {
      body.hidden = true;
      return;
    }
    const closing = body.animate(
      { height: [`${body.offsetHeight}px`, "0px"], opacity: [1, 0] },
      { duration: 320, easing: "cubic-bezier(.2, .8, .2, 1)" },
    );
    closing.onfinish = () => (body.hidden = true);
  }

  for (const step of document.querySelectorAll("[data-step]")) {
    $(".step__head", step).addEventListener("click", () => {
      if (!step.classList.contains("is-done")) return;
      haptic("select");
      const body = $(".step__body", step);
      body.hidden = !body.hidden;
    });
  }

  function storeLink([name, hint, url]) {
    const link = document.createElement("a");
    link.className = "store";
    link.href = url;
    link.innerHTML = "<b></b><span></span>";
    link.firstChild.textContent = name;
    link.lastChild.textContent = hint;
    link.addEventListener("click", (event) => {
      event.preventDefault();
      haptic();
      openOutside(url);
      memo.set("happ", "1");
      setTimeout(() => closeStep("install"), 700);
    });
    return link;
  }

  let ownAppUrl = ""; // Своё приложение для этого устройства, ставит renderConnect

  async function renderConnect() {
    const current = platform();
    const stores = window.ByMeStores.forPlatform(current);
    $("[data-platform-note]").textContent = `Бесплатно. Показываем версию для ${PLATFORM_NAMES[current]}.`;
    ownAppUrl = { android: window.ByMeStores.ownAndroid, windows: window.ByMeStores.ownWindows }[current] || "";
    $("[data-own-app]").hidden = !ownAppUrl;
    $("[data-own-app]").href = ownAppUrl;
    // Telegram на Windows — это Chromium: он честно говорит, что процессор ARM
    const uaData = navigator.userAgentData;
    if (current === "windows" && uaData && uaData.getHighEntropyValues) {
      uaData.getHighEntropyValues(["architecture"]).then((v) => {
        if (v.architecture !== "arm") return;
        ownAppUrl = window.ByMeStores.ownWindowsArm;
        $("[data-own-app]").href = ownAppUrl;
      }).catch(() => {});
    }
    // Одна главная кнопка: новичку не нужно выбирать. Остальное рядом, если магазин не открылся
    $("[data-stores]").replaceChildren(storeLink(stores.main));
    $("[data-stores-more]").replaceChildren(...stores.more.map(storeLink));
    $("[data-stores-more]").hidden = true;
    $("[data-stores-toggle]").hidden = false;
    $("[data-qr]").hidden = true;
    if (memo.get("happ")) closeStep("install", true);
  }

  // Своё приложение (Android и Windows): файл скачивает браузер, а не окно Telegram
  $("[data-own-app]").addEventListener("click", (event) => {
    event.preventDefault();
    if (!ownAppUrl) return;
    haptic();
    openOutside(ownAppUrl);
  });

  $("[data-stores-toggle]").addEventListener("click", (event) => {
    haptic("select");
    event.currentTarget.hidden = true;
    $("[data-stores-more]").hidden = false;
  });

  // Telegram не открывает ссылки happ:// и incy://, поэтому сначала наша страница, а она — приложение.
  // Ссылка подписки — после #: эта часть адреса не уходит на сервер
  async function addToApp(query = "") {
    const sub = await linkedSub();
    if (!sub) return;
    haptic();
    state.watchUntil = Date.now() + WATCH_MS;
    if (!sub.devices) memo.set("awaiting", String(Date.now()));
    // С сайта страница откроется в этой же вкладке, и «Вернуться» на ней ведёт в кабинет
    if (web) query += query ? "&web=1" : "?web=1";
    openOutside(`${location.origin}/happ.html${query}#${encodeURIComponent(sub.url)}`);
  }
  $("[data-add-happ]").addEventListener("click", () => addToApp());
  $("[data-add-incy]").addEventListener("click", () => addToApp("?app=incy"));

  // Подписка ушла на телевизор: маленькая карта улетает вверх, в значок телевизора, и он загорается галочкой
  const TV_ICON = '<svg viewBox="0 0 24 24" width="32" height="32" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/></svg><i class="tv-fly__check"></i>';
  function flyToTv(from, done) {
    if (reduceMotion || !document.body.animate) {
      done();
      return;
    }
    const tv = document.createElement("div");
    tv.className = "tv-fly";
    tv.innerHTML = TV_ICON;
    const sub = subscription();
    const card = document.createElement("i");
    card.className = `tv-fly__card${sub && sub.tier && sub.tier !== "green" ? ` is-${sub.tier}` : ""}`;
    document.body.append(tv, card);
    const start = from.getBoundingClientRect();
    const end = tv.getBoundingClientRect();
    const x = start.left + start.width / 2;
    const y = start.top + start.height / 2;
    card.style.left = `${x - 60}px`;
    card.style.top = `${y - 38}px`;
    const dx = end.left + end.width / 2 - x;
    const dy = end.top + end.height / 2 - y;
    tv.animate({ opacity: [0, 1], transform: ["translateX(-50%) scale(.6)", "translateX(-50%) scale(1)"] },
      { duration: 420, easing: "cubic-bezier(.2, .9, .3, 1.2)", fill: "both" });
    haptic("soft");
    card.animate([
      { transform: "translate(0, 0) scale(1) rotate(0deg)", opacity: 1 },
      { transform: `translate(${dx * 0.3}px, ${dy * 0.55}px) scale(.82) rotate(-8deg)`, opacity: 1, offset: 0.45 },
      { transform: `translate(${dx}px, ${dy}px) scale(.16) rotate(0deg)`, opacity: 0 },
    ], { duration: 900, delay: 160, easing: "cubic-bezier(.55, 0, .25, 1)", fill: "both" }).onfinish = () => {
      card.remove();
      tv.classList.add("is-done");
      haptic("success");
      done();
      setTimeout(() => {
        tv.animate({ opacity: [1, 0], transform: ["translateX(-50%) scale(1)", "translateX(-50%) scale(.85)"] }, { duration: 320, fill: "both" })
          .onfinish = () => tv.remove();
      }, 1400);
    };
  }

  // Телевизор: код с экрана Happ, а подписку на него отправляет сервер
  $("[data-tv-form]").addEventListener("submit", async (event) => {
    event.preventDefault();
    const field = event.target.elements.code;
    const code = field.value.trim();
    if (!code) return;
    const submit = event.target.querySelector("button");
    busy(submit, true);
    try {
      await api("/api/tv", { method: "POST", body: { code } });
      field.value = "";
      field.blur();
      state.watchUntil = Date.now() + WATCH_MS;
      // Ушли с экрана, пока сервер отвечал: карта не летит из пустого места, хватит подсказки
      if (onScreen("tv")) flyToTv(submit, () => toast("Подписка отправлена на телевизор"));
      else toast("Подписка отправлена на телевизор");
    } catch (error) {
      haptic("error");
      await popup(error.message);
    } finally {
      busy(submit, false);
    }
  });

  $("[data-show-qr]").addEventListener("click", async () => {
    await loaded;
    if (!subscription()) {
      await popup("Сначала оформите подписку или включите пробный период.");
      return;
    }
    const box = $("[data-qr]");
    if (!box.hidden) {
      box.hidden = true;
      return;
    }
    haptic();
    try {
      $("[data-qr-img]").innerHTML = await qrMarkup();
      box.hidden = false;
    } catch (error) {
      await popup(error.message);
    }
  });

  // «Скопировать ссылку подписки» — большая кнопка внизу экрана подключения: видна всегда,
  // даже когда листаешь шаги. После нажатия на секунду показывает, что ссылка скопирована
  async function copyLinkFromBottom() {
    const sub = await linkedSub();
    if (!sub) return;
    await copyQuiet(sub.url);
    haptic("success");
    mainButton("Ссылка скопирована ✓", copyLinkFromBottom, false);
    clearTimeout(copyLinkFromBottom.timer);
    copyLinkFromBottom.timer = setTimeout(() => {
      if (onScreen("connect") && !state.moment) mainButton(COPY_LINK, copyLinkFromBottom, false);
    }, 1600);
  }

  // --- Продление и пополнение

  async function loadTariffs() {
    if (!state.tariffs) {
      // Один запрос на всех: экран может открыться, пока идёт предзагрузка
      if (!state.tariffsLoad) state.tariffsLoad = api("/api/tariffs").finally(() => (state.tariffsLoad = null));
      state.tariffs = await state.tariffsLoad;
    }
    return state.tariffs;
  }

  async function renderPlans() {
    if (!state.tariffs) $("[data-plans]").replaceChildren(...skeletons("plan", 4));
    const data = await loadTariffs();
    $("[data-pay-heading]").textContent = subscription() ? "Продление" : "Покупка";
    const discount = $("[data-discount]");
    discount.hidden = !data.discount;
    discount.textContent = `Скидка по промокоду ${data.discount}% — уже в ценах.`;
    // Прошлый срок первым: так продлить можно, не выбирая заново
    const sub = subscription();
    // Подписка ещё действует: напоминаем, что ранняя оплата не съест оставшиеся дни
    $("[data-keep-days]").hidden = !(sub && sub.status === "active");
    const last = sub && sub.last_plan && sub.last_plan.code;
    const plans = [...data.tariffs].sort((a, b) => (b.code === last) - (a.code === last));
    $("[data-plans]").replaceChildren(
      ...plans.map((plan) => {
        const card = document.createElement("button");
        card.type = "button";
        card.className = `plan plan--${plan.tier}`;
        card.innerHTML = "<i class=\"plan__card\"></i><b></b><strong></strong><span></span><em></em>";
        card.querySelector("b").textContent = plan.title;
        card.querySelector("strong").textContent = money(plan.rub);
        const perDay = (plan.rub / plan.days).toLocaleString("ru-RU", { maximumFractionDigits: 1 });
        card.querySelector("span").textContent = `${plan.code === last ? "Как в прошлый раз\n" : ""}${perDay}\u00a0₽ в\u00a0день`;
        card.querySelector("em").textContent = plan.save ? `выгода ${plan.save}%` : "";
        card.addEventListener("click", () =>
          checkout({ code: plan.code, kind: "Подписка", title: plan.title, rub: plan.rub, balance: true, tier: plan.tier, days: plan.days }, card.firstChild),
        );
        return card;
      }),
    );
  }

  $("[data-promo-form]").addEventListener("submit", async (event) => {
    event.preventDefault();
    const field = event.target.elements.code;
    const code = field.value.trim();
    if (!code) return;
    const submit = event.target.querySelector("button");
    busy(submit, true);
    try {
      const result = await api("/api/promo", { method: "POST", body: { code } });
      field.value = "";
      haptic("success");
      if (result.kind === "discount") {
        toast(`Скидка ${result.value}% на следующую покупку`);
        state.tariffs = null;
        await renderPlans();
      } else if (result.kind === "partner") {
        toast("Промокод применён");
      } else {
        toast(result.pending ? "Промокод принят, дни зачислятся в течение нескольких минут" : `Промокод применён: +${result.value} ${plural(result.value, "день", "дня", "дней")}`);
        await refreshHome();
      }
    } catch (error) {
      haptic("error");
      await popup(error.message);
    } finally {
      busy(submit, false);
    }
  });

  // --- Подарочные карты

  // Подпись и лягушка каждого дизайна. Цвета — в app.css (.gcard--…)
  // Новогодняя (holiday.js) в выборе только в праздники и первой; полученную показываем всегда
  const ALL_DESIGNS = {
    newyear: ["С Новым годом", "ny/gift"],
    largo: ["Подарочная карта", "frog-play-still"],
    birthday: ["С днём рождения", "frog-jump"],
    thanks: ["Спасибо", "frog-wave"],
    friend: ["Просто так", "frog-pipe"],
  };
  const DESIGNS = Object.fromEntries(Object.entries(ALL_DESIGNS).filter(([name]) => name !== "newyear" || window.bymeHoliday));

  // Карта в виде банковской. Если есть пожелание, оно на обороте: нажатие переворачивает карту
  function giftCard(design, term, message) {
    const name = ALL_DESIGNS[design] ? design : "largo";
    const [label, frog] = ALL_DESIGNS[name];
    const card = document.createElement("article");
    card.className = `gcard gcard--${name}`;
    card.innerHTML = `
      <div class="gcard__inner">
        <div class="gcard__face gcard__front">
          <div class="gcard__top"><span class="pass__brand">ByMe<i>VPN</i></span><i class="gcard__chip"></i></div>
          <img class="gcard__frog" src="/img/${frog}.webp" alt="">
          <div><p class="gcard__label"></p><b class="gcard__term"></b></div>
        </div>
        <div class="gcard__face gcard__back">
          <span class="gcard__stripe"></span>
          <p class="gcard__message"></p>
        </div>
      </div>`;
    card.querySelector(".gcard__label").textContent = label;
    card.querySelector(".gcard__term").textContent = term;
    if (message) {
      card.querySelector(".gcard__message").textContent = message;
      card.addEventListener("click", () => {
        if (card.dataset.spun) return;
        haptic("soft");
        card.classList.toggle("is-flipped");
      });
    }
    return card;
  }

  const selectedPlan = () => state.tariffs.tariffs.find((plan) => plan.code === state.giftTerm);

  function renderGiftChoice() {
    const plan = selectedPlan();
    for (const term of document.querySelectorAll("[data-gift-cards] .gcard__term")) term.textContent = plan.title;
    const terms = [...$("[data-gift-terms]").querySelectorAll(".term")];
    terms.forEach((button, place) => {
      button.classList.toggle("is-on", button.dataset.term === plan.code);
      // Капсула переезжает к выбранному сроку, как переключатель в iOS
      if (button.dataset.term === plan.code) $("[data-gift-thumb]").style.transform = `translateX(${place * 100}%)`;
    });
    // Цена на кнопке перекатывается, как цифры дней
    countUp($("[data-gift-price]"), state.shownGift, plan.gift_rub, money, false);
    state.shownGift = plan.gift_rub;
    const index = Object.keys(DESIGNS).indexOf(state.giftDesign);
    [...$("[data-gift-dots]").children].forEach((dot, i) => dot.classList.toggle("is-on", i === index));
  }

  // Отправка простой ссылкой: запасной путь, если карта сообщением не ушла
  function shareLink(gift) {
    const text = "Дарю тебе подписку ByMeVPN! Открой подарочную карту.";
    tg.openTelegramLink(`https://t.me/share/url?url=${encodeURIComponent(gift.link)}&text=${encodeURIComponent(text)}`);
  }

  // Карта уходит другу сообщением: картинка и кнопка «Открыть подарок»
  const canShare = typeof tg.shareMessage === "function" && Boolean(tg.isVersionAtLeast) && tg.isVersionAtLeast("8.0");

  // Готовое сообщение с картинкой: Telegram показывает выбор чата. fallback — запасной путь простой ссылкой
  function sharePrepared(id, sentText, fallback) {
    state.sharing = fallback;
    try {
      tg.shareMessage(id, (sent) => {
        if (!sent) return;
        state.sharing = null;
        haptic("success");
        toast(sentText);
      });
    } catch (_) {
      fallback();
    }
  }

  async function sendGift(gift, button = null) {
    haptic();
    if (button) busy(button, true);
    const prepared = canShare
      ? await api(`/api/gift/${encodeURIComponent(gift.code)}/share`, { method: "POST" }).catch(() => null)
      : null;
    if (button) busy(button, false);
    if (prepared) sharePrepared(prepared.id, "Карта отправлена", () => shareLink(gift));
    else shareLink(gift);
  }
  if (tg.onEvent) {
    tg.onEvent("shareMessageFailed", (event) => {
      if (state.sharing && !(event && event.error === "USER_DECLINED")) state.sharing();
      state.sharing = null;
    });
  }

  async function renderGift() {
    const cards = $("[data-gift-cards]");
    if (!cards.children.length) {
      cards.replaceChildren(...skeletons("card", 2));
      $("[data-gift-terms]").replaceChildren(...skeletons("term", 4));
    }
    const [data, list] = await Promise.all([loadTariffs(), take("/api/gifts")]);
    state.gifts = list.gifts.length;
    renderGiftPeek(list.gifts);
    cards.replaceChildren(...Object.keys(DESIGNS).map((design) => giftCard(design, "")));
    $("[data-gift-dots]").replaceChildren(...Object.keys(DESIGNS).map(() => document.createElement("span")));
    const thumb = document.createElement("i");
    thumb.className = "terms__thumb";
    thumb.dataset.giftThumb = "";
    $("[data-gift-terms]").replaceChildren(
      thumb,
      ...data.tariffs.map((plan) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "term";
        button.dataset.term = plan.code;
        button.innerHTML = "<b></b><span></span>";
        button.firstChild.textContent = `${plan.months} мес`;
        button.lastChild.textContent = money(plan.gift_rub);
        button.addEventListener("click", () => {
          haptic("select");
          state.giftTerm = plan.code;
          renderGiftChoice();
        });
        return button;
      }),
    );
    renderGiftChoice();
    cards.scrollLeft = Object.keys(DESIGNS).indexOf(state.giftDesign) * (cards.firstElementChild.offsetWidth + 12);
    // Черновик пожелания: закрыли приложение на середине, а текст остался
    if (!wishField.value && memo.get("wish")) {
      wishField.value = memo.get("wish");
      $("[data-gift-count]").textContent = String(wishField.value.length);
      guardWish();
    }

    $("[data-gifts-title]").hidden = !list.gifts.length;
    $("[data-gifts-empty]").hidden = Boolean(list.gifts.length);
    $("[data-gifts]").replaceChildren(
      ...list.gifts.map((gift) => {
        const row = document.createElement("li");
        row.append(giftCard(gift.design, gift.title, gift.message));
        const actions = document.createElement("div");
        actions.className = "gifts__actions";
        actions.innerHTML = "<button class=\"btn\" type=\"button\">Отправить другу</button><button class=\"btn btn--ghost\" type=\"button\">Копировать</button>";
        const [send, copy] = actions.children;
        send.addEventListener("click", () => sendGift(gift, send));
        copy.addEventListener("click", () => copyText(gift.link, copy));
        // Как карту увидит друг: тот же экран, что у него, только без активации
        const preview = document.createElement("button");
        preview.type = "button";
        preview.className = "link-btn gifts__preview";
        preview.textContent = "Посмотреть глазами друга";
        preview.addEventListener("click", () => previewGift(gift));
        row.append(actions, preview);
        return row;
      }),
    );
    // Одна готовая карта: оба действия на больших кнопках Telegram
    if (canPair && list.gifts.length === 1 && onScreen("gift")) {
      const gift = list.gifts[0];
      $("[data-gifts] .gifts__actions").hidden = true;
      mainButton("Отправить другу", () => sendGift(gift), false);
      secondButton("Скопировать", async () => {
        await copyQuiet(gift.link);
        toast("Ссылка скопирована");
      });
    }
    // Пришли за готовой картой из бота или только что оплатили её: показываем сразу
    if (state.scrollGifts && list.gifts.length) {
      setTimeout(() => $("[data-gifts-title]").scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth" }), 450);
    }
    state.scrollGifts = false;
  }

  // Дизайн выбирается листанием: какая карта встала по центру, та и выбрана
  $("[data-gift-cards]").addEventListener("scroll", (event) => {
    const box = event.currentTarget;
    const design = Object.keys(DESIGNS)[Math.round(box.scrollLeft / (box.firstElementChild.offsetWidth + 12))];
    if (!design || design === state.giftDesign) return;
    state.giftDesign = design;
    haptic("select");
    renderGiftChoice();
  }, { passive: true });

  // С клавиатуры дизайн листается стрелками
  const giftCards = $("[data-gift-cards]");
  giftCards.tabIndex = 0;
  giftCards.setAttribute("aria-label", "Дизайн карты: стрелки влево и вправо");
  giftCards.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const step = giftCards.firstElementChild.offsetWidth + 12;
    giftCards.scrollBy({ left: event.key === "ArrowLeft" ? -step : step, behavior: reduceMotion ? "auto" : "smooth" });
  });

  // Пока даритель пишет, карта повёрнута оборотом и показывает пожелание
  const wishField = $("[data-gift-message]");
  const shownCard = () => $("[data-gift-cards]").children[Object.keys(DESIGNS).indexOf(state.giftDesign)];

  function showWish() {
    for (const line of document.querySelectorAll("[data-gift-cards] .gcard__message")) {
      line.textContent = wishField.value || "Здесь будет ваше пожелание";
    }
  }
  wishField.addEventListener("focus", () => {
    if (!state.tariffs) return;
    showWish();
    shownCard().classList.add("is-flipped");
    haptic("soft");
  });
  wishField.addEventListener("blur", () => {
    for (const card of $("[data-gift-cards]").children) card.classList.remove("is-flipped");
  });
  wishField.addEventListener("input", () => {
    $("[data-gift-count]").textContent = String(wishField.value.length);
    memo.set("wish", wishField.value);
    guardWish();
    showWish();
    shownCard().classList.add("is-flipped");
  });

  // Пока написано пожелание, Telegram переспросит перед закрытием приложения
  function guardWish() {
    try {
      if (wishField.value) tg.enableClosingConfirmation();
      else tg.disableClosingConfirmation();
    } catch (_) {
      // Этот Telegram так не умеет
    }
  }

  $("[data-gift-buy]").addEventListener("click", () => {
    if (!state.tariffs) return;
    const plan = selectedPlan();
    checkout({
      code: `gift:${plan.code}`,
      kind: "Подарочная карта",
      title: plan.title,
      rub: plan.gift_rub,
      balance: true,
      design: state.giftDesign,
      message: $("[data-gift-message]").value,
    });
  });

  // Карта оплачена: ждём, пока она появится (оплату зачисляет сервер), и обновляем список
  async function afterGift(pending) {
    for (let attempt = 0; !pending && attempt < 6; attempt++) {
      if ((await api("/api/gifts").catch(() => ({ gifts: [] }))).gifts.length > state.gifts) break;
      await wait(1500);
    }
    wishField.value = "";
    memo.set("wish", "");
    guardWish();
    $("[data-gift-count]").textContent = "0";
    state.tariffs = null;
    state.me = await api("/api/me").catch(() => state.me);
    renderHome();
    state.scrollGifts = true;
    await renderGift().catch(() => {});
    watchNotices(true);
  }

  // Открытие карты по ссылке-подарку

  async function openGift() {
    const code = state.giftCode;
    state.giftCode = null;
    if (!code) return;
    try {
      state.opening = { code, ...(await api(`/api/gift/${encodeURIComponent(code)}`)) };
      go("giftopen");
    } catch (error) {
      await popup(error.message);
    }
  }

  async function renderOpen() {
    const gift = state.opening;
    const active = gift.status === "active";
    $("[data-open-title]").textContent = !active ? "Подарок уже получен" : gift.mine ? "Ваша карта" : "Вам подарок";
    // Даритель смотрит глазами друга: всё как у получателя, но активировать карту здесь нельзя
    const preview = Boolean(gift.preview);
    if (preview && onScreen("giftopen")) mainButton("Отправить другу", () => sendGift(gift), false);
    const card = giftCard(gift.design, gift.title, gift.message);
    card.classList.toggle("is-used", !active);
    $("[data-open-card]").replaceChildren(card);
    const note = $("[data-open-note]");
    note.textContent = "Карта срабатывает один раз.";
    $("[data-open-redeem]").hidden = !active || preview;
    hapticLater("soft", 850); // Карта встала на место
    if (!active) return;
    if (!reduceMotion) note.textContent = "Сотрите защитный слой на карте.";
    // Что подарили, видно под слоем. Потом карта сама показывает пожелание
    addFoil(card, () => {
      note.textContent = preview
        ? "Так карту увидит друг. Активировать её сможет только он."
        : gift.message ? "Нажмите на карту или поверните её пальцем." : `Подписка на ${gift.title}.`;
      if (!gift.message) return;
      makeSpinnable(card);
      setTimeout(() => {
        card.classList.add("is-flipped");
        hapticLater("soft", 450);
      }, 900);
    });
  }

  // Защитный слой, как на лотерейном билете: стирается пальцем, под пальцем лёгкая вибрация.
  // Кнопка «Активировать» работает и без этого, поэтому застрять на карте нельзя
  function addFoil(card, done) {
    if (reduceMotion) {
      done();
      return;
    }
    const canvas = document.createElement("canvas");
    canvas.className = "gcard__foil";
    $(".gcard__front", card).append(canvas);
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const width = canvas.offsetWidth;
    const height = canvas.offsetHeight;
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.scale(ratio, ratio);
    const metal = ctx.createLinearGradient(0, 0, width, height);
    metal.addColorStop(0, "#d9dfe3");
    metal.addColorStop(0.45, "#a6b0b7");
    metal.addColorStop(0.55, "#eef2f4");
    metal.addColorStop(1, "#98a3ab");
    ctx.fillStyle = metal;
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = "rgba(7, 17, 29, .74)";
    ctx.font = "600 14px Onest, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("Сотрите пальцем", width / 2, height / 2);
    ctx.globalCompositeOperation = "destination-out";
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = 26;

    let last = null;
    let rubbed = 0;
    const clearedShare = () => {
      const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
      let clear = 0;
      for (let i = 3; i < data.length; i += 32) if (data[i] === 0) clear += 1;
      return clear / (data.length / 32);
    };
    const finish = () => {
      canvas.classList.add("is-gone");
      canvas.style.pointerEvents = "none";
      haptic("success");
      setTimeout(() => canvas.remove(), 420);
      done();
    };
    canvas.addEventListener("click", (event) => event.stopPropagation()); // Карта не переворачивается
    canvas.addEventListener("pointerdown", (event) => {
      event.stopPropagation();
      canvas.setPointerCapture(event.pointerId);
      last = { x: event.offsetX, y: event.offsetY };
      haptic("select");
    });
    canvas.addEventListener("pointermove", (event) => {
      if (!last) return;
      const next = { x: event.offsetX, y: event.offsetY };
      ctx.beginPath();
      ctx.moveTo(last.x, last.y);
      ctx.lineTo(next.x, next.y);
      ctx.stroke();
      const before = Math.floor(rubbed / 34);
      rubbed += Math.hypot(next.x - last.x, next.y - last.y);
      last = next;
      if (Math.floor(rubbed / 34) === before) return;
      haptic("select");
      if (clearedShare() > 0.5) {
        last = null;
        finish();
      }
    });
    const stop = () => (last = null);
    canvas.addEventListener("pointerup", stop);
    canvas.addEventListener("pointercancel", stop);
  }

  $("[data-open-redeem]").addEventListener("click", async (event) => {
    const button = event.currentTarget;
    busy(button, true);
    try {
      const result = await api(`/api/gift/${encodeURIComponent(state.opening.code)}/redeem`, { method: "POST", body: {} });
      hapticBig();
      const before = subscription();
      showMoment({
        title: "Подарок активирован",
        note: result.pending ? "Срок зачислится в течение нескольких минут" : `Подписка на ${state.opening.title}`,
        then: () => go("connect", true),
      });
      await refreshHome();
      if (!result.pending) showAddedDays(before, subscription());
    } catch (error) {
      haptic("error");
      await popup(error.message);
    } finally {
      busy(button, false);
    }
  });

  async function renderAmounts() {
    if (!state.tariffs) $("[data-amounts]").replaceChildren(...skeletons("amount", 4));
    const data = await loadTariffs();
    const topup = data.topup;
    $("[data-amounts]").replaceChildren(
      ...topup.amounts.map((amount) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "amount";
        button.textContent = money(amount);
        button.addEventListener("click", () => topupCheckout(amount));
        return button;
      }),
    );
    const field = $("[data-topup-form]").elements.amount;
    field.placeholder = "Другая сумма, ₽";
    $("[data-topup-limits]").textContent = `Можно от ${topup.min} до ${money(topup.max)}.`;
  }

  function topupCheckout(amount) {
    checkout({
      code: `topup:${amount}`,
      kind: "Пополнение баланса",
      title: money(amount),
      rub: amount,
      balance: false,
    });
  }

  $("[data-topup-form]").addEventListener("submit", async (event) => {
    event.preventDefault();
    const topup = state.tariffs && state.tariffs.topup;
    // Только цифры: Number() принял бы и «0x64», и «1e3»
    const typed = event.target.elements.amount.value.replace(/\s|₽/g, "");
    const amount = /^\d{1,9}$/.test(typed) ? Number(typed) : NaN;
    if (!topup || !Number.isInteger(amount) || amount < topup.min || amount > topup.max) {
      await popup(`Нужна сумма целым числом от ${topup ? topup.min : 100} до ${topup ? money(topup.max) : "10 000 ₽"}.`);
      return;
    }
    topupCheckout(amount);
  });

  // --- Оплата выбранной покупки

  const sheet = $("[data-sheet]");
  const panel = $("[data-sheet-panel]");

  // origin — маленькая карта в списке сроков: она вырастает в большую на панели оплаты
  // Большие кнопки Telegram под панелью оплаты прячем, как под листом вопроса: иначе на экране
  // подарка под панелью оставались бы рабочие «Отправить другу» и «Скопировать»
  let sheetButtons = null;
  function checkout(item, origin = null) {
    haptic(item.tier === "gold" ? "medium" : "soft");
    if (!state.checkout) {
      sheetButtons = {
        screen: document.documentElement.dataset.screen,
        main: Boolean(tg.MainButton.isVisible),
        second: Boolean(tg.SecondaryButton && tg.SecondaryButton.isVisible),
      };
      if (sheetButtons.main) tg.MainButton.hide();
      if (sheetButtons.second) tg.SecondaryButton.hide();
    }
    state.checkout = item;
    state.quote = null;
    renderCheckout();
    loadQuote(item);
    const card = $("[data-preview]");
    if (origin && document.startViewTransition && !reduceMotion && !card.hidden) {
      document.documentElement.dataset.nav = "sheet";
      origin.style.viewTransitionName = "card-grow";
      panel.style.viewTransitionName = "sheet-panel";
      let opened = false;
      const apply = () => {
        if (opened) return;
        opened = true;
        origin.style.viewTransitionName = "";
        card.style.viewTransitionName = "card-grow";
        sheet.classList.add("is-open", "is-instant");
        sheet.hidden = false;
        focusSheet();
      };
      const transition = document.startViewTransition(apply);
      for (const step of [transition.ready, transition.updateCallbackDone]) step.catch(() => {});
      transition.finished.catch(() => {}).finally(() => {
        card.style.viewTransitionName = "";
        panel.style.viewTransitionName = "";
        sheet.classList.remove("is-instant");
      });
      setTimeout(apply, 250); // Переход не начался: панель всё равно откроется
      return;
    }
    sheet.hidden = false;
    void sheet.offsetWidth; // Браузер рисует панель внизу, и только потом она выезжает
    sheet.classList.add("is-open");
    focusSheet();
  }

  // Фокус клавиатуры и экранного диктора — на панель оплаты, а не на экран под ней
  function focusSheet() {
    const first = panel.querySelector("button:not([hidden]), [href]");
    if (first) first.focus({ preventScroll: true });
  }

  function closeSheet() {
    if (!state.checkout) return;
    state.checkout = null;
    state.quote = null;
    if (sheetButtons && onScreen(sheetButtons.screen)) {
      if (sheetButtons.main) tg.MainButton.show();
      if (sheetButtons.second) tg.SecondaryButton.show();
    }
    sheetButtons = null;
    sheet.classList.remove("is-open");
    panel.style.transform = "";
    setTimeout(() => {
      if (!state.checkout) sheet.hidden = true;
    }, 320);
  }

  $("[data-sheet-close]").addEventListener("click", closeSheet);

  // Панель можно смахнуть вниз
  let dragFrom = 0;
  panel.addEventListener("touchstart", (event) => {
    dragFrom = event.touches[0].clientY;
    panel.classList.add("is-dragging");
  }, { passive: true });
  panel.addEventListener("touchmove", (event) => {
    panel.style.transform = `translateY(${Math.max(event.touches[0].clientY - dragFrom, 0)}px)`;
  }, { passive: true });
  panel.addEventListener("touchend", (event) => {
    panel.classList.remove("is-dragging");
    if (event.changedTouches[0].clientY - dragFrom > 90) {
      haptic();
      closeSheet();
    } else {
      panel.style.transform = "";
    }
  });

  // Карта, которая будет у человека после оплаты: цвет по сроку и новая дата окончания
  function renderPreview(item) {
    const card = $("[data-preview]");
    card.hidden = !item.tier;
    if (!item.tier) return;
    card.classList.toggle("is-silver", item.tier === "silver");
    card.classList.toggle("is-gold", item.tier === "gold");
    $("[data-preview-tier]").textContent = TIERS[item.tier] || "";
    // На карте — на сколько устройств будет подписка (выбирается ниже), а не имя
    const devices = state.quote && state.quote.code === item.code && state.quote.devices;
    $("[data-preview-owner]").textContent = devices ? devicesText(devices.total) : ownerName();
    const sub = subscription();
    const from = Math.max(Date.now(), sub ? new Date(sub.expire_at).getTime() : 0);
    $("[data-preview-until]").textContent = `Активна до ${dateLong(new Date(from + item.days * 86400000))}`;
  }

  const devicesText = (n) => `${n} ${plural(n, "устройство", "устройства", "устройств")}`;

  // Расчёт цены с сервера (/api/quote): строки, итог, выбор устройств и сумма с комиссией каждой
  // платёжки. Тот же расчёт сервер выставит при оплате, поэтому цифры совпадут
  let quoteAsked = 0;
  async function loadQuote(item) {
    const ask = ++quoteAsked;
    try {
      const result = await api("/api/quote", { method: "POST", body: { code: item.code, devices: item.devices ?? null } });
      if (ask !== quoteAsked || state.checkout !== item) return; // пока ждали, нажали ещё раз или закрыли
      state.quote = result;
      if (result.devices) item.devices = result.devices.value;
      renderCheckout();
    } catch (error) {
      if (ask === quoteAsked && state.checkout === item) popup(error.message);
    }
  }

  function changeDevices(step) {
    const item = state.checkout;
    const range = state.quote && state.quote.devices;
    if (!item || !range) return;
    const next = range.value + step;
    if (next < range.min || next > range.max) return;
    haptic("soft");
    item.devices = next;
    // Сразу показываем новое число, цену — когда посчитает сервер
    $("[data-pick-value]").textContent = String(range.total + step);
    range.total += step;
    range.value = next;
    loadQuote(item);
  }
  $("[data-pick-less]").addEventListener("click", () => changeDevices(-1));
  $("[data-pick-more]").addEventListener("click", () => changeDevices(1));

  function renderBill(quote, data) {
    const bill = $("[data-bill]");
    const note = $("[data-bill-note]");
    bill.hidden = !quote;
    note.hidden = !(quote && quote.note);
    if (!quote) return;
    note.textContent = quote.note || "";
    const rows = quote.lines.map((line) => [line.title, `${line.rub < 0 ? "−" : ""}${money(Math.abs(line.rub))}`, ""]);
    rows.push(["Итого", money(quote.rub), "bill__total"]);
    // Комиссию платёжки платит покупатель: показываем, сколько выйдет каждым способом
    for (const [method, name] of [["platega", "Platega"], ["rollypay", "RollyPay"]]) {
      const pay = quote.pay[method];
      if (pay && data.methods[method]) rows.push([`${name}, с комиссией ${rub(pay.fee_kop)}`, rub(pay.total_kop), ""]);
    }
    bill.replaceChildren(...rows.flatMap(([title, value, mark]) => {
      const dt = document.createElement("dt");
      const dd = document.createElement("dd");
      dt.textContent = title;
      dd.textContent = value;
      if (mark) dt.className = dd.className = mark;
      return [dt, dd];
    }));
  }

  function renderCheckout() {
    const item = state.checkout;
    const data = state.tariffs;
    const quote = state.quote && state.quote.code === item.code ? state.quote : null;
    const price = quote ? quote.rub : item.rub;
    renderPreview(item);
    $("[data-checkout-kind]").textContent = item.kind;
    $("[data-checkout-title]").textContent = item.title;
    $("[data-checkout-price]").textContent = money(price);
    const pick = $("[data-pick]");
    const range = quote && quote.devices;
    pick.hidden = !range;
    if (range) {
      $("[data-pick-value]").textContent = String(range.total);
      $("[data-pick-less]").disabled = range.value <= range.min;
      $("[data-pick-more]").disabled = range.value >= range.max;
    }
    renderBill(quote, data);
    const total = (method) => (quote && quote.pay[method] ? rub(quote.pay[method].total_kop) : "…");
    const methods = [];
    // Два способа оплаты, человек выбирает сам: Platega — основной, RollyPay — второй. На кнопке —
    // сколько он заплатит вместе с комиссией платёжки
    if (data.methods.platega) methods.push(["platega", "Platega — основной", total("platega")]);
    if (data.methods.rollypay) methods.push(["rollypay", "RollyPay", total("rollypay")]);
    if (item.balance && data.balance_kop >= price * 100) methods.push(["balance", "С баланса", `есть ${rub(data.balance_kop)}`]);
    if (data.methods.test) methods.push(["test", "Тестовая оплата", "без денег"]);
    // Platega — основной способ: всегда первая и выделена зелёным. Остальные — способ, которым
    // человек платил прошлый раз, первым; если платит впервые, но баланса хватает, то баланс
    const usual = memo.get("method") || "balance";
    const rank = (method) => (method === "platega" ? 2 : method === usual ? 1 : 0);
    methods.sort((a, b) => rank(b[0]) - rank(a[0]));
    $("[data-methods]").replaceChildren(
      ...methods.map(([method, name, hint], index) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = `btn btn--method${index === 0 ? " is-main" : ""}`;
        button.innerHTML = "<b></b><span></span>";
        button.firstChild.textContent = name;
        button.lastChild.textContent = hint;
        // Пока сервер не посчитал цену, платить нельзя: сумма на странице оплаты должна совпасть
        button.disabled = !quote;
        button.addEventListener("click", () => pay(item, method, button));
        return button;
      }),
    );
    $("[data-checkout-hint]").textContent = data.methods.platega || data.methods.rollypay
      ? "Откроется страница оплаты Platega или RollyPay: там выберите способ. Комиссию платёжки платит покупатель, она уже в сумме на кнопке. После оплаты вернитесь сюда, всё зачислится само."
      : "Оплата сейчас недоступна. Попробуйте через пару минут.";
  }

  // Что изменилось после оплаты: срок подписки или баланс
  const paidChanged = (item) => (before, after) => {
    if (item.code.startsWith("topup:")) return after.balance_kop !== before.balance_kop;
    const was = before.subscription ? before.subscription.expire_at : null;
    const now = after.subscription ? after.subscription.expire_at : null;
    return was !== now || (after.subscription && before.subscription && after.subscription.devices_limit !== before.subscription.devices_limit);
  };

  async function paid(item, pending) {
    closeSheet();
    hapticBig();
    const gift = item.code.startsWith("gift:");
    const topup = item.code.startsWith("topup:");
    const device = item.code === "device";
    const before = subscription();
    showMoment({
      title: gift ? "Карта готова" : topup ? "Баланс пополнен" : device ? "Место добавлено" : "Оплата прошла",
      note: pending ? "Зачислим в течение нескольких минут" : gift ? "Отправьте её другу: она на следующем экране" : item.title,
      // После оплаты подписки, но не подарка, пополнения или места
      offerInvite: !gift && !topup && !device,
    });
    if (gift) {
      await afterGift(pending);
      return;
    }
    await refreshHome(pending ? null : paidChanged(item));
    if (pending || topup || device) return;
    const after = subscription();
    showAddedDays(before, after);
    if (after && TIER_RANK[after.tier] > TIER_RANK[before ? before.tier : "green"]) {
      $("[data-moment-ring-box]").hidden = true;
      showUpgrade(before, after);
    }
  }

  // Как в Apple Pay: индикатор на кнопке становится галочкой, и только потом панель уезжает
  async function showPaid(button) {
    button.classList.remove("is-busy");
    button.classList.add("is-done");
    button.disabled = true;
    button.firstChild.textContent = "Готово";
    haptic("success");
    await wait(reduceMotion ? 0 : 750);
  }

  async function pay(item, method, button) {
    const buttons = [...$("[data-methods]").children];
    for (const each of buttons) each.disabled = true;
    button.classList.add("is-busy");
    haptic();
    if (method !== "test") memo.set("method", method);
    try {
      const { code, design, message } = item;
      const devices = item.devices ?? null;
      const result = await api("/api/checkout", { method: "POST", body: { code, method, design, message, devices } });
      if (result.url) {
        // Страница оплаты RollyPay открывается в браузере. Ждём оплату 15 минут: СБП через
        // приложение банка бывает небыстрой
        state.payUntil = Date.now() + 15 * 60 * 1000;
        closeSheet();
        if (web) {
          // На сайте страница оплаты открывается в этой же вкладке: окно, открытое после ответа
          // сервера, Safari блокирует. RollyPay вернёт сюда же, и paidOnReturn покажет итог
          memo.set("pay-return", JSON.stringify({ until: state.payUntil, me: JSON.parse(keepable(state.me)) }));
          location.assign(result.url);
          return;
        }
        openOutside(result.url);
      } else if (result.paid) {
        await showPaid(button);
        await paid(item, result.pending);
      }
    } catch (error) {
      haptic("error");
      await popup(error.message);
    } finally {
      for (const each of buttons) each.disabled = false;
      button.classList.remove("is-busy", "is-done");
    }
  }

  // Вернулись со страницы оплаты: об оплате RollyPay сообщает серверу сам — обновляем главную
  async function afterPay() {
    if (document.visibilityState !== "visible" || Date.now() > state.payUntil) return;
    try {
      const fresh = await api("/api/me");
      const before = state.me;
      state.me = fresh;
      // Оплата пришла, только если зачтённых оплат стало больше. Новое уведомление или
      // подключённое устройство тоже меняют данные, но это не оплата
      if (before && (fresh.paid_count || 0) > (before.paid_count || 0)) await celebratePaid(before, fresh);
    } catch (_) {
      // Попробуем при следующей проверке
    }
  }

  async function celebratePaid(before, fresh) {
    state.payUntil = 0;
    liveStatus();
    toast("Оплата получена");
    await wait(800);
    hideToast();
    hapticBig();
    state.tariffs = null;
    renderHome(before.subscription ? before.subscription.days_left : 0);
    home();
    showMoment({ title: "Оплата получена" });
    showAddedDays(before.subscription, fresh.subscription);
  }

  // Сайт: вернулись со страницы RollyPay. Оплата уже зачтена — сразу «Оплата получена», иначе
  // afterPay ждёт её дальше, как в Telegram
  async function paidOnReturn() {
    let saved = null;
    try {
      saved = JSON.parse(memo.get("pay-return"));
    } catch (_) {
      // Записи нет или она испорчена
    }
    if (!saved || !saved.me) return false;
    memo.set("pay-return", "");
    if (Date.now() > saved.until) return false;
    if ((state.me.paid_count || 0) > (saved.me.paid_count || 0)) {
      await celebratePaid(saved.me, state.me);
      return true;
    }
    state.payUntil = saved.until;
    return false;
  }
  document.addEventListener("visibilitychange", afterPay);
  setInterval(afterPay, 10000);

  // --- Устройства

  // Смахивание строки влево, как в Почте: открывается кнопка, а длинный жест сразу делает действие.
  // Открытой остаётся одна строка
  let openSwipe = null;

  function swipeable(host, body, { label, act, whole = false }) {
    const WIDTH = 104;
    const action = document.createElement("button");
    action.type = "button";
    action.className = "swipe__action";
    action.textContent = label;
    host.classList.add("swipe");
    body.classList.add("swipe__body");
    host.prepend(action);
    let drag = null;
    let opened = false;

    const place = (x) => {
      body.style.transform = x ? `translateX(${x}px)` : "";
    };
    const shut = () => {
      opened = false;
      host.classList.remove("is-open");
      place(0);
      if (openSwipe === shut) openSwipe = null;
    };
    action.addEventListener("click", () => {
      shut();
      act();
    });
    // С клавиатуры и диктором: дошли до кнопки — строка сама отъезжает
    action.addEventListener("focus", () => {
      host.classList.add("is-open");
      place(-WIDTH);
    });
    action.addEventListener("blur", shut);
    host.addEventListener("pointerdown", (event) => {
      if (event.target === action) return;
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false, shift: 0 };
    });
    host.addEventListener("pointermove", (event) => {
      if (!drag || event.pointerId !== drag.id) return;
      const dx = event.clientX - drag.x + (opened ? -WIDTH : 0);
      if (!drag.moved) {
        if (Math.abs(event.clientX - drag.x) < 8) {
          if (Math.abs(event.clientY - drag.y) > 8) drag = null;
          return;
        }
        drag.moved = true;
        host.setPointerCapture(drag.id);
        host.classList.add("is-open");
        body.classList.add("is-dragging");
        if (openSwipe && openSwipe !== shut) openSwipe();
      }
      drag.shift = Math.min(dx, 0);
      place(drag.shift);
    });
    const release = () => {
      if (!drag) return;
      const { moved, shift } = drag;
      drag = null;
      if (!moved) {
        if (opened) shut();
        return;
      }
      host.dataset.spun = "1";
      setTimeout(() => delete host.dataset.spun, 80);
      body.classList.remove("is-dragging");
      if (-shift > host.offsetWidth * 0.62) {
        haptic("medium");
        shut();
        act();
      } else if (-shift > WIDTH / 2) {
        haptic("select");
        opened = true;
        openSwipe = shut;
        place(-WIDTH);
      } else {
        shut();
      }
    };
    host.addEventListener("pointerup", release);
    host.addEventListener("pointercancel", release);
  }

  // Значки устройств: тот же рисунок, что у колокольчика
  const icon = (path) => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
  const DEVICE_ICONS = {
    phone: icon("<rect x=\"7\" y=\"3\" width=\"10\" height=\"18\" rx=\"2.5\"/><path d=\"M11 18h2\"/>"),
    laptop: icon("<rect x=\"5\" y=\"5\" width=\"14\" height=\"10\" rx=\"2\"/><path d=\"M3 19h18\"/>"),
    tv: icon("<rect x=\"3\" y=\"5\" width=\"18\" height=\"12\" rx=\"2\"/><path d=\"M9 20h6\"/>"),
    free: icon("<path d=\"M12 6v12M6 12h12\"/>"),
  };

  function deviceKind(device) {
    const name = `${device.platform || ""} ${device.name}`.toLowerCase();
    if (/tv|tizen|webos/.test(name)) return "tv";
    if (/windows|mac|linux|desktop/.test(name)) return "laptop";
    return "phone";
  }

  function freeSlot() {
    const row = document.createElement("li");
    row.className = "devices__free";
    row.innerHTML = `<i>${DEVICE_ICONS.free}</i><div><b>Свободное место</b><a href="#" class="devices__family">Подключить близкого</a></div><button type="button">Подключить</button>`;
    row.querySelector("button").addEventListener("click", () => go("connect"));
    row.querySelector("a").addEventListener("click", (event) => {
      event.preventDefault();
      shareFamily();
    });
    return row;
  }

  // Близкому уходит страница с понятной установкой. Ссылка подписки одна на всех, поэтому сначала спрашиваем
  async function shareFamily() {
    const sub = await linkedSub();
    if (!sub) return;
    haptic();
    const sure = await ask("Отправить ссылку на вашу подписку? Близкий человек займёт одно из ваших мест. Отправляйте только тому, кому доверяете.", "Отправить");
    if (!sure) return;
    const link = `${location.origin}/happ.html?family=1#${encodeURIComponent(sub.url)}`;
    const text = "Подключаю тебя к ByMeVPN. Открой ссылку и следуй подсказкам:";
    tg.openTelegramLink(`https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(text)}`);
  }

  // Свои названия устройств лежат в облаке Telegram: у нас в базе их нет
  const canCloud = Boolean(tg.CloudStorage) && Boolean(tg.isVersionAtLeast) && tg.isVersionAtLeast("6.9");
  const nameKey = (device) => `device_${device.key.replace(/[^\w-]/g, "")}`;

  function deviceNames(devices) {
    if (!canCloud || !devices.length) return Promise.resolve({});
    return new Promise((resolve) => {
      try {
        tg.CloudStorage.getItems(devices.map(nameKey), (error, values) => resolve(error ? {} : values));
      } catch (_) {
        resolve({});
      }
    });
  }

  // Нажатие на название: строка становится полем ввода, Enter или нажатие мимо сохраняет
  function renameDevice(title, device) {
    const field = document.createElement("input");
    field.className = "devices__name";
    field.value = title.textContent;
    field.maxLength = 30;
    field.setAttribute("aria-label", "Название устройства");
    title.replaceWith(field);
    field.focus();
    field.select();
    let done = false;
    const save = () => {
      if (done) return;
      done = true;
      const name = field.value.trim();
      title.textContent = name || device.name;
      field.replaceWith(title);
      if (name === device.shown) return;
      device.shown = title.textContent;
      haptic("select");
      if (name && name !== device.name) tg.CloudStorage.setItem(nameKey(device), name);
      else tg.CloudStorage.removeItem(nameKey(device));
    };
    field.addEventListener("blur", save);
    field.addEventListener("keydown", (event) => {
      if (event.key === "Enter") field.blur();
    });
  }

  // Устройство само обновляет подписку. Если оно не забирало её больше месяца, им, скорее всего, не пользуются
  const STALE_MS = 30 * 86400000;
  const unseenFor = (device) => (device.seen_at ? Date.now() - new Date(device.seen_at).getTime() : 0);
  const unseenText = (device) => {
    const days = Math.floor(unseenFor(device) / 86400000);
    return `не появлялось ${days} ${plural(days, "день", "дня", "дней")}`;
  };

  // Отвязка: из списка «Устройства» и из меню плитки на главной. Строка исчезает сразу, а при ошибке
  // мягко возвращается
  async function unlinkDevice(device, row = null) {
    if (!(await ask(`Отвязать «${device.shown || device.name}»? Место освободится для нового устройства.`, "Отвязать", true))) return;
    if (row) row.classList.add("is-leaving");
    haptic("success");
    try {
      await api(`/api/devices/${encodeURIComponent(device.key)}/unlink`, { method: "POST" });
    } catch (error) {
      if (row) row.classList.remove("is-leaving");
      await popup(error.message);
      return;
    }
    toast("Устройство отвязано");
    state.devices = (state.devices || []).filter((item) => item.key !== device.key);
    // Устройство уже отвязано: если свежие данные не пришли, просто уменьшаем счётчик сами
    const sub = subscription();
    if (sub && sub.devices) sub.devices -= 1;
    try {
      if (onScreen("devices")) await renderDevices();
      state.me = await api("/api/me");
    } catch (_) {
      // Счётчик уже поправлен, экран обновится при следующем открытии
    }
    renderHome();
    if (onScreen("home")) homeButton();
  }

  async function renderDevices() {
    const box = $("[data-devices-list]");
    if (!box.children.length) box.replaceChildren(...skeletons("row", 2, "li"));
    const [list, data] = await Promise.all([take("/api/devices"), loadTariffs()]);
    state.devices = list.devices; // Для меню плитки на главной
    const names = await deviceNames(list.devices);
    const rename = canCloud && list.devices.length ? " Нажмите на название, чтобы поменять его." : "";
    $("[data-devices-count]").textContent = list.limit
      ? `Подключено ${list.devices.length} из ${list.limit}.${rename}`
      : "Устройства появятся после оформления подписки.";
    const items = list.devices.map((device) => {
      const row = document.createElement("li");
      row.innerHTML = `<div class="devices__row"><i>${DEVICE_ICONS[deviceKind(device)]}</i><div><b></b><small></small></div><button type="button">Отвязать</button></div>`;
      const title = row.querySelector("b");
      const own = names[nameKey(device)];
      device.shown = own || device.name;
      title.textContent = device.shown;
      const small = row.querySelector("small");
      small.textContent = own ? `${device.name}, с ${date(device.added_at)}` : `с ${date(device.added_at)}`;
      if (unseenFor(device) > STALE_MS) {
        const stale = document.createElement("span");
        stale.className = "devices__stale";
        stale.textContent = ` · ${unseenText(device)}`;
        small.append(stale);
      }
      if (canCloud) {
        title.classList.add("is-editable");
        title.addEventListener("click", () => renameDevice(title, device));
        // С клавиатуры: Tab до названия и Enter
        title.tabIndex = 0;
        title.setAttribute("role", "button");
        title.addEventListener("keydown", (event) => {
          if (event.key !== "Enter" && event.key !== " ") return;
          event.preventDefault();
          renameDevice(title, device);
        });
      }
      // Строка исчезает сразу, а при ошибке мягко возвращается
      const unlink = () => unlinkDevice(device, row);
      row.querySelector("button").addEventListener("click", unlink);
      swipeable(row, row.firstChild, { label: "Отвязать", act: unlink });
      device.unlink = unlink;
      return row;
    });
    renderDevicesFull(list);
    if (list.limit && !items.length) {
      const empty = document.createElement("li");
      empty.className = "devices__empty";
      empty.innerHTML = "<img src=\"/img/frog-sleep.webp\" alt=\"\" width=\"860\" height=\"613\"><span class=\"empty\">Пока ни одно устройство не подключено.</span>";
      items.unshift(empty);
    }
    // Свободные места видно сразу: подключить новое устройство можно прямо отсюда
    const sub = subscription();
    if (sub && sub.status === "active") {
      for (let free = list.limit - list.devices.length; free > 0; free -= 1) items.push(freeSlot());
    }
    box.replaceChildren(...items);

    const device = data.devices;
    const buy = $("[data-buy-device]");
    const reason = $("[data-device-reason]");
    buy.hidden = !device.available;
    reason.hidden = device.available || !list.limit || !device.reason;
    if (device.available) {
      buy.textContent = `Добавить место — ${money(device.rub)}`;
      buy.onclick = () =>
        checkout({ code: "device", kind: "Места для устройств", title: "До конца подписки", rub: device.rub, balance: true });
    } else {
      reason.textContent = device.reason || "";
    }
    $("[data-reset-link]").hidden = !list.limit;
  }

  // Мест нет: подсказываем, что освободить. Кандидат — то, что дольше всех не появлялось
  function renderDevicesFull(list) {
    const box = $("[data-devices-full]");
    box.hidden = !list.limit || list.devices.length < list.limit;
    if (box.hidden) return;
    const [stale] = list.devices.filter((device) => unseenFor(device) > STALE_MS).sort((a, b) => unseenFor(b) - unseenFor(a));
    box.querySelector("p").textContent = stale
      ? `«${stale.shown}» ${unseenText(stale)}: скорее всего, им больше не пользуются. Отвяжите его, и место освободится.`
      : "Чтобы подключить новое устройство, отвяжите то, которым больше не пользуетесь, или добавьте место.";
    const action = box.querySelector("button");
    action.hidden = !stale;
    if (!stale) return;
    action.textContent = `Отвязать «${stale.shown}»`;
    action.onclick = stale.unlink;
  }

  $("[data-reset-link]").addEventListener("click", async () => {
    haptic("warning");
    const sure = await ask(
      "Сбросить ссылку подписки? Старая перестанет работать, все устройства отвяжутся — подписку нужно будет заново добавить в приложение.",
      "Сбросить ссылку", true,
    );
    if (!sure) return;
    try {
      await api("/api/link/reset", { method: "POST" });
      state.qr = null;
      $("[data-pass]").classList.remove("is-flipped");
      haptic("success");
      toast("Ссылка сброшена. Добавьте подписку в приложение заново");
      await refreshHome();
      go("connect");
    } catch (error) {
      await popup(error.message);
    }
  });

  // --- Пригласить друга

  // Реферальный розыгрыш: билеты за оплаты друзей (bot/services/giveaway.py)
  const stars = (n) => `${n.toLocaleString("ru-RU")} ⭐`;
  const ticketsWord = (n) => plural(n, "билет", "билета", "билетов");

  function renderRaffle(raffle) {
    const box = $("[data-raffle]");
    box.hidden = !raffle;
    if (!raffle) return;
    const total = raffle.prizes.reduce((sum, p) => sum + p, 0);
    const now = Date.now();
    const starts = new Date(raffle.starts_at).getTime();
    const ends = new Date(raffle.ends_at).getTime();
    let when;
    if (raffle.status === "drawn") when = "Розыгрыш завершён";
    else if (raffle.status === "frozen") when = "Список билетов зафиксирован";
    else if (now < starts) when = `Начнётся ${dateTime(raffle.starts_at)}`;
    else if (now < ends) {
      const days = Math.ceil((ends - now) / 86400000);
      when = days > 1 ? `Ещё ${days} ${plural(days, "день", "дня", "дней")} · до ${dateTime(raffle.ends_at)}` : `Последний день · до ${dateTime(raffle.ends_at)}`;
    } else when = "Приём билетов закончен, скоро жеребьёвка";
    $("[data-raffle-when]").textContent = when;
    $("[data-raffle-title]").textContent = `Розыгрыш ${stars(total)} за друзей`;
    $("[data-raffle-prizes]").replaceChildren(
      ...raffle.prizes.map((prize, i) => {
        const li = document.createElement("li");
        const b = document.createElement("b");
        b.textContent = stars(prize);
        const span = document.createElement("span");
        span.textContent = `${i + 1} место`;
        li.append(b, span);
        return li;
      }),
    );
    $("[data-raffle-mine]").textContent = String(raffle.mine);
    $("[data-raffle-mine-word]").textContent = `${ticketsWord(raffle.mine)} у вас`;

    // После фиксации: свой номер в опубликованном списке и время жеребьёвки
    const status = $("[data-raffle-status]");
    status.hidden = raffle.status === "active";
    if (raffle.status !== "active") {
      const mine = raffle.code
        ? `Ваш номер участника <b>${raffle.code}</b>, <span>билеты №${raffle.range[0]}${raffle.range[1] > raffle.range[0] ? `–${raffle.range[1]}` : ""}</span>. `
        : "";
      status.innerHTML = raffle.status === "frozen"
        ? `${mine}Жеребьёвка ${dateTime(raffle.draw_at)}: победителей выберет публичное случайное число drand.`
        : mine;
      status.hidden = !status.innerHTML;
    }
    const winners = $("[data-raffle-winners]");
    winners.hidden = raffle.winners.length === 0;
    winners.replaceChildren(
      ...raffle.winners.map((w) => {
        const li = document.createElement("li");
        li.classList.toggle("is-me", w.me);
        li.textContent = `${w.place} место · ${w.code}${w.me ? " · это вы" : ""}`;
        const prize = document.createElement("span");
        prize.textContent = stars(w.stars);
        li.append(prize);
        return li;
      }),
    );

    const [m1, m3, m6, m12] = raffle.tickets;
    $("[data-raffle-rules]").replaceChildren(
      ...[
        `Друг приходит по вашей ссылке в даты розыгрыша и оплачивает подписку: 1 месяц — ${m1} билет, 3 месяца — ${m3}, 6 — ${m6}, 12 — ${m12}.`,
        "Билеты дают оплаты картой или СБП. Оплата с баланса, промокодом или подарком билетов не даёт.",
        "Друг должен подключить VPN на своём устройстве. Несколько аккаунтов с одного телефона билетов не дают.",
        "У вас самого должна быть активная подписка, когда фиксируется список.",
        "Если оплату вернули, её билеты сгорают.",
        "Перед жеребьёвкой публикуем список билетов и его отпечаток SHA-256. Победителей выбирает публичное случайное число drand на объявленное время — проверить результат может любой.",
        "Один человек — один приз. Звёзды отправляем на ваш @ник в Telegram.",
        "50% с первой оплаты друга начисляются на баланс как обычно.",
      ].map((text) => {
        const li = document.createElement("li");
        li.textContent = text;
        return li;
      }),
    );
  }

  async function renderInvite() {
    const box = $("[data-invite-link]");
    if (!box.textContent) box.replaceChildren(...skeletons("link", 1));
    const data = await api("/api/partner");
    const hold = `${data.hold_days} ${plural(data.hold_days, "день", "дня", "дней")}`;
    const minStars = `${data.min_stars} ${plural(data.min_stars, "звезды", "звёзд", "звёзд")}`;
    $("[data-invite-note]").textContent = `Друг подключается по вашей ссылке, а вам на баланс — ${data.percent}% с его первой оплаты.`;
    box.textContent = data.link;
    // Пока никто не пришёл, вместо нулей показываем первый шаг
    $("[data-invite-start]").hidden = data.invited > 0;
    $("[data-invite-facts]").hidden = data.invited === 0;
    $("[data-invite-reward]").textContent = `Вам ${data.percent}% с его первой оплаты`;
    $("[data-invite-reward-note]").textContent = `Бонус станет доступен через ${hold}. Им можно оплатить подписку или вывести в звёздах Telegram от ${minStars}.`;
    $("[data-withdraw-note]").hidden = data.invited === 0;
    $("[data-invited]").textContent = String(data.invited);
    $("[data-paying]").textContent = String(data.paying);
    // Сколько примерно выйдет звёзд при выводе (по сегодняшнему курсу, вниз до целой)
    $("[data-earned]").textContent = data.partner_stars > 0 ? `${rub(data.partner_kop)} ≈ ${data.partner_stars} ⭐` : rub(data.partner_kop);
    $("[data-hold]").textContent = rub(data.hold_kop);
    // Партнёрский промокод, если его выдал администратор
    const promos = data.promos || [];
    $("[data-partner-promos]").hidden = promos.length === 0;
    $("[data-partner-promos]").textContent = promos
      .map((p) =>
        `Ваш промокод ${p.code}: ` +
        (p.discount ? `другу скидка ${p.discount}%, ` : "") +
        `вам ${p.first}% с первой оплаты друга` +
        (p.renew ? ` и ${p.renew}% с его оплат в течение года.` : "."),
      )
      .join(" ");
    $("[data-withdraw-note]").textContent =
      `Бонус становится доступен через ${hold} после оплаты друга. ` +
      `Им можно оплатить подписку, а вывести в звёздах Telegram от ${minStars} — в боте, раздел «Заработать».`;
    // Сколько осталось до вывода: полоска заполняется партнёрскими рублями
    const share = Math.min(data.partner_kop / data.min_withdraw_kop, 1);
    const short = data.invited > 0 && share < 1;
    $("[data-withdraw-progress]").hidden = !short;
    $("[data-withdraw-left]").hidden = !short;
    $("[data-withdraw-left]").textContent = `${rub(data.partner_kop)} из ${rub(data.min_withdraw_kop)} до вывода`;
    setTimeout(() => ($("[data-withdraw-bar]").style.transform = `scaleX(${share})`), 80);

    renderRaffle(data.giveaway);

    const send = () => shareInvite(data.link);
    $("[data-share]").onclick = () => {
      haptic();
      send();
    };
    $("[data-copy-invite]").onclick = (event) => copyText(data.link, event.currentTarget);
    $("[data-invite-qr]").hidden = true;
    $("[data-invite-actions]").hidden = canPair;
    if (canPair && onScreen("invite")) {
      mainButton("Поделиться", send, false);
      secondButton("Скопировать", async () => {
        await copyQuiet(data.link);
        toast("Ссылка скопирована");
      });
    }
  }

  // Друг получает картинку с лягушкой и кнопку, а не голую ссылку
  function inviteByLink(link) {
    const text = "Попробуй ByMeVPN: первые три дня бесплатно.";
    tg.openTelegramLink(`https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(text)}`);
  }

  async function shareInvite(link) {
    const prepared = canShare ? await api("/api/invite/share", { method: "POST" }).catch(() => null) : null;
    if (prepared) sharePrepared(prepared.id, "Приглашение отправлено", () => inviteByLink(link));
    else inviteByLink(link);
  }

  $("[data-invite-qr-show]").addEventListener("click", async () => {
    const box = $("[data-invite-qr]");
    if (!box.hidden) {
      box.hidden = true;
      return;
    }
    haptic();
    try {
      state.inviteQr = state.inviteQr || (await (await api("/api/invite/qr", { raw: true })).text());
      $("[data-invite-qr-img]").innerHTML = state.inviteQr;
      box.hidden = false;
    } catch (error) {
      await popup(error.message);
    }
  });

  // --- Как это работает: для того, у кого ещё нет подписки

  async function renderHow() {
    const month = money(state.me.month_rub);
    $("[data-how-price]").textContent = state.me.trial_available ? `Первые три дня бесплатно: Финляндия и строка для мобильного интернета. Все страны — от ${month} в месяц.` : `От ${month} в месяц.`;
  }

  // --- История покупок

  async function renderPurchases() {
    const box = $("[data-purchases]");
    if (!box.children.length) box.replaceChildren(...skeletons("notice", 3, "li"));
    const { items } = await api("/api/payments");
    box.replaceChildren(
      ...items.map((item) => {
        const row = document.createElement("li");
        row.className = item.refunded ? "is-refunded" : "";
        row.innerHTML = "<button type=\"button\"><span><b></b><small></small></span><strong></strong></button>";
        row.querySelector("b").textContent = item.title;
        row.querySelector("small").textContent = `Чек №${item.id} · ${date(item.created_at)}${item.refunded ? "\nВозвращён" : ""}`;
        row.querySelector("strong").textContent = item.amount;
        row.firstChild.addEventListener("click", () => openReceipt(item));
        return row;
      }),
    );
    $("[data-purchases-empty]").hidden = items.length > 0;
  }

  // Чек: выезжает снизу бумажной полоской
  const receipt = $("[data-receipt]");

  function openReceipt(item) {
    haptic("soft");
    state.receipt = true;
    $("[data-receipt-number]").textContent = `Чек №${item.id}`;
    $("[data-receipt-title]").textContent = item.title;
    $("[data-receipt-date]").textContent = dateTime(item.created_at);
    $("[data-receipt-method]").textContent = item.method;
    $("[data-receipt-amount]").textContent = item.amount;
    const stamp = $("[data-receipt-stamp]");
    stamp.textContent = item.refunded ? "Возвращён" : "Оплачено";
    stamp.classList.toggle("is-refunded", item.refunded);
    receipt.hidden = false;
    void receipt.offsetWidth;
    receipt.classList.add("is-open");
  }

  function closeReceipt() {
    state.receipt = false;
    receipt.classList.remove("is-open");
    setTimeout(() => {
      if (!state.receipt) receipt.hidden = true;
    }, 320);
  }
  $("[data-receipt-close]").addEventListener("click", closeReceipt);

  // --- Уведомления

  // Картинка записи и экран, который она открывает. Без экрана запись просто сообщает
  const NOTICE_KINDS = {
    paid: ["jump", "purchases"],
    gift: ["play-still", "gift"],
    bonus: ["pipe", "invite"],
    expiring: ["shrug", "pay"],
    expired: ["shrug", "pay"],
    device: ["wave", "devices"],
    connected: ["jump", null],
    help: ["cable", "connect"],
    help2: ["cable", "connect"],
    second_device: ["wave", "connect"],
    winback: ["shrug", "pay"],
    refund: ["cable", null],
    news: ["wave", null],
  };

  function setUnread(count) {
    const badge = $("[data-bell-count]");
    badge.hidden = !count;
    badge.textContent = count > 9 ? "9+" : String(count);
    // Экранный диктор читает и число непрочитанных, а не только «Уведомления»
    $(".bell").setAttribute("aria-label", count ? `Уведомления, новых: ${count}` : "Уведомления");
  }

  function ringBell() {
    const bell = $(".bell");
    bell.classList.remove("is-ringing");
    void bell.offsetWidth; // Чтобы анимация началась заново
    bell.classList.add("is-ringing");
    haptic("light");
  }

  function noticeDay(value) {
    const midnight = (day) => new Date(day.getFullYear(), day.getMonth(), day.getDate()).getTime();
    const days = Math.round((midnight(new Date()) - midnight(value)) / 86400000);
    if (days === 0) return "Сегодня";
    if (days === 1) return "Вчера";
    return new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long" }).format(value);
  }

  function noticeRow(item) {
    const [frog, view] = NOTICE_KINDS[item.kind] || ["wave", null];
    const row = document.createElement(view ? "button" : "div");
    row.className = item.read ? "notice" : "notice is-new";
    const holder = document.createElement("div");
    if (view) {
      row.type = "button";
      row.addEventListener("click", () => {
        if (!holder.dataset.spun) go(view);
      });
    }
    row.innerHTML = "<img alt=\"\" width=\"44\" height=\"44\"><div><b></b><span></span></div><time></time>";
    row.querySelector("img").src = `/img/frog-${frog}-s.webp`;
    row.querySelector("b").textContent = item.title;
    row.querySelector("span").textContent = item.text;
    row.querySelector("time").textContent = new Intl.DateTimeFormat("ru-RU", { hour: "2-digit", minute: "2-digit" }).format(new Date(item.created_at));
    holder.append(row);
    swipeable(holder, row, {
      label: "Убрать",
      act: () => {
        holder.classList.add("is-gone");
        setTimeout(() => {
          // Список могли перерисовать за эти 320 мс (новая запись, вернулась связь): строки уже нет
          if (holder.isConnected) {
            const day = holder.previousElementSibling;
            const next = holder.nextElementSibling;
            holder.remove();
            if (day && day.matches(".notices-day") && (!next || next.matches(".notices-day"))) day.remove(); // Записей за этот день не осталось
          }
          $("[data-notices-empty]").hidden = $("[data-notices]").children.length > 0;
        }, 320);
        api(`/api/notifications/${item.id}/hide`, { method: "POST" }).catch(() => {});
      },
    });
    return holder;
  }

  function renderNoticeList(items) {
    const nodes = [];
    let shownDay = null;
    for (const item of items) {
      const day = noticeDay(new Date(item.created_at));
      if (day !== shownDay) {
        const heading = document.createElement("h2");
        heading.className = "notices-day";
        heading.textContent = day;
        nodes.push(heading);
        shownDay = day;
      }
      nodes.push(noticeRow(item));
    }
    $("[data-notices]").replaceChildren(...nodes);
    $("[data-notices-empty]").hidden = items.length > 0;
  }

  // Открытый экран отмечает записи прочитанными. Новые выделены, пока экран на виду
  async function renderNotices() {
    const box = $("[data-notices]");
    if (!box.children.length) box.replaceChildren(...skeletons("notice", 3));
    const data = await api("/api/notifications");
    renderNoticeList(data.items);
    if (data.items.length) state.lastNotice = Math.max(state.lastNotice, data.items[0].id);
    if (data.unread) {
      setUnread(0);
      state.me.unread = 0;
      api("/api/notifications/read", { method: "POST" }).catch(() => {});
    }
  }

  // Новая запись, пока приложение открыто: капсула сверху и качнувшийся колокольчик.
  // quiet — только обновить счётчик: при запуске и после собственных действий человека
  async function watchNotices(quiet = false) {
    if (!quiet && (document.visibilityState !== "visible" || state.moment || state.checkout)) return;
    let data;
    try {
      data = await api("/api/notifications");
    } catch (_) {
      return; // Проверим в следующий раз
    }
    const newest = data.items[0];
    const isNew = newest && newest.id > state.lastNotice;
    if (isNew) state.lastNotice = newest.id;
    if (stack[stack.length - 1] === "notices") {
      if (isNew) await renderNotices();
      return;
    }
    setUnread(data.unread);
    if (isNew && !quiet) {
      ringBell();
      toast(newest.title, { action: () => go("notices") });
    }
  }
  setInterval(watchNotices, 30000);

  // --- Помощь

  for (const button of document.querySelectorAll("[data-support]")) {
    button.addEventListener("click", () => {
      haptic();
      tg.openTelegramLink("https://t.me/ByMeVPNSupportBot");
    });
  }
  // --- Настройки

  const REMINDER_NOTES = {
    all: "За 3 дня и за день до конца подписки бот пришлёт сообщение с кнопкой «Продлить».",
    "1d": "Бот напомнит один раз, за день до конца подписки.",
    off: "В чат напоминания не придут. Срок всегда виден на карте, а запись появится в уведомлениях приложения.",
  };

  // Как называется пояс этого телефона: «GMT+7». Старые браузеры этого не умеют — тогда считаем сами
  function zoneName() {
    try {
      const part = new Intl.DateTimeFormat("ru-RU", { timeZoneName: "shortOffset" }).formatToParts(new Date()).find((p) => p.type === "timeZoneName");
      if (part) return part.value;
    } catch (_) {
      // Ниже посчитаем сами
    }
    const offset = -new Date().getTimezoneOffset();
    const hours = Math.trunc(Math.abs(offset) / 60);
    const minutes = Math.abs(offset) % 60;
    return `GMT${offset < 0 ? "−" : "+"}${hours}${minutes ? `:${String(minutes).padStart(2, "0")}` : ""}`;
  }

  function renderSettings() {
    const mode = (state.me && state.me.settings && state.me.settings.reminders) || "all";
    for (const row of document.querySelectorAll("[data-reminders-mode]")) {
      const on = row.dataset.remindersMode === mode;
      row.classList.toggle("is-on", on);
      row.setAttribute("aria-checked", String(on));
    }
    $("[data-reminders-note]").textContent = REMINDER_NOTES[mode];
    $("[data-haptics]").setAttribute("aria-checked", String(hapticsOn));
    $("[data-clock-note]").textContent = `Время в сообщениях бота — по часам этого телефона, ${zoneName()}.`;
    const me = state.me || {};
    // Без Telegram бот не пишет — напоминания и время в его сообщениях не к чему
    for (const el of document.querySelectorAll("[data-telegram-only]")) el.hidden = me.telegram === false;
    // Почта и пароль — и на сайте, и в Telegram: если Telegram станет недоступен,
    // в тот же аккаунт можно войти на сайте по почте и паролю
    $("[data-email-box]").hidden = false;
    $("[data-email-current]").textContent = !me.email
      ? `Добавьте почту и пароль — тогда войдёте на сайте ${SITE_HOST}, даже если Telegram недоступен.`
      : me.telegram === false
        ? `Вы входите по почте ${me.email}. Чтобы сменить её, введите новую.`
        : `Входите на сайте ${SITE_HOST} по почте ${me.email} или через Telegram. Чтобы сменить почту, введите новую.`;
    const passForm = $("[data-pass-form]");
    passForm.hidden = !me.email;
    passForm.elements.old.hidden = !me.password;
    passForm.elements.new.placeholder = me.password ? "Новый пароль" : "Придумайте пароль";
    $("[data-pass-btn]").textContent = me.password ? "Сменить" : "Сохранить";
    const passNote = $("[data-pass-note]");
    passNote.hidden = !me.email;
    passNote.textContent = me.password
      ? "Пароль задан. Чтобы сменить его, введите текущий и новый."
      : "Пароля пока нет. Не короче 8 знаков.";
  }

  // Пароль к почте (/api/password): без него на сайте можно войти только через «Забыли пароль?»
  const passForm = $("[data-pass-form]");
  passForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const fields = passForm.elements;
    if (!fields.new.value) return;
    const button = $("[data-pass-btn]");
    busy(button, true);
    try {
      await api("/api/password", { method: "POST", body: { old: fields.old.value, new: fields.new.value } });
      state.me.password = true;
      fields.old.value = "";
      fields.new.value = "";
      haptic("success");
      toast("Пароль сохранён");
      renderSettings();
    } catch (error) {
      haptic("error");
      await popup(error.message);
    } finally {
      busy(button, false);
    }
  });

  // Итог объединения с аккаунтом по почте (bot/services/merge.py) — в окне подтверждения
  function mergeText(m) {
    const lines = [`У почты ${m.email} уже есть свой аккаунт ByMeVPN. Объединим его с этим:`];
    if (m.days) lines.push(`• подписка: ${m.days} ${plural(m.days, "день", "дня", "дней")} — дни сложатся`);
    if (m.balance_kop) lines.push(`• баланс: ${rub(m.balance_kop).replace(" ₽", "\u00a0₽")}`);
    if (m.replaced_email) lines.push(`• входить по почте ${m.email} вместо ${m.replaced_email}`);
    if (m.relink) lines.push("• подписка станет одна: устройства, подключённые ко второй, нужно будет подключить заново");
    lines.push("Отменить объединение нельзя.");
    return lines.join("\n");
  }

  // Привязать почту к аккаунту или сменить её (/api/email/*): код приходит на новый адрес
  const linkForm = $("[data-email-link-form]");
  const confirmForm = $("[data-email-confirm-form]");
  let linkAddress = "";
  linkForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const email = linkForm.elements.email.value.trim();
    if (!email) return;
    const button = linkForm.querySelector("button");
    busy(button, true);
    try {
      await api("/api/email/code", { method: "POST", body: { email } });
      linkAddress = email;
      confirmForm.hidden = false;
      confirmForm.elements.code.value = "";
      confirmForm.elements.code.focus();
      toast(`Код отправлен на ${email}`);
    } catch (error) {
      haptic("error");
      await popup(error.message);
    } finally {
      busy(button, false);
    }
  });
  confirmForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const code = confirmForm.elements.code.value.replace(/\D/g, "");
    if (code.length !== 6) return;
    const button = confirmForm.querySelector("button");
    busy(button, true);
    try {
      let saved = await api("/api/email/confirm", { method: "POST", body: { email: linkAddress, code } });
      if (saved.merge) {
        // У почты свой аккаунт (регистрировались на сайте): итог и «Объединить»
        confirmForm.hidden = true;
        if (!(await ask(mergeText(saved.merge), "Объединить", true))) return;
        saved = await api("/api/email/merge", { method: "POST", body: { email: linkAddress } });
        state.me = await api("/api/me");
        toast("Аккаунты объединены");
      }
      state.me.email = saved.email;
      linkForm.elements.email.value = "";
      confirmForm.hidden = true;
      haptic("success");
      toast("Почта сохранена");
      renderSettings();
    } catch (error) {
      haptic("error");
      await popup(error.message);
    } finally {
      busy(button, false);
    }
  });

  // Выбор отмечается сразу, а если сервер не ответил, галочка возвращается на место
  // Быстрые нажатия подряд: в силе последний выбор. Ответ на прошлое нажатие (успех или ошибка)
  // галочку уже не двигает. saved — что точно сохранено на сервере, к нему откатываемся при ошибке
  let reminderChoice = 0;
  let savedReminders = null;
  for (const row of document.querySelectorAll("[data-reminders-mode]")) {
    row.addEventListener("click", async () => {
      const settings = state.me && state.me.settings;
      const mode = row.dataset.remindersMode;
      if (!settings || settings.reminders === mode) return;
      if (savedReminders === null) savedReminders = settings.reminders;
      const choice = ++reminderChoice;
      haptic("select");
      settings.reminders = mode;
      renderSettings();
      try {
        await api("/api/settings", { method: "POST", body: { reminders: mode } });
        if (choice !== reminderChoice) return;
        savedReminders = null;
        memo.set(meKey, keepable(state.me));
      } catch (error) {
        if (choice !== reminderChoice) return;
        settings.reminders = savedReminders;
        savedReminders = null;
        renderSettings();
        await popup(error.message);
      }
    });
  }

  // Отклика при касании в браузере нет
  if (web) $("[data-haptics]").parentElement.hidden = true;
  $("[data-haptics]").addEventListener("click", () => {
    hapticsOn = !hapticsOn;
    memo.set("haptics", hapticsOn ? "on" : "off");
    haptic("select"); // Включили — сразу чувствуется
    renderSettings();
  });

  // Пункт «Настройки» в меню Telegram (три точки сверху)
  try {
    tg.SettingsButton.onClick(() => {
      if (stack[stack.length - 1] !== "settings") go("settings");
    });
    tg.SettingsButton.show();
  } catch (_) {
    // Этот Telegram так не умеет
  }

  // «Не работает?»: приложение само проверяет подписку, устройства и серверы. Строки загораются по очереди,
  // а внизу один конкретный совет: человеку не нужно читать весь раздел помощи
  async function renderDoctor() {
    const box = $("[data-checks]");
    const advice = $("[data-advice]");
    box.replaceChildren();
    advice.hidden = true;
    await loaded;
    state.me = await api("/api/me").catch(() => state.me);
    let problem = null;

    const check = async (title, run) => {
      const row = document.createElement("li");
      row.innerHTML = "<i></i><div><b></b><span>Проверяем…</span></div>";
      row.querySelector("b").textContent = title;
      box.append(row);
      const [result] = await Promise.all([run(), wait(reduceMotion ? 0 : 560)]);
      row.classList.add(result.advice ? "is-warn" : "is-ok");
      row.querySelector("span").textContent = result.text;
      haptic(result.advice ? "warning" : "select");
      if (result.advice && !problem) problem = result.advice;
    };

    await check("Подписка", async () => {
      const sub = subscription();
      if (!sub) return { text: "Пока нет", advice: ["Подписки пока нет", "Включите её, и всё заработает.", "Оформить", "pay"] };
      if (sub.status !== "active") return { text: "Закончилась", advice: ["Подписка закончилась", "Устройства и настройки сохранены: после оплаты всё заработает само.", "Продлить", "pay"] };
      return { text: `Активна до ${dateTime(sub.expire_at)}` };
    });
    await check("Устройства", async () => {
      const sub = subscription();
      if (!sub) return { text: "Нет подписки" };
      if (!sub.devices) return { text: "Ни одного", advice: ["Устройство не подключено", "Установите приложение и добавьте подписку одной кнопкой.", "Подключить", "connect"] };
      if (sub.devices_limit && sub.devices >= sub.devices_limit) {
        return { text: `${sub.devices} из ${sub.devices_limit}, все места заняты`, advice: ["Все места заняты", "Новое устройство не подключится, пока не отвяжете одно из старых.", "Устройства", "devices"] };
      }
      return { text: `${sub.devices} из ${sub.devices_limit}` };
    });
    await check("Серверы", async () => {
      const servers = await api("/api/status").catch(() => null);
      if (!servers) return { text: "Не удалось узнать" };
      if (!servers.total) return { text: "Скоро появятся", advice: ["Серверы скоро появятся", "Как только они заработают, всё подключится само."] };
      if (!servers.online) return { text: "На обслуживании", advice: ["Серверы на обслуживании", "Обычно это ненадолго. Попробуйте через несколько минут."] };
      return { text: servers.online < servers.total ? `Работают ${servers.online} из ${servers.total}` : "Работают" };
    });

    const [title, text, label, view] = problem || ["С нашей стороны всё в порядке", "Обновите подписку в приложении: потяните список серверов вниз. Затем выберите другой сервер."];
    $("[data-advice-title]").textContent = title;
    $("[data-advice-text]").textContent = text;
    const action = $("[data-advice-do]");
    action.hidden = !label;
    action.textContent = label || "";
    action.onclick = view ? () => go(view) : null;
    advice.hidden = false;
    haptic(problem ? "warning" : "success");
  }
  // Вопросы раскрываются плавно. Браузер этого не умеет, поэтому высоту анимирует скрипт
  for (const item of document.querySelectorAll(".qa")) {
    const [question, answer] = item.children;
    question.addEventListener("click", (event) => {
      event.preventDefault();
      haptic("select");
      if (reduceMotion || !answer.animate) {
        item.open = !item.open;
        return;
      }
      const opening = !item.open;
      for (const running of answer.getAnimations()) running.cancel();
      item.open = true;
      const height = `${answer.offsetHeight}px`;
      const motion = answer.animate(
        { height: opening ? ["0px", height] : [height, "0px"], opacity: opening ? [0, 1] : [1, 0] },
        { duration: 280, easing: "cubic-bezier(.2, .8, .2, 1)" },
      );
      if (!opening) motion.onfinish = () => (item.open = false);
    });
  }

  // --- Поиск по помощи: вопросы, экраны приложения и поддержка. Ищет по началу слов, без окончаний:
  // «телевизоры» находит «телевизор»

  const HELP_ACTIONS = [
    ["tv", "Подключить телевизор", "телевизор тв tv телек приставка android tv apple tv"],
    ["connect", "Подключить устройство", "подключить установить приложение happ incy айфон iphone ios ipad андроид android телефон компьютер mac macos windows qr"],
    ["devices", "Устройства и места", "устройство место отвязать лимит заняты сбросить ссылка"],
    ["doctor", "Не работает? Проверим", "не работает ошибка не подключается медленно проблема сервер"],
    ["pay", "Продлить подписку", "продлить оплатить оплата купить цена стоимость тариф срок подписка"],
    ["topup", "Пополнить баланс", "баланс пополнить деньги"],
    ["gift", "Подарить подписку", "подарок подарить карта другу открытка"],
    ["invite", "Пригласить друга", "пригласить друг бонус партнёр реферал заработать"],
    ["purchases", "Покупки и чеки", "чек покупки история квитанция оплата"],
    ["notices", "Уведомления", "уведомления колокольчик новости"],
    ["settings", "Настройки", "настройки напоминания вибрация отклик время часовой пояс"],
    ["how", "Как это работает", "как работает что это"],
  ];
  const normal = (text) => text.toLowerCase().replace(/ё/g, "е");
  // Основа слова без окончания: для коротких слов — само слово
  const stems = (query) => (normal(query).match(/[a-zа-я0-9]+/g) || []).map((word) => (word.length > 4 ? word.slice(0, -2) : word));
  // Совпадение — с начала слова: «тв» находит телевизор, но не «отвязать»
  const matches = (text, parts) => {
    const words = normal(text).match(/[a-zа-я0-9]+/g) || [];
    return parts.every((part) => words.some((word) => word.startsWith(part)));
  };

  // Найденные слова подсвечиваются. Текст вставляется как текст, не как разметка
  function highlighted(tag, text, parts) {
    const el = document.createElement(tag);
    const pattern = new RegExp(`(^|[^a-zа-я0-9])(${parts.join("|")})`, "g");
    let at = 0;
    for (const found of normal(text).matchAll(pattern)) {
      const start = found.index + found[1].length;
      el.append(text.slice(at, start));
      const mark = document.createElement("mark");
      mark.textContent = text.slice(start, start + found[2].length);
      el.append(mark);
      at = start + found[2].length;
    }
    el.append(text.slice(at));
    return el;
  }

  function searchHelp(query) {
    const parts = stems(query);
    $("[data-help-all]").hidden = Boolean(parts.length);
    $("[data-help-found]").hidden = !parts.length;
    if (!parts.length) return;
    const actions = HELP_ACTIONS.filter(([, title, words]) => matches(`${title} ${words}`, parts)).slice(0, 4);
    const answers = [...document.querySelectorAll("[data-help-all] .qa")].filter((qa) =>
      matches(`${qa.textContent} ${qa.dataset.words || ""}`, parts));
    const actionBox = $("[data-help-actions]");
    actionBox.hidden = !actions.length;
    actionBox.replaceChildren(...actions.map(([view, title]) => {
      // Строка — флекс-контейнер: подсветка внутри отдельного span, иначе части слова разъедутся
      const row = document.createElement("button");
      row.type = "button";
      row.className = "group__row";
      row.append(highlighted("span", title, parts));
      row.addEventListener("click", () => go(view));
      return row;
    }));
    const answerBox = $("[data-help-answers]");
    answerBox.hidden = !answers.length;
    answerBox.replaceChildren(...answers.map((qa) => {
      const item = document.createElement("div");
      item.className = "help-answer";
      item.append(highlighted("b", qa.querySelector("summary").textContent, parts), highlighted("p", qa.querySelector("p").textContent, parts));
      return item;
    }));
    const nothing = !actions.length && !answers.length;
    $("[data-help-nothing]").hidden = !nothing;
    $("[data-help-more]").hidden = nothing;
  }
  const helpSearch = $("[data-help-search]");
  let helpTimer = null;
  helpSearch.addEventListener("input", () => {
    clearTimeout(helpTimer);
    helpTimer = setTimeout(() => searchHelp(helpSearch.value), 80);
  });
  helpSearch.addEventListener("keydown", (event) => {
    if (event.key === "Enter") helpSearch.blur(); // Клавиатура прячется, результаты остаются
  });

  // Цены и документы лежат на сайте: открываем его в браузере, не закрывая приложение
  for (const link of document.querySelectorAll("[data-outside]")) {
    link.addEventListener("click", (event) => {
      event.preventDefault();
      haptic();
      openOutside(link.href);
    });
  }

  const LOADERS = {
    connect: async () => renderConnect(),
    pay: renderPlans,
    topup: renderAmounts,
    devices: renderDevices,
    settings: async () => renderSettings(),
    gift: renderGift,
    giftopen: renderOpen,
    invite: renderInvite,
    notices: renderNotices,
    how: renderHow,
    purchases: renderPurchases,
    doctor: renderDoctor,
  };

  // Связь пропала: капсула держится, пока интернета нет. Вернулась — экран обновляется сам
  window.addEventListener("offline", () => toast("Нет интернета", { sticky: true }));
  window.addEventListener("online", () => {
    toast("Связь вернулась");
    if (!state.me) {
      loadHome();
      return;
    }
    if (state.stale) {
      refreshHome(null, true);
      state.stale = false;
      return;
    }
    // Экран подарка заново не рисуем: открытая карта с наполовину стёртым слоем начиналась бы сначала
    const view = stack[stack.length - 1];
    const load = view !== "giftopen" && LOADERS[view];
    if (load) load().catch(() => {});
  });

  // Потянуть главную вниз, чтобы обновить: кольцо заполняется вслед за пальцем, на пороге щелчок
  const PULL_PX = 90;
  const pullBox = $("[data-pull]");
  let pulling = null;

  const pullShow = (share) => {
    pullBox.style.setProperty("--pull", share.toFixed(3));
    pullBox.classList.toggle("is-on", share > 0);
  };

  document.addEventListener("touchstart", (event) => {
    // В браузере у страницы своё «потянуть, чтобы обновить» — второе не нужно
    const free = !web && stack.length === 1 && !state.moment && !state.checkout && peek.hidden && !pullBox.classList.contains("is-loading");
    pulling = free && window.scrollY <= 0 ? { x: event.touches[0].clientX, y: event.touches[0].clientY, armed: false } : null;
  }, { passive: true });
  document.addEventListener("touchmove", (event) => {
    if (!pulling) return;
    const dy = event.touches[0].clientY - pulling.y;
    if (dy < 0 || Math.abs(event.touches[0].clientX - pulling.x) > dy) {
      pulling = null;
      pullShow(0);
      return;
    }
    pullShow(Math.min(dy / PULL_PX, 1));
    if (dy >= PULL_PX && !pulling.armed) {
      pulling.armed = true;
      haptic("medium");
    }
  }, { passive: true });
  document.addEventListener("touchend", async () => {
    if (!pulling) return;
    const { armed } = pulling;
    pulling = null;
    if (!armed) {
      pullShow(0);
      return;
    }
    if (!state.me) {
      // Потянули экран «Не удалось загрузить»: просто загружаем заново
      pullShow(0);
      loadHome();
      return;
    }
    pullBox.classList.add("is-loading");
    try {
      const before = state.me.subscription;
      state.me = await api("/api/me");
      renderHome(before ? before.days_left : 0);
      if (onScreen("home")) homeButton();
      prefetch();
      watchNotices(true);
      haptic("soft");
    } catch (error) {
      toast(error.message);
    }
    pullBox.classList.remove("is-loading");
    pullShow(0);
  });

  // Смахивание от левого края, как в приложениях iPhone: экран едет за пальцем, под ним виден предыдущий.
  // До кнопки «Назад» на большом телефоне далеко. На Android этот жест занят системой
  // В Safari этот жест — «Назад» самого браузера (он идёт через историю, см. popstate)
  if (tg.platform === "ios" && !reduceMotion && !web) {
    const EDGE_PX = 24;
    const app = $("[data-app]");
    const under = $("[data-under]");
    let edge = null;

    const peel = (shift) => {
      app.style.transform = `translateX(${shift}px)`;
      under.style.setProperty("--peel", (shift / window.innerWidth).toFixed(3));
    };
    const clear = () => {
      document.documentElement.classList.remove("is-peeling");
      app.style.transition = "";
      app.style.transform = "";
      under.hidden = true;
      under.replaceChildren();
    };

    document.addEventListener("touchstart", (event) => {
      const touch = event.touches[0];
      const free = stack.length > 1 && !state.checkout && !state.moment && !state.receipt && !askDone && peek.hidden;
      edge = free && touch.clientX <= EDGE_PX && event.touches.length === 1
        ? { x: touch.clientX, y: touch.clientY, moved: false, lastX: touch.clientX, lastTime: event.timeStamp, speed: 0 }
        : null;
    }, { passive: true });

    document.addEventListener("touchmove", (event) => {
      if (!edge) return;
      const touch = event.touches[0];
      const dx = touch.clientX - edge.x;
      if (!edge.moved) {
        if (Math.abs(touch.clientY - edge.y) > 12) edge = null;
        if (!edge || dx < 12) return;
        edge.moved = true;
        // Предыдущий экран кладём под текущий: копия стоит там, где человек его оставил
        const view = stack[stack.length - 2];
        const copy = $(`[data-view="${view}"]`).cloneNode(true);
        copy.hidden = false;
        const page = document.createElement("div");
        page.className = "app";
        page.style.marginTop = `${-(positions.get(view) || 0)}px`;
        page.append(copy);
        under.replaceChildren(page);
        under.hidden = false;
        document.documentElement.classList.add("is-peeling");
      }
      event.preventDefault();
      edge.speed = (touch.clientX - edge.lastX) / Math.max(event.timeStamp - edge.lastTime, 1);
      edge.lastX = touch.clientX;
      edge.lastTime = event.timeStamp;
      peel(Math.max(dx, 0));
    }, { passive: false });

    const release = () => {
      if (!edge) return;
      const { moved, lastX, speed, x } = edge;
      edge = null;
      if (!moved) return;
      const width = window.innerWidth;
      const leave = lastX - x > width * 0.4 || speed > 0.5;
      app.style.transition = "transform .3s cubic-bezier(.32, .72, 0, 1)";
      under.classList.add("is-settling");
      peel(leave ? width : 0);
      setTimeout(() => {
        under.classList.remove("is-settling");
        if (leave) {
          haptic("soft");
          stack.pop();
          const view = stack[stack.length - 1];
          document.documentElement.dataset.nav = "none";
          open(view, positions.get(view) || 0);
        }
        clear();
      }, 300);
    };
    document.addEventListener("touchend", release);
    document.addEventListener("touchcancel", release);
  }

  // --- Личный кабинет на сайте: вход через бота (shell.js, /api/web/login)
  // Ссылка в бота готовится заранее и стоит в настоящей ссылке: по нажатию Telegram открывается
  // надёжнее, чем из скрипта. Пока экран входа открыт, страница раз в 2 секунды спрашивает, нажали ли
  // «Войти» в боте; после возврата из Telegram — сразу
  const login = { until: 0, busy: false, email: false, byEmail: false, address: "" };
  const loginView = $('[data-view="login"]');
  const loginLink = $("[data-login-link]");

  function showLogin() {
    memo.set(meKey, "");
    for (const button of [tg.MainButton, tg.SecondaryButton, tg.BackButton, tg.SettingsButton]) button.hide();
    $("[data-login-wait]").hidden = true;
    show("login");
    newLogin();
  }

  async function newLogin() {
    if (login.busy) return;
    login.busy = true;
    loginLink.classList.add("is-busy");
    try {
      const data = await api("/api/web/login", { method: "POST" });
      if (data.status === "active") {
        loggedIn();
        return;
      }
      loginLink.href = data.url;
      login.until = Date.now() + data.expires_in * 1000;
      login.email = Boolean(data.email);
      if (!login.byEmail) $("[data-login-switch]").hidden = !login.email;
      // QR — на компьютере: на телефоне Telegram обычно тут же, а камерой свой экран не навести
      if (matchMedia("(hover: hover) and (pointer: fine)").matches) {
        $("[data-login-qr-img]").innerHTML = await (await api("/api/web/login/qr", { raw: true })).text();
        $("[data-login-qr]").hidden = false;
      }
    } catch (error) {
      toast(error.message);
    } finally {
      login.busy = false;
      loginLink.classList.remove("is-busy");
    }
  }

  async function checkLogin() {
    if (loginView.hidden || login.busy || document.visibilityState !== "visible") return;
    if (Date.now() > login.until) {
      // Ссылка устарела (10 минут) — готовим новую
      await newLogin();
      return;
    }
    try {
      const { status } = await api("/api/web/login");
      if (status === "active") loggedIn();
      else if (status === "closed") await newLogin();
    } catch (_) {
      // Нет связи — спросим в следующий раз
    }
  }

  // --- Вход и регистрация по почте: код из письма (/api/web/email/*). Форма на том же экране входа,
  // вместо кнопки Telegram; «Войти через Telegram» возвращает её обратно
  const emailForm = $("[data-email-form]");
  const codeForm = $("[data-code-form]");
  const loginSwitch = $("[data-login-switch]");

  function emailMode(on) {
    login.byEmail = on;
    $("[data-login-telegram]").hidden = on;
    emailForm.hidden = !on;
    codeForm.hidden = true;
    loginSwitch.textContent = on ? "Войти через Telegram" : "Войти по почте";
    loginSwitch.hidden = !on && !login.email;
    if (on) emailForm.elements.email.focus();
  }
  loginSwitch.addEventListener("click", () => emailMode(!login.byEmail));

  // «Отправить ещё раз» — через минуту, до тех пор на кнопке обратный отсчёт
  function resendTimer(button, seconds, label) {
    clearInterval(button.timer);
    const until = Date.now() + seconds * 1000;
    const tick = () => {
      const left = Math.ceil((until - Date.now()) / 1000);
      button.disabled = left > 0;
      button.textContent = left > 0 ? `${label} через ${left} с` : label;
      if (left <= 0) clearInterval(button.timer);
    };
    tick();
    button.timer = setInterval(tick, 1000);
  }

  async function sendLoginCode(email, button) {
    busy(button, true);
    try {
      const sent = await api("/api/web/email/code", { method: "POST", body: { email } });
      login.address = email;
      emailForm.hidden = true;
      codeForm.hidden = false;
      $("[data-code-note]").textContent = `Код отправлен на ${email}. Если письма нет пару минут, загляните в «Спам».`;
      codeForm.elements.code.value = "";
      codeForm.elements.code.focus();
      resendTimer($("[data-code-resend]"), sent.resend_in, "Отправить ещё раз");
    } catch (error) {
      haptic("error");
      await popup(error.message);
    } finally {
      busy(button, false);
    }
  }

  emailForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const email = emailForm.elements.email.value.trim();
    if (email) sendLoginCode(email, emailForm.querySelector("button"));
  });
  $("[data-code-resend]").addEventListener("click", (event) => sendLoginCode(login.address, event.currentTarget));

  async function confirmLoginCode() {
    const field = codeForm.elements.code;
    const code = field.value.replace(/\D/g, "");
    if (code.length !== 6) return;
    const button = codeForm.querySelector(".btn");
    busy(button, true);
    try {
      await api("/api/web/email/login", { method: "POST", body: { email: login.address, code } });
      emailMode(false);
      loggedIn();
    } catch (error) {
      haptic("error");
      field.value = "";
      await popup(error.message);
      field.focus();
    } finally {
      busy(button, false);
    }
  }
  codeForm.addEventListener("submit", (event) => {
    event.preventDefault();
    confirmLoginCode();
  });
  // Шесть цифр — входим сами, кнопку можно не нажимать (код из подсказки над клавиатурой тоже)
  codeForm.elements.code.addEventListener("input", () => {
    if (codeForm.elements.code.value.replace(/\D/g, "").length === 6) confirmLoginCode();
  });

  function loggedIn() {
    loginView.hidden = true;
    tg.SettingsButton.show();
    haptic("success");
    loadHome();
  }

  if (web) {
    loginLink.addEventListener("click", () => {
      $("[data-login-wait]").hidden = false;
    });
    setInterval(checkLogin, 2000);
    document.addEventListener("visibilitychange", checkLogin);

    const logout = $("[data-logout]");
    logout.hidden = false;
    logout.addEventListener("click", async () => {
      logout.disabled = true;
      try {
        await api("/api/web/logout", { method: "POST" });
      } catch (error) {
        logout.disabled = false;
        toast(error.message);
        return;
      }
      memo.set(meKey, "");
      memo.set("pay-return", "");
      location.replace("/");
    });
  }

  $("[data-retry]").addEventListener("click", loadHome);
  checkHomeScreen();
  loadHome();
})();
