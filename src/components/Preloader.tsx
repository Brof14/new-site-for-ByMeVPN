import { useEffect, useRef, useState } from 'react';

export function Preloader() {
  const [removed, setRemoved] = useState(false);
  const preloaderRef = useRef<HTMLDivElement>(null);
  const countRef = useRef<HTMLElement>(null);
  const barRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const root = document.documentElement;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const preloader = preloaderRef.current;

    const firstVisit = () => {
      try {
        const seen = sessionStorage.getItem('bymevpn:seen');
        sessionStorage.setItem('bymevpn:seen', '1');
        return !seen;
      } catch {
        return true;
      }
    };

    const ready = () => root.classList.add('is-ready');

    if (!preloader || reduceMotion || !firstVisit()) {
      ready();
      setRemoved(true);
      return;
    }

    let left = false;
    const leave = () => {
      if (left || !preloader) return;
      left = true;
      if (countRef.current) countRef.current.textContent = '100';
      if (barRef.current) barRef.current.style.transform = 'scaleX(1)';
      preloader.classList.add('is-leaving');
      root.classList.add('is-revealing');

      const screen = document.querySelector('[data-phone-screen]');
      const r = screen?.getBoundingClientRect();
      const radius = screen ? parseFloat(getComputedStyle(screen).borderTopLeftRadius) || 40 : 40;
      const fade = () =>
        preloader
          .animate([{ opacity: 1 }, { opacity: 0 }], {
            duration: 450,
            easing: 'ease-out',
            fill: 'forwards',
          })
          .finished.then(() => setRemoved(true));

      if (!preloader.animate || !r || r.bottom <= 0 || r.top >= window.innerHeight) {
        ready();
        fade();
        return;
      }
      const target =
        `inset(${Math.max(r.top, 0)}px ${Math.max(window.innerWidth - r.right, 0)}px ` +
        `${Math.max(window.innerHeight - r.bottom, 0)}px ${Math.max(r.left, 0)}px round ${radius}px)`;
      preloader
        .animate([{ clipPath: 'inset(0px 0px 0px 0px round 0px)' }, { clipPath: target }], {
          duration: 800,
          delay: 200,
          easing: 'cubic-bezier(.76, 0, .24, 1)',
          fill: 'forwards',
        })
        .finished.then(() => {
          ready();
          fade();
        });
    };

    preloader.style.animation = 'none';
    const heroImgs = Array.from(document.querySelectorAll<HTMLImageElement>('.hero img[fetchpriority]'));
    const waits: Promise<unknown>[] = [
      document.fonts ? document.fonts.ready : Promise.resolve(),
      ...heroImgs.map((img) =>
        img.complete
          ? Promise.resolve()
          : new Promise<void>((resolve) => {
              img.addEventListener('load', () => resolve(), { once: true });
              img.addEventListener('error', () => resolve(), { once: true });
            }),
      ),
    ];

    let loaded = 0;
    waits.forEach((w) => w.then(() => loaded++));
    const start = performance.now();
    let shown = 0;
    let rafId = 0;

    const frame = (now: number) => {
      if (left) return;
      const byTime = Math.min((now - start) / 900, 1);
      const target = 100 * Math.min(byTime, loaded === waits.length ? 1 : 0.92);
      shown += (target - shown) * 0.14;
      if (countRef.current) countRef.current.textContent = String(Math.min(Math.round(shown), 100));
      if (barRef.current) barRef.current.style.transform = `scaleX(${shown / 100})`;
      if (shown > 99.4) leave();
      else rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    const maxTimer = window.setTimeout(leave, 2500);

    return () => {
      cancelAnimationFrame(rafId);
      clearTimeout(maxTimer);
    };
  }, []);

  if (removed) return null;

  return (
    <div className="preloader" ref={preloaderRef} data-preloader aria-hidden="true">
      <p className="preloader__word" aria-label="ByMeVPN">
        <span>B</span>
        <span>y</span>
        <span>M</span>
        <span>e</span>
        <span>V</span>
        <span>P</span>
        <span>N</span>
      </p>
      <p className="preloader__count">
        <b ref={countRef} data-count>
          0
        </b>
        <span>%</span>
      </p>
      <span className="preloader__bar">
        <i ref={barRef} data-bar />
      </span>
    </div>
  );
}
