/* LargoVPN — загрузка, появление блоков, наклон карточек, выбор устройства и поиск по вопросам.
   Без сторонних библиотек и без счётчиков посещений. */
(() => {
  "use strict";

  const root = document.documentElement;
  root.classList.add("js");
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const $ = (sel, scope = document) => scope.querySelector(sel);
  const $$ = (sel, scope = document) => [...scope.querySelectorAll(sel)];

  // --- Загрузка: счётчик идёт до 100%, пока грузятся шрифты и картинки первого экрана
  // (не быстрее 0,9 секунды, чтобы анимация успела сыграть, и не дольше 2,5). На 100% экран
  // загрузки сжимается в экран телефона на первом экране и растворяется — под ним уже
  // настоящий интерфейс приложения. Показывается один раз за посещение

  const MIN_MS = 900;
  const MAX_MS = 2500;
  const preloader = $("[data-preloader]");
  const ready = () => root.classList.add("is-ready");

  function firstVisit() {
    try {
      const seen = sessionStorage.getItem("largo:seen");
      sessionStorage.setItem("largo:seen", "1");
      return !seen;
    } catch (_) {
      return true; // Хранилище недоступно — покажем загрузку, ничего страшного
    }
  }

  function leave() {
    if (!preloader || preloader.dataset.left) return;
    preloader.dataset.left = "1";
    $("[data-count]").textContent = "100";
    $("[data-bar]").style.transform = "scaleX(1)";
    preloader.classList.add("is-leaving");
    root.classList.add("is-revealing");

    const screen = $("[data-phone-screen]");
    const r = screen.getBoundingClientRect();
    const radius = parseFloat(getComputedStyle(screen).borderTopLeftRadius) || 40;
    const fade = () =>
      preloader.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 450, easing: "ease-out", fill: "forwards" })
        .finished.then(() => preloader.remove());
    // Телефона не видно (страницу открыли сразу на середине) — просто растворяемся
    if (!preloader.animate || r.bottom <= 0 || r.top >= innerHeight) {
      ready();
      fade();
      return;
    }
    const target =
      `inset(${Math.max(r.top, 0)}px ${Math.max(innerWidth - r.right, 0)}px ` +
      `${Math.max(innerHeight - r.bottom, 0)}px ${Math.max(r.left, 0)}px round ${radius}px)`;
    preloader
      .animate([{ clipPath: "inset(0px 0px 0px 0px round 0px)" }, { clipPath: target }], {
        duration: 800,
        delay: 200,
        easing: "cubic-bezier(.76, 0, .24, 1)",
        fill: "forwards",
      })
      .finished.then(() => {
        ready();
        fade();
      });
  }

  if (!preloader || reduceMotion || !firstVisit()) {
    if (preloader) preloader.remove();
    ready();
  } else {
    preloader.style.animation = "none"; // запасное скрытие без скрипта больше не нужно
    const count = $("[data-count]");
    const bar = $("[data-bar]");
    const waits = [
      document.fonts ? document.fonts.ready : Promise.resolve(),
      ...$$(".hero img[fetchpriority]").map((img) =>
        img.complete
          ? Promise.resolve()
          : new Promise((resolve) => {
              img.addEventListener("load", resolve, { once: true });
              img.addEventListener("error", resolve, { once: true });
            }),
      ),
    ];
    let loaded = 0;
    waits.forEach((wait) => wait.then(() => loaded++));
    const start = performance.now();
    let shown = 0;
    const frame = (now) => {
      if (preloader.dataset.left) return;
      const byTime = Math.min((now - start) / MIN_MS, 1);
      // Пока что-то грузится, счётчик не доходит до 100
      const target = 100 * Math.min(byTime, loaded === waits.length ? 1 : 0.92);
      shown += (target - shown) * 0.14;
      count.textContent = String(Math.min(Math.round(shown), 100));
      bar.style.transform = `scaleX(${shown / 100})`;
      if (shown > 99.4) leave();
      else requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
    setTimeout(leave, MAX_MS);
  }

  // --- Лягушка с лютней: анимация весит больше картинки (около 680 КБ), поэтому сначала показываем
  // картинку, а анимацию подставляем, когда она загрузилась. Не грузим вовсе в режиме экономии
  // трафика и на медленной сети: там это три четверти веса страницы ради украшения.
  // Грузим, когда страница уже загрузилась: картинки и шрифты первого экрана важнее

  const connection = navigator.connection;
  const thrifty = connection && (connection.saveData || /2g|3g/.test(connection.effectiveType || ""));
  if (!reduceMotion && !thrifty) {
    const animate = () => {
      for (const img of $$("[data-animated]")) {
        const animated = new Image();
        animated.onload = () => (img.src = animated.src);
        animated.src = img.dataset.animated;
      }
    };
    if (document.readyState === "complete") animate();
    else addEventListener("load", animate, { once: true });
  }

  // --- Живой выбор срока: цвет карты зависит от срока, как в приложении

  const tierCard = $("[data-tier-card]");
  const TIER_NAMES = { green: "", silver: "Серебряная", gold: "Золотая" };

  function pickTerm(item) {
    if (item.classList.contains("is-picked")) return;
    $$("[data-term]").forEach((each) => each.classList.toggle("is-picked", each === item));
    placeSwitch();
    const tier = item.dataset.term;
    const changed = !tierCard.classList.contains(`is-${tier}`);
    tierCard.className = `tier__card is-${tier}`;
    $(".prices").dataset.glow = tier; // Цвет карты растекается по фону раздела, как в приложении
    if (changed) {
      void tierCard.offsetWidth; // Полоса света пробегает заново
      tierCard.classList.add("is-changed");
    }
    $("[data-tier-name]").textContent = TIER_NAMES[tier];
    $("[data-tier-term]").textContent = $("h3", item).textContent;
  }

  // Телефон: срок выбирается переключателем, капсула переезжает к нему, как в iOS
  const switchBox = $("[data-switch]");
  const switchButtons = $$("button", switchBox);

  function placeSwitch() {
    const place = $$("[data-term]").findIndex((item) => item.classList.contains("is-picked"));
    $(".switch__thumb", switchBox).style.transform = `translateX(${place * 100}%)`;
    switchButtons.forEach((button, index) => button.classList.toggle("is-on", index === place));
  }
  switchButtons.forEach((button, index) => button.addEventListener("click", () => pickTerm($$("[data-term]")[index])));
  placeSwitch();

  tierCard.classList.add("is-gold");
  $(".prices").dataset.glow = "gold";
  for (const item of $$("[data-term]")) {
    item.addEventListener("click", () => pickTerm(item));
    item.addEventListener("pointerenter", (event) => event.pointerType === "mouse" && pickTerm(item));
    item.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        pickTerm(item);
      }
    });
  }

  // --- Карту можно покрутить мышью и пальцем: она поворачивается вслед за ними и докручивается
  // с инерцией. Простое нажатие переворачивает её: на обороте QR-код бота

  const spin = $("[data-spin]");
  const spinInner = spin.firstElementChild;
  let turn = null;
  let spun = false;

  spin.addEventListener("pointerdown", (event) => {
    turn = {
      id: event.pointerId, x: event.clientX, y: event.clientY, base: spin.classList.contains("is-flipped") ? 180 : 0,
      angle: 0, moved: false, lastX: event.clientX, lastTime: event.timeStamp, speed: 0,
    };
  });
  spin.addEventListener("pointermove", (event) => {
    if (!turn || event.pointerId !== turn.id) return;
    const dx = event.clientX - turn.x;
    if (!turn.moved) {
      if (Math.abs(dx) < 8) {
        if (Math.abs(event.clientY - turn.y) > 8) turn = null; // Человек листает страницу
        return;
      }
      turn.moved = true;
      spin.setPointerCapture(turn.id);
      spin.classList.add("is-spinning");
    }
    turn.angle = turn.base + (dx / spin.offsetWidth) * 180;
    turn.speed = (event.clientX - turn.lastX) / Math.max(event.timeStamp - turn.lastTime, 1);
    turn.lastX = event.clientX;
    turn.lastTime = event.timeStamp;
    spinInner.style.transform = `rotateY(${turn.angle}deg)`;
  });
  const endTurn = () => {
    if (!turn) return;
    const { moved, angle, speed } = turn;
    turn = null;
    if (!moved) return;
    spun = true;
    setTimeout(() => (spun = false), 80);
    spin.classList.remove("is-spinning");
    const target = Math.round((angle + speed * 240) / 180) * 180;
    spinInner.style.transform = `rotateY(${target}deg)`;
    setTimeout(() => {
      // Угол мог уйти за оборот: возвращаем обычное положение незаметно
      spinInner.style.transition = "none";
      spinInner.style.transform = "";
      spin.classList.toggle("is-flipped", Math.abs(target % 360) === 180);
      void spinInner.offsetWidth;
      spinInner.style.transition = "";
    }, reduceMotion ? 0 : 860);
  };
  spin.addEventListener("pointerup", endTurn);
  spin.addEventListener("pointercancel", endTurn);
  spin.addEventListener("click", () => {
    if (!spun) spin.classList.toggle("is-flipped");
  });
  spin.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    spin.classList.toggle("is-flipped");
  });

  // --- Пасхалка: спящая лягушка в подвале отвечает, если её разбудить

  const sleeper = $("[data-sleeper]");
  const sleeperLine = $("[data-sleeper-line]");
  const SLEEPY = ["Хр-р-р…", "Ещё пять минут…", "Тс-с, я сплю", "Разбудите в понедельник"];
  let sleepyTurn = -1;
  sleeper.addEventListener("click", () => {
    sleepyTurn = (sleepyTurn + 1) % SLEEPY.length;
    sleeperLine.textContent = SLEEPY[sleepyTurn];
    sleeperLine.hidden = false;
    clearTimeout(sleeper.timer);
    sleeper.timer = setTimeout(() => (sleeperLine.hidden = true), 2400);
  });

  // --- Веер подарочных карт раскрывается сам, когда доезжает до середины экрана.
  // На телефоне его можно сложить и раскрыть нажатием

  const fan = $("[data-fan]");
  const fanCards = $$(".fcard", fan);
  const touch = matchMedia("(hover: none)").matches;
  // Карту в раскрытом веере нажатие переворачивает: на обороте пожелание от руки, как в приложении.
  // Сложенный веер на телефоне раскрывается первым нажатием
  fan.addEventListener("click", (event) => {
    const card = event.target.closest(".fcard");
    if (card && fan.classList.contains("is-open")) card.classList.toggle("is-flipped");
    else if (touch) fan.classList.toggle("is-open");
  });
  for (const card of fanCards) {
    card.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      fan.classList.add("is-open");
      card.classList.toggle("is-flipped");
    });
  }
  new IntersectionObserver(([entry]) => {
    fan.classList.toggle("is-open", entry.isIntersecting);
    if (!entry.isIntersecting) for (const card of fanCards) card.classList.remove("is-flipped");
  }, {
    rootMargin: "-25% 0px -25% 0px",
  }).observe(fan);

  // --- Телефон на первом экране: экраны приложения сменяют друг друга

  const screens = $$("[data-phone-screen] img");
  if (screens.length > 1 && !reduceMotion) {
    let current = 0;
    setInterval(() => {
      if (document.hidden || !root.classList.contains("is-ready")) return;
      screens[current].classList.remove("is-active");
      current = (current + 1) % screens.length;
      screens[current].classList.add("is-active");
    }, 3200);
  }

  // --- На телефоне наведения нет: телефон на первом экране увеличивается по нажатию

  if (matchMedia("(hover: none)").matches) {
    const device = $("[data-device]");
    device.addEventListener("click", () => device.classList.toggle("is-zoomed"));
  }

  // --- Шапка становится парящей капсулой, когда страницу прокрутили

  const top = $("[data-top]");
  const menu = $("[data-menu]");
  const onScroll = () => top.classList.toggle("is-scrolled", scrollY > 10 || top.classList.contains("is-open"));
  addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  // На телефоне капсула разворачивается в меню разделов и сворачивается, когда раздел выбран
  function toggleMenu(open) {
    top.classList.toggle("is-open", open);
    menu.setAttribute("aria-expanded", String(open));
    onScroll();
  }
  menu.addEventListener("click", () => toggleMenu(!top.classList.contains("is-open")));
  $$(".top__nav a").forEach((link) => link.addEventListener("click", () => toggleMenu(false)));
  document.addEventListener("click", (event) => {
    if (top.classList.contains("is-open") && !top.contains(event.target)) toggleMenu(false);
  });

  // --- Телефон на первом экране распрямляется и приближается при прокрутке. Пока страница
  // движется, он идёт за ней без задержки, а в покое снова поворачивается медленно

  if (!reduceMotion) {
    const phone = $("[data-device]");
    let shown = 0;
    let queued = false;
    const follow = () => {
      queued = false;
      const progress = Math.min(scrollY / (innerHeight * 0.55), 1);
      if (progress === shown) return;
      shown = progress;
      phone.style.setProperty("--p", progress.toFixed(3));
      phone.classList.add("is-following");
      clearTimeout(phone.timer);
      phone.timer = setTimeout(() => phone.classList.remove("is-following"), 220);
    };
    addEventListener("scroll", () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(follow);
    }, { passive: true });
    follow();
  }

  // --- Три шага: линия растёт при прокрутке, шаги загораются по очереди

  if (!reduceMotion) {
    const list = $(".steps__list");
    const steps = $$("li", list);
    list.classList.add("is-live");
    let waiting = false;
    const grow = () => {
      waiting = false;
      const box = list.getBoundingClientRect();
      const done = Math.max(Math.min((innerHeight * 0.8 - box.top) / (box.height + innerHeight * 0.25), 1), 0);
      list.style.setProperty("--done", done.toFixed(3));
      steps.forEach((step, index) => step.classList.toggle("is-lit", done > (index + 0.15) / steps.length));
    };
    addEventListener("scroll", () => {
      if (waiting) return;
      waiting = true;
      requestAnimationFrame(grow);
    }, { passive: true });
    grow();
  }

  // --- Крупный шрифт в телефоне и узкий экран: слово, которое не помещается в строку, чуть уменьшается,
  // а не уходит за край экрана. На обычных экранах ничего не меняется

  const overflows = (el) => el.scrollWidth > el.clientWidth + 1 || $$(".line", el).some((line) => line.scrollWidth > line.clientWidth + 1);
  function fitText(el) {
    el.style.fontSize = "";
    const base = parseFloat(getComputedStyle(el).fontSize);
    let size = base;
    while (overflows(el) && size > base * 0.6) {
      size -= Math.max(1, base * 0.04);
      el.style.fontSize = `${size}px`;
    }
  }
  const fitAll = () => $$("h1, h2, .bento b").forEach(fitText);
  fitAll();
  if (document.fonts) document.fonts.ready.then(fitAll);
  addEventListener("resize", fitAll);

  // --- Раздел, который сейчас на экране, подсвечен в меню

  // Только ссылки на разделы страницы: «Личный кабинет» ведёт на другой адрес
  const navLinks = $$(".top__nav a[href^='#']");
  const sectionIo = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      for (const link of navLinks) link.classList.toggle("is-current", link.hash === `#${e.target.id}`);
    }
  }, { rootMargin: "-45% 0px -50% 0px" });
  // Первый экран и финал не в меню: на них подсветка снимается
  for (const section of [$("#top"), $(".final"), ...navLinks.map((link) => $(link.hash))]) sectionIo.observe(section);

  // --- Блоки плавно появляются, когда доезжают до экрана. Заголовки выезжают построчно,
  // как на первом экране: где браузер перенёс строки, видно только в момент показа, а потом
  // заголовок снова становится обычным текстом и переносится при любой ширине окна

  function revealLines(title) {
    const text = title.textContent;
    const spans = text.split(" ").map((word) => {
      const span = document.createElement("span");
      span.textContent = word;
      return span;
    });
    title.replaceChildren(...spans.flatMap((span, i) => (i ? [" ", span] : [span])));
    const lines = [];
    for (const span of spans) {
      const last = lines[lines.length - 1];
      if (last && last.top === span.offsetTop) last.words.push(span.textContent);
      else lines.push({ top: span.offsetTop, words: [span.textContent] });
    }
    title.replaceChildren(
      ...lines.map((line, i) => {
        const outer = document.createElement("span");
        const inner = document.createElement("span");
        outer.className = "line";
        inner.textContent = line.words.join(" ");
        inner.style.transitionDelay = `${i * 0.1}s`;
        outer.append(inner);
        return outer;
      }),
    );
    title.classList.add("is-split");
    void title.offsetWidth; // Браузер рисует строки внизу, и только потом они выезжают
    title.classList.add("is-in");
    setTimeout(() => (title.textContent = text), 1600);
  }

  // Число докручивается на лету, а в конце снова становится обычным текстом
  function rollNumber(box) {
    const to = Number(box.dataset.countTo);
    const strip = document.createElement("i");
    strip.className = "odo";
    strip.textContent = [7, 8, 9, 10].map((shift) => (to + shift) % 10).join("\n");
    box.style.width = `${box.offsetWidth}px`;
    box.style.height = `${box.offsetHeight}px`;
    box.classList.add("is-rolling");
    box.replaceChildren(strip);
    strip.addEventListener("animationend", () => {
      box.textContent = String(to);
      box.classList.remove("is-rolling");
      box.style.width = box.style.height = "";
    }, { once: true });
  }

  const revealIo = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      if ("lines" in e.target.dataset && !reduceMotion) revealLines(e.target);
      else e.target.classList.add("is-in", "is-split");
      if (!reduceMotion) $$("[data-count-to]", e.target).forEach(rollNumber);
      revealIo.unobserve(e.target);
    }
  }, { rootMargin: "0px 0px -8% 0px" });
  $$("[data-reveal], [data-lines]").forEach((el) => revealIo.observe(el));

  // --- Карточки наклоняются за курсором, а по ним бежит блик, как по телефону на первом экране

  if (!reduceMotion && matchMedia("(hover: hover) and (pointer: fine)").matches) {
    for (const card of $$(".prices__list li, .bento li")) {
      card.classList.add("tilt");
      let box = null;
      card.addEventListener("pointerenter", () => {
        box = card.getBoundingClientRect();
        card.classList.add("is-tilting");
      });
      card.addEventListener("pointermove", (event) => {
        if (!box) return;
        const x = (event.clientX - box.left) / box.width;
        const y = (event.clientY - box.top) / box.height;
        card.style.setProperty("--glare-x", `${(x * 100).toFixed(1)}%`);
        card.style.setProperty("--glare-y", `${(y * 100).toFixed(1)}%`);
        card.style.transform = `perspective(900px) rotateX(${((0.5 - y) * 7).toFixed(2)}deg) rotateY(${((x - 0.5) * 7).toFixed(2)}deg)`;
      });
      card.addEventListener("pointerleave", () => {
        card.classList.remove("is-tilting");
        card.style.transform = "";
      });
    }
  }

  // --- Лягушки чуть отстают от прокрутки: едва заметная глубина

  if (!reduceMotion) {
    const visible = new Set();
    const driftIo = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.isIntersecting) visible.add(e.target);
        else visible.delete(e.target);
      }
    }, { rootMargin: "10% 0px" });
    $$("[data-drift]").forEach((el) => driftIo.observe(el));
    let queued = false;
    addEventListener("scroll", () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => {
        queued = false;
        for (const el of visible) {
          const box = el.getBoundingClientRect();
          const shift = (box.top + box.height / 2 - innerHeight / 2) / innerHeight;
          el.style.translate = `0 ${(shift * 28).toFixed(1)}px`;
        }
      });
    }, { passive: true });
  }

  // --- Кнопка внизу экрана на телефоне: появляется, когда других кнопок не видно

  const sticky = $("[data-sticky]");
  const shownCta = new Set();
  const stickyIo = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (e.isIntersecting) shownCta.add(e.target);
      else shownCta.delete(e.target);
    }
    sticky.classList.toggle("is-on", shownCta.size === 0);
  });
  [".hero__cta", ".prices__cta", ".giftcards__cta", ".final__cta", ".foot"].forEach((sel) => stickyIo.observe($(sel)));

  // --- Скачать Happ: открываем вкладку для устройства посетителя

  const tabsBox = $(".tabs");
  const tabs = $$("[role=tab]", tabsBox);
  const panels = $$("[data-panel]");
  const tabThumb = document.createElement("i");
  tabThumb.className = "tabs__thumb";
  tabThumb.setAttribute("aria-hidden", "true");
  tabsBox.prepend(tabThumb);

  function placeTabThumb() {
    const tab = $("[aria-selected=true]", tabsBox);
    tabThumb.style.width = `${tab.offsetWidth}px`;
    tabThumb.style.height = `${tab.offsetHeight}px`;
    tabThumb.style.transform = `translate(${tab.offsetLeft}px, ${tab.offsetTop}px)`;
  }

  // Три шага под устройство: те же шаги, но словами для него. Первый шаг у телефона и компьютера общий
  const OPEN_BOT = ["Откройте бота", "Нажмите «Попробовать бесплатно»\u00a0— пробный период включится сразу."];
  const OPEN_BOT_HERE = ["Откройте бота", "В\u00a0Telegram на\u00a0этом компьютере. Нажмите «Попробовать бесплатно»\u00a0— пробный период включится сразу."];
  const ADD = "Нажмите в\u00a0боте «Подключить устройство»\u00a0— подписка сама добавится в\u00a0приложение.";
  const STEPS = {
    ios: [OPEN_BOT, ["Установите Happ или\u00a0Incy", "Бесплатно, из\u00a0App Store. Ссылки\u00a0— ниже."], ["Подключите iPhone", ADD]],
    android: [OPEN_BOT, ["Установите Happ или\u00a0Incy", "Из\u00a0Google Play, а\u00a0если магазина нет\u00a0— файлом. Ссылки\u00a0— ниже."], ["Подключите телефон", ADD]],
    // На Windows — наше приложение: вход через Telegram, подписка подтягивается сама
    windows: [
      ["Скачайте LargoVPN", "Наше приложение для\u00a0Windows 10 и\u00a011. Кнопка\u00a0— ниже."],
      ["Войдите через Telegram", "В\u00a0приложении нажмите «Войти через Telegram» и\u00a0подтвердите вход в\u00a0боте."],
      ["Нажмите «Подключить»", "Подписки ещё нет\u00a0— в\u00a0приложении есть «Попробовать бесплатно»."],
    ],
    mac: [OPEN_BOT_HERE, ["Установите Happ или\u00a0Incy", "Бесплатно, из\u00a0App Store. Ссылки\u00a0— ниже."], ["Подключите Mac", ADD]],
    linux: [OPEN_BOT_HERE, ["Установите Happ", "Пакет для\u00a0вашей системы\u00a0— ниже. Incy есть на\u00a0GitHub."], ["Подключите компьютер", ADD]],
    tv: [
      ["Откройте бота на\u00a0телефоне", "Нажмите «Попробовать бесплатно»\u00a0— пробный период включится сразу."],
      ["Установите Happ на\u00a0телевизор", "Из\u00a0Google Play или\u00a0App Store на\u00a0самом телевизоре. Подойдёт и\u00a0Incy."],
      ["Введите код с\u00a0экрана", "Happ на\u00a0телевизоре покажет код. В\u00a0боте откройте «Подключить», затем «Подключить телевизор» и\u00a0введите его."],
    ],
  };
  const stepItems = $$(".steps__list li");

  function renderSteps(os, animate) {
    stepItems.forEach((item, index) => {
      const [title, text] = STEPS[os][index];
      const titleEl = $("[data-step-title]", item);
      const textEl = $("[data-step-text]", item);
      if (titleEl.textContent === title && textEl.textContent === text) return;
      const apply = () => {
        titleEl.textContent = title;
        textEl.textContent = text;
      };
      if (!animate || reduceMotion || !item.animate) {
        apply();
        return;
      }
      item.animate({ opacity: [1, 0], filter: ["blur(0)", "blur(4px)"] }, { duration: 160, easing: "ease-in" }).onfinish = () => {
        apply();
        item.animate({ opacity: [0, 1], filter: ["blur(4px)", "blur(0)"] }, { duration: 260, delay: index * 50, easing: "ease-out", fill: "backwards" });
      };
    });
  }

  function selectTab(os, focus = false) {
    for (const tab of tabs) {
      const on = tab.dataset.os === os;
      tab.setAttribute("aria-selected", String(on));
      tab.tabIndex = on ? 0 : -1;
      if (on) {
        if (focus) tab.focus();
        // На телефоне вкладки прокручиваются вбок — показываем выбранную
        const tr = tab.getBoundingClientRect();
        const br = tabsBox.getBoundingClientRect();
        if (tr.left < br.left || tr.right > br.right) tabsBox.scrollLeft += tr.left - br.left - 20;
      }
    }
    for (const panel of panels) panel.hidden = panel.dataset.panel !== os;
    placeTabThumb();
    renderSteps(os, tabThumb.classList.contains("is-live"));
  }

  tabs.forEach((tab, i) => {
    tab.addEventListener("click", () => selectTab(tab.dataset.os));
    tab.addEventListener("keydown", (e) => {
      const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
      if (!d) return;
      e.preventDefault();
      selectTab(tabs[(i + d + tabs.length) % tabs.length].dataset.os, true);
    });
  });

  function detectOS() {
    const ua = navigator.userAgent;
    if (/SMART-TV|SmartTV|Android TV|GoogleTV|AFT[A-Z]|BRAVIA|Tizen|Web0S|webOS/i.test(ua)) return "tv";
    if (/Android/i.test(ua)) return "android";
    if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1)) return "ios";
    if (/Windows/i.test(ua)) return "windows";
    if (/Macintosh|Mac OS X/i.test(ua)) return "mac";
    if (/Linux/i.test(ua) && !/CrOS/i.test(ua)) return "linux";
    return null;
  }
  // Ноутбук на Windows с ARM (Snapdragon): кнопка LargoVPN ведёт на версию для ARM. Архитектуру
  // сообщают только Chrome и Edge, в остальных браузерах остаётся x64. Mac с M1 тоже «arm»,
  // но с него скачивают для обычного ПК — поэтому только на самой Windows
  const winApp = $("[data-win-app]");
  const uaData = navigator.userAgentData;
  if (winApp && uaData && uaData.getHighEntropyValues && /Windows/i.test(navigator.userAgent)) {
    uaData.getHighEntropyValues(["architecture"]).then((v) => {
      if (v.architecture !== "arm") return;
      winApp.href = "/windows/LargoVPN-Setup-arm64.exe";
      $("small", winApp).textContent = "Наше приложение, Windows на\u00a0ARM";
    }).catch(() => {});
  }

  const os = detectOS();
  if (os) {
    selectTab(os);
    $("[data-detected]").hidden = false;
  }
  placeTabThumb();
  addEventListener("resize", placeTabThumb);
  if (document.fonts) document.fonts.ready.then(placeTabThumb);
  requestAnimationFrame(() => tabThumb.classList.add("is-live")); // До этого капсула встаёт на место без езды

  // --- Вопросы раскрываются плавно. Браузер этого не умеет, поэтому высоту анимирует скрипт

  for (const item of $$(".qa")) {
    const answer = $(".qa__a", item);
    $("summary", item).addEventListener("click", (event) => {
      event.preventDefault();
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
        { duration: 360, easing: "cubic-bezier(.2, .8, .2, 1)" },
      );
      if (!opening) motion.onfinish = () => (item.open = false);
    });
  }

  // --- Вопросы: поиск по вопросам и ответам, совпадения подсвечиваются

  const faqItems = $$(".qa").map((el) => {
    const q = $("summary", el);
    const a = $(".qa__a p", el);
    return { el, q, a, qText: q.textContent, aText: a.textContent, autoOpened: false };
  });
  const search = $("[data-faq-search]");
  const count = $("[data-faq-count]");
  const empty = $("[data-faq-empty]");
  const norm = (s) => s.toLowerCase().replace(/ё/g, "е");
  const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const plural = (n, one, few, many) => {
    const m10 = n % 10;
    const m100 = n % 100;
    if (m10 === 1 && m100 !== 11) return one;
    if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
    return many;
  };

  function highlight(text, words) {
    const n = norm(text);
    const ranges = [];
    for (const w of words) {
      for (let i = n.indexOf(w); i !== -1; i = n.indexOf(w, i + w.length)) ranges.push([i, i + w.length]);
    }
    if (!ranges.length) return esc(text);
    ranges.sort((a, b) => a[0] - b[0]);
    const merged = [ranges[0]];
    for (const [s, e] of ranges.slice(1)) {
      const last = merged[merged.length - 1];
      if (s <= last[1]) last[1] = Math.max(last[1], e);
      else merged.push([s, e]);
    }
    let out = "";
    let pos = 0;
    for (const [s, e] of merged) {
      out += `${esc(text.slice(pos, s))}<mark>${esc(text.slice(s, e))}</mark>`;
      pos = e;
    }
    return out + esc(text.slice(pos));
  }

  search.addEventListener("input", () => {
    const words = norm(search.value).split(/\s+/).filter((w) => w.length > 1);
    let shown = 0;
    for (const it of faqItems) {
      const ok = words.every((w) => norm(`${it.qText} ${it.aText}`).includes(w));
      it.el.hidden = !ok;
      if (ok) shown++;
      it.q.innerHTML = highlight(it.qText, words);
      it.a.innerHTML = highlight(it.aText, words);
      if (words.length) {
        // Совпало в ответе — раскрываем, чтобы было видно где
        const inAnswer = ok && words.some((w) => norm(it.aText).includes(w));
        if (inAnswer && !it.el.open) it.autoOpened = true;
        if (inAnswer) it.el.open = true;
      } else if (it.autoOpened) {
        it.el.open = false;
        it.autoOpened = false;
      }
    }
    count.textContent = words.length && shown ? `Нашли ${shown} ${plural(shown, "ответ", "ответа", "ответов")}` : "";
    empty.hidden = !(words.length && shown === 0);
  });
})();
