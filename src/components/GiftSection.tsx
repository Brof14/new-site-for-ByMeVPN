import { useEffect, useRef, useState } from 'react';
import { GIFT_CARDS } from '../data/siteData';

interface GiftSectionProps {
  frogSrc: (baseSrc: string) => string;
}

export function GiftSection({ frogSrc }: GiftSectionProps) {
  const fanRef = useRef<HTMLDivElement>(null);
  const [fanOpen, setFanOpen] = useState(false);
  const [flippedMap, setFlippedMap] = useState<Record<number, boolean>>({});

  useEffect(() => {
    const fan = fanRef.current;
    if (!fan) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        setFanOpen(entry.isIntersecting);
        if (!entry.isIntersecting) setFlippedMap({});
      },
      { rootMargin: '-25% 0px -25% 0px' },
    );
    io.observe(fan);
    return () => io.disconnect();
  }, []);

  const handleCardClick = (index: number, e: React.MouseEvent) => {
    e.stopPropagation();
    if (fanOpen) {
      setFlippedMap((prev) => ({ ...prev, [index]: !prev[index] }));
    } else if (window.matchMedia('(hover: none)').matches) {
      setFanOpen(true);
    }
  };

  return (
    <section className="giftcards" id="gift">
      <p className="eyebrow" data-reveal>
        Подарок
      </p>
      <h2 data-lines>Подарите LargoVPN</h2>
      <p className="giftcards__lead" data-reveal>
        Четыре дизайна и&nbsp;пожелание на&nbsp;обороте. Получатель открывает карту и&nbsp;активирует её сам.
      </p>

      <div
        ref={fanRef}
        className={`fan${fanOpen ? ' is-open' : ''}`}
        data-fan
        data-reveal
        onClick={() => {
          if (window.matchMedia('(hover: none)').matches) setFanOpen((o) => !o);
        }}
      >
        {GIFT_CARDS.map((card, index) => (
          <article
            key={card.variant}
            className={`fcard fcard--${card.variant}${flippedMap[index] ? ' is-flipped' : ''}`}
            tabIndex={0}
            aria-label="Подарочная карта: перевернуть"
            onClick={(e) => handleCardClick(index, e)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                setFanOpen(true);
                setFlippedMap((prev) => ({ ...prev, [index]: !prev[index] }));
              }
            }}
          >
            <div className="fcard__inner">
              <div className="fcard__face">
                <div className="fcard__top">
                  <span className="logo">
                    Largo<span>VPN</span>
                  </span>
                  <i className="fcard__chip" />
                </div>
                <img
                  src={frogSrc(card.frog)}
                  alt=""
                  width={card.width}
                  height={card.height}
                  loading="lazy"
                />
                <div className="fcard__text">
                  <small>{card.label}</small>
                  <b>{card.term}</b>
                </div>
              </div>
              <div className="fcard__face fcard__back" aria-hidden="true">
                <i className="fcard__stripe" />
                <p className="fcard__wish">{card.wish}</p>
                <span className="logo">
                  Largo<span>VPN</span>
                </span>
              </div>
            </div>
          </article>
        ))}
      </div>

      <div className="giftcards__cta" data-reveal>
        <a className="btn" href="https://t.me/largovpnsbot?start=site">
          Подарить в&nbsp;боте
        </a>
      </div>
    </section>
  );
}
