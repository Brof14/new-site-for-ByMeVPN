// Новогоднее оформление мини-приложения: гирлянда в шапке, лёгкий снег, отсчёт до Нового года
// и Ларго, который наряжается к празднику (каждую неделю своя картинка из /img/ny).
// Включается само с 1 декабря по 14 января по дате телефона, как бот (bot/season.py).
// Чтобы выключить раньше — поставить OFF = true. Стили — holiday.css, всё под html.ny.
// Для проверки: ?ny=2026-12-31 — показать как в этот день, ?ny=off — без оформления.
(function () {
  "use strict";
  const OFF = false;
  const FIRST = [2026, 11, 1]; // месяцы с нуля: 11 — декабрь
  const LAST = [2027, 0, 14];
  const NEW_YEAR = new Date(2027, 0, 1);

  // Ларго наряжается: с какого дня какая картинка
  const STAGES = [
    [[2026, 11, 1], "connect"],
    [[2026, 11, 8], "card"],
    [[2026, 11, 16], "hero"],
    [[2026, 11, 24], "gift"],
    [[2027, 0, 1], "footer"],
  ];

  const param = new URLSearchParams(location.search).get("ny");
  if (OFF || param === "off") return;
  const day = (parts) => new Date(parts[0], parts[1], parts[2]);
  let now = () => new Date();
  if (param && /^\d{4}-\d\d-\d\d$/.test(param)) {
    const [y, m, d] = param.split("-").map(Number);
    const shift = new Date(y, m - 1, d, 20, 0) - new Date();
    now = () => new Date(Date.now() + shift);
  }
  const today = now();
  if (today < day(FIRST) || today >= new Date(day(LAST).getTime() + 86400000)) return;

  const stage = STAGES.filter(([from]) => today >= day(from)).pop();
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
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
  // app.js берёт отсюда лягушку для главной и новогоднюю подарочную карту
  window.largoHoliday = { frog: `/img/ny/${stage[1]}.webp` };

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

  const words = (n, one, few, many) => {
    const t = n % 100, u = n % 10;
    return t > 10 && t < 20 ? many : u === 1 ? one : u > 1 && u < 5 ? few : many;
  };

  // Отсчёт: дни, в последний день — часы и минуты, после полуночи — поздравление
  function countdown(box) {
    const big = box.querySelector("b");
    const small = box.querySelector("span");
    const tick = () => {
      const left = NEW_YEAR - now();
      if (left <= 0) {
        big.textContent = "2027";
        small.textContent = "С Новым годом!";
        return;
      }
      if (left < 86400000) {
        const h = Math.floor(left / 3600000);
        const m = Math.floor((left % 3600000) / 60000);
        big.textContent = `${h}:${String(m).padStart(2, "0")}`;
        small.textContent = "до Нового года";
      } else {
        const days = Math.ceil(left / 86400000);
        big.textContent = String(days);
        small.textContent = `${words(days, "день", "дня", "дней")} до Нового года`;
      }
      setTimeout(tick, 30000);
    };
    tick();
  }

  // Снег: мало мелких хлопьев, сквозь них всё нажимается. На фоне вкладки и при «уменьшить движение» — нет
  function snow() {
    const canvas = document.createElement("canvas");
    canvas.className = "ny-snow";
    canvas.setAttribute("aria-hidden", "true");
    document.body.prepend(canvas);
    const ctx = canvas.getContext("2d");
    let w = 0, h = 0, ratio = 1;
    const flakes = [];
    const resize = () => {
      ratio = Math.min(devicePixelRatio || 1, 2);
      w = innerWidth;
      h = innerHeight;
      canvas.width = w * ratio;
      canvas.height = h * ratio;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    };
    resize();
    addEventListener("resize", resize);
    const count = Math.round(Math.min(w, 480) / 12);
    for (let i = 0; i < count; i++) {
      const near = Math.random() < 0.18;
      flakes.push({
        x: Math.random() * w, y: Math.random() * h,
        r: near ? 2.2 + Math.random() * 1.6 : 0.8 + Math.random() * 1.1,
        v: near ? 34 + Math.random() * 18 : 14 + Math.random() * 14,
        a: near ? 0.45 : 0.6 + Math.random() * 0.3,
        sway: 8 + Math.random() * 16, phase: Math.random() * 6.28,
      });
    }
    let last = performance.now();
    const frame = (t) => {
      const dt = Math.min((t - last) / 1000, 0.05);
      last = t;
      ctx.clearRect(0, 0, w, h);
      for (const f of flakes) {
        f.y += f.v * dt;
        if (f.y > h + 6) { f.y = -6; f.x = Math.random() * w; }
        const x = f.x + Math.sin(t / 2400 + f.phase) * f.sway;
        ctx.globalAlpha = f.a;
        ctx.beginPath();
        ctx.arc(x, f.y, f.r, 0, 6.283);
        ctx.fillStyle = "#f4f8f6";
        ctx.fill();
      }
      if (!document.hidden) requestAnimationFrame(frame);
    };
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) { last = performance.now(); requestAnimationFrame(frame); }
    });
    requestAnimationFrame(frame);
  }

  document.addEventListener("DOMContentLoaded", () => {
    const app = document.querySelector("[data-app]");
    const box = document.createElement("div");
    box.className = "ny-garland";
    box.setAttribute("aria-hidden", "true");
    app.prepend(box);
    garland(box, "/img/ny/bulb.webp", { span: 150, sag: 8 });

    const pass = document.querySelector('[data-view="home"] [data-pass]');
    if (pass) {
      const box = document.createElement("div");
      box.className = "ny-count";
      box.innerHTML = "<b></b><span></span>";
      pass.before(box);
      countdown(box);
      const flake = document.createElement("i");
      flake.className = "ny-flake";
      flake.setAttribute("aria-hidden", "true");
      pass.querySelector(".pass__front").append(flake);
    }
    if (!reduceMotion) snow();
  });
})();
