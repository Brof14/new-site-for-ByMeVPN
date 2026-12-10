import { useEffect, useRef, useState } from 'react';

interface HeroProps {
  isHoliday: boolean;
  heroStage: string;
}

const PHONE_SCREENS = [
  {
    src: '/img/bymevpn-app-home.svg?v=1',
    alt: 'Главный экран ByMeVPN в фирменных navy, blue и cyan цветах',
    eager: true,
  },
  {
    src: '/img/bymevpn-app-pay.svg?v=1',
    alt: 'Выбор срока подписки с ценой в день',
  },
  {
    src: '/img/bymevpn-app-notices.svg?v=1',
    alt: 'Лента уведомлений: оплаты, подарки и напоминания',
  },
  {
    src: '/img/bymevpn-app-connect.svg?v=1',
    alt: 'Подключение: Happ и добавление подписки одной кнопкой',
  },
];

interface BulbData {
  left: number;
  top: number;
  tilt: string;
  i: number;
}

export function Hero({ isHoliday, heroStage }: HeroProps) {
  const heroRef = useRef<HTMLElement>(null);
  const deviceRef = useRef<HTMLDivElement>(null);
  const garlandRef = useRef<HTMLDivElement>(null);
  const snowRef = useRef<HTMLCanvasElement>(null);

  const [activeScreen, setActiveScreen] = useState(0);
  const [zoomed, setZoomed] = useState(false);
  const [frogAnimatedSrc, setFrogAnimatedSrc] = useState<string | null>(null);
  const [garlandData, setGarlandData] = useState<{
    viewBox: string;
    pathD: string;
    bulbs: BulbData[];
  } | null>(null);

  // Cycle phone screenshots every 3.2s
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const id = window.setInterval(() => {
      if (document.hidden || !document.documentElement.classList.contains('is-ready')) return;
      setActiveScreen((prev) => (prev + 1) % PHONE_SCREENS.length);
    }, 3200);
    return () => clearInterval(id);
  }, []);

  // Load animated frog when not holiday & not thrifty network
  useEffect(() => {
    if (isHoliday) return;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } })
      .connection;
    const thrifty = conn && (conn.saveData || /2g|3g/.test(conn.effectiveType || ''));
    if (reduceMotion || thrifty) return;

    const loadAnim = () => {
      const img = new Image();
      img.onload = () => setFrogAnimatedSrc('/img/frog-play.webp');
      img.src = '/img/frog-play.webp';
    };
    if (document.readyState === 'complete') loadAnim();
    else {
      window.addEventListener('load', loadAnim, { once: true });
      return () => window.removeEventListener('load', loadAnim);
    }
  }, [isHoliday]);

  // Phone scroll tilt
  useEffect(() => {
    const phone = deviceRef.current;
    if (!phone || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let shown = -1;
    let queued = false;
    let timer = 0;

    const follow = () => {
      queued = false;
      const progress = Math.min(window.scrollY / (window.innerHeight * 0.55), 1);
      if (progress === shown) return;
      shown = progress;
      phone.style.setProperty('--p', progress.toFixed(3));
      phone.classList.add('is-following');
      clearTimeout(timer);
      timer = window.setTimeout(() => phone.classList.remove('is-following'), 220);
    };

    const onScroll = () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(follow);
    };

    follow();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      clearTimeout(timer);
    };
  }, []);

  // Holiday garland
  useEffect(() => {
    if (!isHoliday) {
      setGarlandData(null);
      return;
    }
    const draw = () => {
      const box = garlandRef.current;
      if (!box) return;
      const w = box.clientWidth;
      const h = box.clientHeight || 84;
      if (!w) return;
      const spanTarget = window.innerWidth < 720 ? 125 : 240;
      const sag = window.innerWidth < 720 ? 9 : 13;
      const swags = Math.max(2, Math.round(w / spanTarget));
      const span = w / swags;
      const top = 3;
      let d = `M -4 ${top}`;
      const bulbs: BulbData[] = [];
      let n = 0;
      for (let s = 0; s < swags; s++) {
        const x0 = s * span;
        const x1 = x0 + span;
        const cx = x0 + span / 2;
        d += ` Q ${cx} ${top + sag * 2} ${x1} ${top}`;
        for (const t of [0.3, 0.7]) {
          const x = (1 - t) ** 2 * x0 + 2 * (1 - t) * t * cx + t * t * x1;
          const y = (1 - t) ** 2 * top + 2 * (1 - t) * t * (top + sag * 2) + t * t * top;
          const slope = 2 * (1 - t) * (sag * 2) - 2 * t * (sag * 2);
          bulbs.push({
            left: x,
            top: y,
            tilt: `${(Math.atan2(slope, span) * 57.3 * 0.5).toFixed(1)}deg`,
            i: n++,
          });
        }
      }
      d += ` L ${w + 4} ${top}`;
      setGarlandData({ viewBox: `0 0 ${w} ${h}`, pathD: d, bulbs });
    };
    draw();
    window.addEventListener('resize', draw);
    return () => window.removeEventListener('resize', draw);
  }, [isHoliday]);

  // Holiday snow canvas
  useEffect(() => {
    if (!isHoliday || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const canvas = snowRef.current;
    const hero = heroRef.current;
    if (!canvas || !hero) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let w = 0;
    let h = 0;
    let visible = true;
    let running = false;
    let rafId = 0;

    const resize = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = w * ratio;
      canvas.height = h * ratio;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const count = Math.round(Math.min(w, 1400) / 14);
    const flakes = Array.from({ length: count }, () => {
      const near = Math.random() < 0.15;
      return {
        x: Math.random() * w,
        y: Math.random() * h,
        r: near ? 2.4 + Math.random() * 2 : 0.8 + Math.random() * 1.2,
        v: near ? 40 + Math.random() * 20 : 14 + Math.random() * 16,
        a: near ? 0.4 : 0.55 + Math.random() * 0.3,
        sway: 8 + Math.random() * 18,
        phase: Math.random() * 6.28,
      };
    });

    let last = performance.now();
    const frame = (t: number) => {
      if (!visible || document.hidden) {
        running = false;
        return;
      }
      const dt = Math.min((t - last) / 1000, 0.05);
      last = t;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#f4f8f6';
      for (const f of flakes) {
        f.y += f.v * dt;
        if (f.y > h + 6) {
          f.y = -6;
          f.x = Math.random() * w;
        }
        ctx.globalAlpha = f.a;
        ctx.beginPath();
        ctx.arc(f.x + Math.sin(t / 2400 + f.phase) * f.sway, f.y, f.r, 0, 6.283);
        ctx.fill();
      }
      rafId = requestAnimationFrame(frame);
    };

    const start = () => {
      if (running || !visible || document.hidden) return;
      running = true;
      last = performance.now();
      rafId = requestAnimationFrame(frame);
    };

    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      start();
    });
    io.observe(hero);
    document.addEventListener('visibilitychange', start);
    start();

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      io.disconnect();
      document.removeEventListener('visibilitychange', start);
    };
  }, [isHoliday]);

  const handleDeviceClick = () => {
    if (window.matchMedia('(hover: none)').matches) {
      setZoomed((z) => !z);
    }
  };

  return (
    <section className="hero" id="top" ref={heroRef}>
      {isHoliday && <canvas ref={snowRef} className="ny-snow" aria-hidden="true" />}
      {isHoliday && (
        <div ref={garlandRef} className="ny-garland" aria-hidden="true">
          {garlandData && (
            <>
              <svg viewBox={garlandData.viewBox}>
                <path className="ny-cord" d={garlandData.pathD} />
              </svg>
              {garlandData.bulbs.map((b) => (
                <span
                  key={b.i}
                  className="ny-bulb"
                  style={
                    {
                      left: `${b.left}px`,
                      top: `${b.top}px`,
                      '--tilt': b.tilt,
                      '--i': String(b.i),
                    } as React.CSSProperties
                  }
                >
                  <i />
                  <img src="/img/ny/bulb.webp" alt="" />
                </span>
              ))}
            </>
          )}
        </div>
      )}

      <div className="hero__text">
        <h1 className="hero__brand">
          <img
            className="hero__mark"
            src="/img/frog-head.webp"
            alt=""
            width={320}
            height={320}
            fetchPriority="high"
          />
          <span className="line">
            <span>
              ByMe<i>VPN</i>
            </span>
          </span>
        </h1>
        <p className="lead" data-hero-in>
          Подключение за&nbsp;минуту прямо в&nbsp;Telegram. Без&nbsp;анкет и&nbsp;без автосписаний. Первые три
          дня&nbsp;— бесплатно.
        </p>
        <div className="hero__cta" data-hero-in>
          <a className="btn" href="https://t.me/ByMeVPNbot?start=site">
            Попробовать бесплатно
          </a>
          <a className="link" href="#steps">
            Как подключить
          </a>
          <a className="link" href="/app/?demo" target="_blank" rel="noopener">
            Посмотреть приложение
          </a>
        </div>
        <a className="hero__qr" href="https://t.me/ByMeVPNbot?start=site" data-hero-in>
          <img
            src="/img/qr-bot.png?v=1"
            alt="QR-код: открыть бота в Telegram"
            width={440}
            height={440}
            loading="lazy"
          />
          <span>
            Наведите камеру телефона:
            <br />
            бот откроется сразу
          </span>
        </a>
      </div>

      <div className="hero__device" data-hero-device>
        <div
          ref={deviceRef}
          className={`device${zoomed ? ' is-zoomed' : ''}`}
          data-device
          onClick={handleDeviceClick}
        >
          <div className="device__tilt">
            <div className="phone">
              <div className="phone__screen" data-phone-screen>
                <span className="phone__status" aria-hidden="true">
                  <b>9:41</b>
                  <i />
                </span>
                {PHONE_SCREENS.map((screen, idx) => (
                  <img
                    key={screen.src}
                    className={idx === activeScreen ? 'is-active' : undefined}
                    src={screen.src}
                    alt={screen.alt}
                    width={600}
                    height={1298}
                    fetchPriority={screen.eager ? 'high' : undefined}
                    loading={screen.eager ? undefined : 'lazy'}
                  />
                ))}
                <span className="phone__island" aria-hidden="true" />
              </div>
            </div>
          </div>
          {isHoliday ? (
            <img
              className="hero__frog is-ny"
              src={`/img/ny/${heroStage || 'card'}.webp`}
              alt="Лягушка Ларго готовится к Новому году"
              width={305}
              height={334}
            />
          ) : (
            <img
              className="hero__frog"
              src={frogAnimatedSrc || '/img/frog-play-still.webp'}
              alt="Лягушка Ларго играет на лютне"
              width={305}
              height={334}
            />
          )}
        </div>
      </div>
    </section>
  );
}
