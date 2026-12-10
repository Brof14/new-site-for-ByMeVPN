// Новогоднее оформление сайта: гирлянда и редкий снег на первом экране,
// Ларго наряжается к празднику, ветка с игрушкой на карточке «12 месяцев», в подвале — Ларго под пледом.
// Включается само с 1 декабря по 14 января по дате компьютера, как бот (bot/season.py) и
// мини-приложение (miniapp/static/holiday.js). Выключить раньше — OFF = true. Стили — holiday.css.
// Для проверки: ?ny=2026-12-31 — как в этот день, ?ny=off — без оформления.
// Скрипт подключён до app.js и выполняется, когда страница уже разобрана.
(function () {
  "use strict";
  const OFF = false;
  const FIRST = new Date(2026, 11, 1);
  const END = new Date(2027, 0, 15); // с этого дня — обычное оформление
  const STAGES = [
    [new Date(2026, 11, 1), "connect"],
    [new Date(2026, 11, 8), "card"],
    [new Date(2026, 11, 16), "hero"],
    [new Date(2026, 11, 24), "gift"],
    [new Date(2027, 0, 1), "footer"],
  ];

  const param = new URLSearchParams(location.search).get("ny");
  if (OFF || param === "off") return;
  let today = new Date();
  if (param && /^\d{4}-\d\d-\d\d$/.test(param)) {
    const [y, m, d] = param.split("-").map(Number);
    today = new Date(y, m - 1, d, 20);
  }
  if (today < FIRST || today >= END) return;
  document.documentElement.classList.add("ny");

  // Новогодние позы Ларго (в шапке, шарфе, с гирляндой) вместо обычных — везде, где они есть,
  // и в картинках, которые страница подставляет позже. Анимация с лютней остаётся как есть
  const FROG = /(^|\/)img\/frog-(cable|jump|pipe|play-still|shrug|sleep|wave)(-s)?\.webp/;
  const dress = (img) => {
    const src = img.getAttribute("src");
    if (src && FROG.test(src)) img.setAttribute("src", src.replace(FROG, "$1img/ny/frog-$2$3.webp"));
  };
  document.querySelectorAll("img").forEach(dress);
  new MutationObserver((changes) => {
    for (const change of changes) {
      if (change.type === "attributes") dress(change.target);
      else change.addedNodes.forEach((node) => {
        if (node.nodeType !== 1) return;
        if (node.tagName === "IMG") dress(node);
        node.querySelectorAll?.("img").forEach(dress);
      });
    }
  }).observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ["src"] });
  const $ = (selector) => document.querySelector(selector);
  // Гирлянда во всю ширину любого экрана: шнур провисает дугами (рисуется кодом), на нём лампочки
  // из праздничной картинки. Лампочки зажигаются по очереди, потом тихо «дышат».
  // Стили — через CSSOM: встроенные style="" запрещает политика безопасности сервера
  function garland(box, bulbSrc, opts) {
    const SVG = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(SVG, "svg");
    const cord = document.createElementNS(SVG, "path");
    cord.setAttribute("class", "ny-cord");
    svg.append(cord);
    box.append(svg);
    let lastWidth = 0;
    const draw = () => {
      const w = box.clientWidth;
      if (!w || w === lastWidth) return;
      lastWidth = w;
      box.querySelectorAll(".ny-bulb").forEach((el) => el.remove());
      const swags = Math.max(2, Math.round(w / opts.span));
      const span = w / swags, top = 3, sag = opts.sag;
      svg.setAttribute("viewBox", `0 0 ${w} ${box.clientHeight}`);
      let d = `M -4 ${top}`;
      let n = 0;
      for (let s = 0; s < swags; s++) {
        const x0 = s * span, x1 = x0 + span, cx = x0 + span / 2;
        d += ` Q ${cx} ${top + sag * 2} ${x1} ${top}`;
        // По две лампочки на дугу, по наклону шнура
        for (const t of [0.3, 0.7]) {
          const x = (1 - t) ** 2 * x0 + 2 * (1 - t) * t * cx + t * t * x1;
          const y = (1 - t) ** 2 * top + 2 * (1 - t) * t * (top + sag * 2) + t * t * top;
          const slope = 2 * (1 - t) * (sag * 2) - 2 * t * (sag * 2);
          const bulb = document.createElement("span");
          bulb.className = "ny-bulb";
          bulb.style.left = `${x}px`;
          bulb.style.top = `${y}px`;
          bulb.style.setProperty("--tilt", `${(Math.atan2(slope, span) * 57.3 * 0.5).toFixed(1)}deg`);
          bulb.style.setProperty("--i", String(n++));
          bulb.innerHTML = `<i></i><img src="${bulbSrc}" alt="">`;
          box.append(bulb);
        }
      }
      cord.setAttribute("d", d + ` L ${w + 4} ${top}`);
    };
    draw();
    addEventListener("resize", draw);
  }

  const stage = STAGES.filter(([from]) => today >= from).pop();

  // Ларго на первом экране: праздничная поза недели вместо анимации с лютней
  const frog = $(".hero__frog");
  if (frog) {
    frog.removeAttribute("data-animated");
    frog.src = `img/ny/${stage[1]}.webp`;
    frog.alt = "Лягушка Ларго готовится к Новому году";
    frog.classList.add("is-ny");
  }

  const hero = $(".hero");
  if (hero) {
    const box = document.createElement("div");
    box.className = "ny-garland";
    box.setAttribute("aria-hidden", "true");
    hero.prepend(box);
    garland(box, "img/ny/bulb.webp", { span: innerWidth < 720 ? 125 : 240, sag: innerWidth < 720 ? 9 : 13 });
  }

  // Карточка «12 месяцев» — как подарок себе на год
  const best = $(".prices__list .is-best");
  if (best) {
    const branch = document.createElement("img");
    branch.className = "ny-branch";
    branch.src = "img/ny/trimmings.webp";
    branch.alt = "";
    branch.loading = "lazy";
    best.prepend(branch);
  }

  // Подвал: пожелание от руки
  const copy = $(".foot__copy");
  if (copy) {
    const wish = document.createElement("p");
    wish.className = "ny-wish";
    wish.textContent = "Тихих праздников";
    copy.before(wish);
  }

  // Снег только на первом экране и только пока он виден. При «уменьшить движение» — нет
  if (!hero || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const canvas = document.createElement("canvas");
  canvas.className = "ny-snow";
  canvas.setAttribute("aria-hidden", "true");
  hero.prepend(canvas);
  const ctx = canvas.getContext("2d");
  let w = 0, h = 0, visible = true, running = false;
  const flakes = [];
  const resize = () => {
    const ratio = Math.min(devicePixelRatio || 1, 2);
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    canvas.width = w * ratio;
    canvas.height = h * ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  };
  resize();
  // Первый экран меняет высоту, пока грузятся шрифты и картинки: холст следует за ним,
  // иначе снежинки растягиваются в полоски
  new ResizeObserver(resize).observe(canvas);
  const count = Math.round(Math.min(w, 1400) / 14);
  for (let i = 0; i < count; i++) {
    const near = Math.random() < 0.15;
    flakes.push({
      x: Math.random() * w, y: Math.random() * h,
      r: near ? 2.4 + Math.random() * 2 : 0.8 + Math.random() * 1.2,
      v: near ? 40 + Math.random() * 20 : 14 + Math.random() * 16,
      a: near ? 0.4 : 0.55 + Math.random() * 0.3,
      sway: 8 + Math.random() * 18, phase: Math.random() * 6.28,
    });
  }
  let last = performance.now();
  const frame = (t) => {
    if (!visible || document.hidden) { running = false; return; }
    const dt = Math.min((t - last) / 1000, 0.05);
    last = t;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#f4f8f6";
    for (const f of flakes) {
      f.y += f.v * dt;
      if (f.y > h + 6) { f.y = -6; f.x = Math.random() * w; }
      ctx.globalAlpha = f.a;
      ctx.beginPath();
      ctx.arc(f.x + Math.sin(t / 2400 + f.phase) * f.sway, f.y, f.r, 0, 6.283);
      ctx.fill();
    }
    requestAnimationFrame(frame);
  };
  const start = () => {
    if (running || !visible || document.hidden) return;
    running = true;
    last = performance.now();
    requestAnimationFrame(frame);
  };
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; start(); }).observe(hero);
  document.addEventListener("visibilitychange", start);
  start();
})();
