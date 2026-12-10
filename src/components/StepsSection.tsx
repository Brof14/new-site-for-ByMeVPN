import { useEffect, useRef, useState } from 'react';
import { OS_TABS, type OsKey, PANELS_BY_OS, STEPS_BY_OS } from '../data/siteData';

interface StepsSectionProps {
  frogSrc: (baseSrc: string) => string;
}

function detectOS(): OsKey | null {
  const ua = navigator.userAgent;
  if (/SMART-TV|SmartTV|Android TV|GoogleTV|AFT[A-Z]|BRAVIA|Tizen|Web0S|webOS/i.test(ua)) return 'tv';
  if (/Android/i.test(ua)) return 'android';
  if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1)) return 'ios';
  if (/Windows/i.test(ua)) return 'windows';
  if (/Macintosh|Mac OS X/i.test(ua)) return 'mac';
  if (/Linux/i.test(ua) && !/CrOS/i.test(ua)) return 'linux';
  return null;
}

const STEP_FROGS = [
  { src: '/img/frog-sleep.webp', w: 860, h: 613, delay: '' },
  { src: '/img/frog-wave.webp', w: 674, h: 861, delay: 'd1' },
  { src: '/img/frog-jump.webp', w: 811, h: 860, delay: 'd2' },
];

export function StepsSection({ frogSrc }: StepsSectionProps) {
  const [selectedOs, setSelectedOs] = useState<OsKey>(() => detectOS() ?? 'ios');
  const [detected] = useState<boolean>(() => detectOS() !== null);
  const [winArm64, setWinArm64] = useState(false);
  const [thumbLive, setThumbLive] = useState(false);
  const [thumbStyle, setThumbStyle] = useState<React.CSSProperties>({});

  const tabsRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLOListElement>(null);
  const stepItemRefs = useRef<(HTMLLIElement | null)[]>([]);

  // Check Windows ARM64
  useEffect(() => {
    const nav = navigator as Navigator & {
      userAgentData?: { getHighEntropyValues?: (hints: string[]) => Promise<{ architecture?: string }> };
    };
    if (nav.userAgentData?.getHighEntropyValues && /Windows/i.test(navigator.userAgent)) {
      nav.userAgentData
        .getHighEntropyValues(['architecture'])
        .then((v) => {
          if (v.architecture === 'arm') setWinArm64(true);
        })
        .catch(() => {});
    }
  }, []);

  // Position sliding white tab thumb
  useEffect(() => {
    const place = () => {
      const box = tabsRef.current;
      if (!box) return;
      const tab = box.querySelector<HTMLElement>(`[data-os="${selectedOs}"]`);
      if (!tab) return;
      setThumbStyle({
        width: `${tab.offsetWidth}px`,
        height: `${tab.offsetHeight}px`,
        transform: `translate(${tab.offsetLeft}px, ${tab.offsetTop}px)`,
      });
    };
    place();
    window.addEventListener('resize', place);
    if (document.fonts) document.fonts.ready.then(place);
    const raf = requestAnimationFrame(() => setThumbLive(true));
    return () => {
      window.removeEventListener('resize', place);
      cancelAnimationFrame(raf);
    };
  }, [selectedOs]);

  // Scroll-driven step progress line & lit numbers
  useEffect(() => {
    const list = listRef.current;
    if (!list || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    list.classList.add('is-live');
    const items = Array.from(list.querySelectorAll('li'));
    let waiting = false;

    const grow = () => {
      waiting = false;
      const box = list.getBoundingClientRect();
      const done = Math.max(
        Math.min((window.innerHeight * 0.8 - box.top) / (box.height + window.innerHeight * 0.25), 1),
        0,
      );
      list.style.setProperty('--done', done.toFixed(3));
      items.forEach((step, index) => step.classList.toggle('is-lit', done > (index + 0.15) / items.length));
    };

    const onScroll = () => {
      if (waiting) return;
      waiting = true;
      requestAnimationFrame(grow);
    };

    grow();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const selectTab = (os: OsKey, focus = false) => {
    if (os === selectedOs) return;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (!reduceMotion && thumbLive) {
      stepItemRefs.current.forEach((item, index) => {
        if (!item?.animate) return;
        item.animate(
          { opacity: [1, 0], filter: ['blur(0)', 'blur(4px)'] },
          { duration: 140, easing: 'ease-in' },
        ).onfinish = () => {
          item.animate(
            { opacity: [0, 1], filter: ['blur(4px)', 'blur(0)'] },
            { duration: 260, delay: index * 50, easing: 'ease-out', fill: 'backwards' },
          );
        };
      });
    }

    setSelectedOs(os);
    const box = tabsRef.current;
    const tab = box?.querySelector<HTMLButtonElement>(`[data-os="${os}"]`);
    if (box && tab) {
      if (focus) tab.focus();
      const tr = tab.getBoundingClientRect();
      const br = box.getBoundingClientRect();
      if (tr.left < br.left || tr.right > br.right) {
        box.scrollLeft += tr.left - br.left - 20;
      }
    }
  };

  const steps = STEPS_BY_OS[selectedOs];

  return (
    <section className="steps" id="steps">
      <p className="eyebrow" data-reveal>
        Подключение
      </p>
      <h2 data-lines>Три шага, одна минута</h2>
      <div className="steps__device" data-reveal>
        <div className="tabs" role="tablist" aria-label="Устройство" ref={tabsRef}>
          <i className={`tabs__thumb${thumbLive ? ' is-live' : ''}`} aria-hidden="true" style={thumbStyle} />
          {OS_TABS.map((tab, i) => {
            const on = selectedOs === tab.id;
            return (
              <button
                key={tab.id}
                className="tab"
                role="tab"
                id={`tab-${tab.id}`}
                aria-controls={`panel-${tab.id}`}
                aria-selected={on}
                tabIndex={on ? 0 : -1}
                data-os={tab.id}
                onClick={() => selectTab(tab.id)}
                onKeyDown={(e) => {
                  const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
                  if (!d) return;
                  e.preventDefault();
                  selectTab(OS_TABS[(i + d + OS_TABS.length) % OS_TABS.length].id, true);
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
        <p className="happ__detected" data-detected hidden={!detected}>
          Выбрали ваше устройство
        </p>
      </div>

      <ol className="steps__list" ref={listRef}>
        {steps.map((step, index) => {
          const frog = STEP_FROGS[index];
          return (
            <li
              key={index}
              ref={(el) => {
                stepItemRefs.current[index] = el;
              }}
              data-reveal
              className={frog.delay || undefined}
            >
              <img
                className="steps__frog"
                src={frogSrc(frog.src)}
                alt=""
                width={frog.w}
                height={frog.h}
                loading="lazy"
                data-drift
              />
              <span className="num">0{index + 1}</span>
              <h3 data-step-title>{step.title}</h3>
              <p data-step-text>{step.text}</p>
            </li>
          );
        })}
      </ol>

      <div className="happ" id="devices" data-reveal>
        <div className="happ__head">
          <h3>Скачать приложение</h3>
        </div>
        {OS_TABS.map((tab) => {
          const links = PANELS_BY_OS[tab.id];
          return (
            <div
              key={tab.id}
              className="panel"
              role="tabpanel"
              id={`panel-${tab.id}`}
              aria-labelledby={`tab-${tab.id}`}
              data-panel={tab.id}
              hidden={selectedOs !== tab.id}
            >
              {links.map((item) => {
                const href =
                  item.isWinApp && winArm64
                    ? '/windows/ByMeVPN-Setup-arm64.exe'
                    : item.href.startsWith('/')
                      ? `https://bymevpn.duckdns.org${item.href}`
                      : item.href;
                const note =
                  item.isWinApp && winArm64 ? 'Наше приложение, Windows на\u00a0ARM' : item.note;
                return (
                  <a
                    key={item.name + item.href}
                    className="store"
                    href={href}
                    rel={item.external || item.href.startsWith('http') ? 'noopener' : undefined}
                    target={item.external ? '_blank' : undefined}
                  >
                    <span>{item.name}</span>
                    <small>{note}</small>
                  </a>
                );
              })}
            </div>
          );
        })}
      </div>
    </section>
  );
}
