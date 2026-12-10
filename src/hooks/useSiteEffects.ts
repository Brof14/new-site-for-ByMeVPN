import { useEffect } from 'react';

export function useSiteEffects(active: boolean) {
  useEffect(() => {
    if (!active) return;
    const root = document.documentElement;
    root.classList.add('js');
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const $$ = <T extends Element>(sel: string, scope: ParentNode = document): T[] =>
      Array.from(scope.querySelectorAll<T>(sel));

    // Элементы, которые уже показаны: их классы показа надо беречь при перерисовке
    const revealed = new WeakSet<Element>();
    const tilted = new WeakSet<Element>();

    // Fit oversized headings on narrow mobile viewports
    const overflows = (el: HTMLElement) =>
      el.scrollWidth > el.clientWidth + 1 ||
      $$<HTMLElement>('.line', el).some((line) => line.scrollWidth > line.clientWidth + 1);

    const fitText = (el: HTMLElement) => {
      el.style.fontSize = '';
      const base = parseFloat(getComputedStyle(el).fontSize);
      let size = base;
      while (overflows(el) && size > base * 0.6) {
        size -= Math.max(1, base * 0.04);
        el.style.fontSize = `${size}px`;
      }
    };

    const fitAll = () => $$<HTMLElement>('h1, h2, .bento b').forEach(fitText);
    fitAll();
    if (document.fonts) document.fonts.ready.then(fitAll);
    window.addEventListener('resize', fitAll);

    // Line-by-line heading reveal & odometer number roll
    function revealLines(title: HTMLElement) {
      const text = title.textContent || '';
      const spans = text.split(' ').map((word) => {
        const span = document.createElement('span');
        span.textContent = word;
        return span;
      });
      title.replaceChildren(...spans.flatMap((span, i) => (i ? [' ', span] : [span])));
      const lines: { top: number; words: string[] }[] = [];
      for (const span of spans) {
        const last = lines[lines.length - 1];
        if (last && last.top === span.offsetTop) last.words.push(span.textContent || '');
        else lines.push({ top: span.offsetTop, words: [span.textContent || ''] });
      }
      title.replaceChildren(
        ...lines.map((line, i) => {
          const outer = document.createElement('span');
          const inner = document.createElement('span');
          outer.className = 'line';
          inner.textContent = line.words.join(' ');
          inner.style.transitionDelay = `${i * 0.1}s`;
          outer.append(inner);
          return outer;
        }),
      );
      title.classList.add('is-split');
      void title.offsetWidth;
      title.classList.add('is-in');
      window.setTimeout(() => {
        title.textContent = text;
      }, 1600);
    }

    function rollNumber(box: HTMLElement) {
      const to = Number(box.dataset.countTo);
      const strip = document.createElement('i');
      strip.className = 'odo';
      strip.textContent = [7, 8, 9, 10].map((shift) => (to + shift) % 10).join('\n');
      box.style.width = `${box.offsetWidth}px`;
      box.style.height = `${box.offsetHeight}px`;
      box.classList.add('is-rolling');
      box.replaceChildren(strip);
      strip.addEventListener(
        'animationend',
        () => {
          box.textContent = String(to);
          box.classList.remove('is-rolling');
          box.style.width = box.style.height = '';
        },
        { once: true },
      );
    }

    const revealEl = (target: HTMLElement) => {
      if (target.hasAttribute('data-lines') && !reduceMotion) revealLines(target);
      else target.classList.add('is-in', 'is-split');
      if (!reduceMotion) $$<HTMLElement>('[data-count-to]', target).forEach(rollNumber);
      revealed.add(target);
      pending.delete(target);
      revealIo.unobserve(target);
    };

    const revealIo = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          revealEl(e.target as HTMLElement);
        }
      },
      { rootMargin: '0px 0px -8% 0px' },
    );
    const pending = new Set<HTMLElement>();
    $$<HTMLElement>('[data-reveal], [data-lines]').forEach((el) => {
      pending.add(el);
      revealIo.observe(el);
    });

    // Наблюдатель иногда не сообщает о блоке, который уже стоит на экране (например,
    // после перехода по якорю). Поэтому дополнительно проверяем экран при прокрутке.
    let sweepQueued = false;
    const sweep = () => {
      sweepQueued = false;
      const limit = window.innerHeight * 0.92;
      for (const el of Array.from(pending)) {
        const box = el.getBoundingClientRect();
        if (box.bottom > 0 && box.top < limit) revealEl(el);
      }
    };
    const onScrollSweep = () => {
      if (sweepQueued) return;
      sweepQueued = true;
      requestAnimationFrame(sweep);
    };
    window.addEventListener('scroll', onScrollSweep, { passive: true });
    window.addEventListener('resize', onScrollSweep, { passive: true });
    sweep();

    // React может переписать className у элемента (например, при смене срока подписки
    // или состояния веера). Тогда добавленные здесь классы показа исчезают, и блок
    // снова становится прозрачным. Поэтому следим за class и возвращаем их на место.
    const classObserver = new MutationObserver((records) => {
      for (const record of records) {
        const el = record.target as Element;
        if (!el.classList) continue;
        if (revealed.has(el)) {
          if (!el.classList.contains('is-in')) el.classList.add('is-in');
          if (el.hasAttribute('data-lines') && !el.classList.contains('is-split')) {
            el.classList.add('is-split');
          }
        }
        if (tilted.has(el) && !el.classList.contains('tilt')) el.classList.add('tilt');
      }
    });
    classObserver.observe(document.body, {
      attributes: true,
      attributeFilter: ['class'],
      subtree: true,
    });

    // 3D card tilt + glare on hover
    const tiltCleanups: (() => void)[] = [];
    if (!reduceMotion && window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
      for (const card of $$<HTMLElement>('.prices__list li, .bento li')) {
        card.classList.add('tilt');
        tilted.add(card);
        let box: DOMRect | null = null;
        const onEnter = () => {
          box = card.getBoundingClientRect();
          card.classList.add('is-tilting');
        };
        const onMove = (event: PointerEvent) => {
          if (!box) return;
          const x = (event.clientX - box.left) / box.width;
          const y = (event.clientY - box.top) / box.height;
          card.style.setProperty('--glare-x', `${(x * 100).toFixed(1)}%`);
          card.style.setProperty('--glare-y', `${(y * 100).toFixed(1)}%`);
          card.style.transform = `perspective(900px) rotateX(${((0.5 - y) * 7).toFixed(2)}deg) rotateY(${((x - 0.5) * 7).toFixed(2)}deg)`;
        };
        const onLeave = () => {
          card.classList.remove('is-tilting');
          card.style.transform = '';
        };
        card.addEventListener('pointerenter', onEnter);
        card.addEventListener('pointermove', onMove);
        card.addEventListener('pointerleave', onLeave);
        tiltCleanups.push(() => {
          card.removeEventListener('pointerenter', onEnter);
          card.removeEventListener('pointermove', onMove);
          card.removeEventListener('pointerleave', onLeave);
        });
      }
    }

    // Parallax frog drift
    let driftIo: IntersectionObserver | null = null;
    let onDriftScroll: (() => void) | null = null;
    if (!reduceMotion) {
      const visible = new Set<HTMLElement>();
      driftIo = new IntersectionObserver(
        (entries) => {
          for (const e of entries) {
            if (e.isIntersecting) visible.add(e.target as HTMLElement);
            else visible.delete(e.target as HTMLElement);
          }
        },
        { rootMargin: '10% 0px' },
      );
      $$<HTMLElement>('[data-drift]').forEach((el) => driftIo?.observe(el));
      let queued = false;
      onDriftScroll = () => {
        if (queued) return;
        queued = true;
        requestAnimationFrame(() => {
          queued = false;
          for (const el of visible) {
            const box = el.getBoundingClientRect();
            const shift = (box.top + box.height / 2 - window.innerHeight / 2) / window.innerHeight;
            el.style.translate = `0 ${(shift * 28).toFixed(1)}px`;
          }
        });
      };
      window.addEventListener('scroll', onDriftScroll, { passive: true });
    }

    return () => {
      window.removeEventListener('resize', fitAll);
      window.removeEventListener('scroll', onScrollSweep);
      window.removeEventListener('resize', onScrollSweep);
      revealIo.disconnect();
      classObserver.disconnect();
      tiltCleanups.forEach((fn) => fn());
      driftIo?.disconnect();
      if (onDriftScroll) window.removeEventListener('scroll', onDriftScroll);
    };
  }, [active]);
}
