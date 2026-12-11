import { useEffect, useMemo, useRef, useState } from 'react';
import { FAQ_ITEMS } from '../data/siteData';

interface FaqSectionProps {
  brandSrc: (baseSrc: string) => string;
}

const norm = (s: string) => s.toLowerCase().replace(/ё/g, 'е');

const plural = (n: number, one: string, few: string, many: string) => {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
};

function HighlightedText({ text, words }: { text: string; words: string[] }) {
  if (!words.length) return <>{text}</>;
  const n = norm(text);
  const ranges: [number, number][] = [];
  for (const w of words) {
    for (let i = n.indexOf(w); i !== -1; i = n.indexOf(w, i + w.length)) {
      ranges.push([i, i + w.length]);
    }
  }
  if (!ranges.length) return <>{text}</>;
  ranges.sort((a, b) => a[0] - b[0]);
  const merged: [number, number][] = [ranges[0]];
  for (const [s, e] of ranges.slice(1)) {
    const last = merged[merged.length - 1];
    if (s <= last[1]) last[1] = Math.max(last[1], e);
    else merged.push([s, e]);
  }
  const parts: React.ReactNode[] = [];
  let pos = 0;
  merged.forEach(([s, e], idx) => {
    if (s > pos) parts.push(text.slice(pos, s));
    parts.push(<mark key={idx}>{text.slice(s, e)}</mark>);
    pos = e;
  });
  if (pos < text.length) parts.push(text.slice(pos));
  return <>{parts}</>;
}

export function FaqSection({ brandSrc }: FaqSectionProps) {
  const [query, setQuery] = useState('');
  const [openMap, setOpenMap] = useState<Record<number, boolean>>({});
  const autoOpenedRef = useRef<Record<number, boolean>>({});
  const detailsRefs = useRef<(HTMLDetailsElement | null)[]>([]);
  const answerRefs = useRef<(HTMLDivElement | null)[]>([]);

  const words = useMemo(
    () =>
      norm(query)
        .split(/\s+/)
        .filter((w) => w.length > 1),
    [query],
  );

  const matches = useMemo(
    () =>
      FAQ_ITEMS.map((item) => {
        const ok = words.every((w) => norm(`${item.q} ${item.a}`).includes(w));
        const inAnswer = ok && words.length > 0 && words.some((w) => norm(item.a).includes(w));
        return { ok, inAnswer };
      }),
    [words],
  );

  const shownCount = matches.filter((m) => m.ok).length;

  // Auto-open items where search matched inside answer
  useEffect(() => {
    setOpenMap((prev) => {
      const next = { ...prev };
      matches.forEach((m, i) => {
        if (words.length) {
          if (m.inAnswer && !next[i]) {
            autoOpenedRef.current[i] = true;
            next[i] = true;
          }
        } else if (autoOpenedRef.current[i]) {
          next[i] = false;
          autoOpenedRef.current[i] = false;
        }
      });
      return next;
    });
  }, [matches, words.length]);

  const handleToggle = (index: number, e: React.MouseEvent) => {
    e.preventDefault();
    const item = detailsRefs.current[index];
    const answer = answerRefs.current[index];
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!item || !answer || reduceMotion || !answer.animate) {
      setOpenMap((prev) => ({ ...prev, [index]: !prev[index] }));
      return;
    }
    const opening = !item.open;
    for (const running of answer.getAnimations()) running.cancel();
    item.open = true;
    const height = `${answer.offsetHeight}px`;
    const motion = answer.animate(
      { height: opening ? ['0px', height] : [height, '0px'], opacity: opening ? [0, 1] : [1, 0] },
      { duration: 360, easing: 'cubic-bezier(.2, .8, .2, 1)' },
    );
    if (!opening) {
      motion.onfinish = () => {
        item.open = false;
        setOpenMap((prev) => ({ ...prev, [index]: false }));
      };
    } else {
      setOpenMap((prev) => ({ ...prev, [index]: true }));
    }
  };

  const countText =
    words.length && shownCount
      ? `Нашли ${shownCount} ${plural(shownCount, 'ответ', 'ответа', 'ответов')}`
      : '';

  return (
    <section className="faq" id="faq">
      <p className="eyebrow" data-reveal>
        Вопросы
      </p>
      <h2 data-lines>Коротко о&nbsp;главном</h2>
      <input
        className="search"
        type="search"
        placeholder="Найти ответ"
        autoComplete="off"
        aria-label="Поиск по вопросам"
        data-faq-search
        data-reveal
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <p className="faq__count" data-faq-count aria-live="polite">
        {countText}
      </p>

      <div className="faq__list" data-faq-list>
        {FAQ_ITEMS.map((item, i) => (
          <details
            key={item.q}
            ref={(el) => {
              detailsRefs.current[i] = el;
            }}
            className="qa"
            hidden={!matches[i].ok}
            open={Boolean(openMap[i])}
          >
            <summary onClick={(e) => handleToggle(i, e)}>
              <HighlightedText text={item.q} words={words} />
            </summary>
            <div
              className="qa__a"
              ref={(el) => {
                answerRefs.current[i] = el;
              }}
            >
              <p>
                <HighlightedText text={item.a} words={words} />
              </p>
            </div>
          </details>
        ))}
      </div>

      <div className="faq__empty" data-faq-empty hidden={!(words.length && shownCount === 0)}>
        <img src={brandSrc('/img/bymevpn-logo.png')} alt="Логотип ByMeVPN" width={128} height={128} loading="lazy" />
        <p>
          Такого вопроса пока нет.
          <br />
          <a href="https://t.me/ByMeVPNSupportBot">Спросите в&nbsp;поддержке</a>
        </p>
      </div>
    </section>
  );
}
