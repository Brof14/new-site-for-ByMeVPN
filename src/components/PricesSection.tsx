import { useRef, useState } from 'react';
import { TARIFFS, TIER_NAMES, type TierColor } from '../data/siteData';

interface PricesSectionProps {
  isHoliday: boolean;
  frogSrc: (baseSrc: string) => string;
}

export function PricesSection({ isHoliday, frogSrc }: PricesSectionProps) {
  const [pickedIndex, setPickedIndex] = useState(3); // 12 months default
  const [sheenKey, setSheenKey] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [spinning, setSpinning] = useState(false);

  const spinRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const turnRef = useRef<{
    id: number;
    x: number;
    y: number;
    base: number;
    angle: number;
    moved: boolean;
    lastX: number;
    lastTime: number;
    speed: number;
  } | null>(null);
  const spunRef = useRef(false);

  const picked = TARIFFS[pickedIndex];
  const tier: TierColor = picked.term;

  const selectTerm = (index: number) => {
    if (index === pickedIndex) return;
    if (TARIFFS[index].term !== tier) {
      setSheenKey((k) => k + 1);
    }
    setPickedIndex(index);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    turnRef.current = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      base: flipped ? 180 : 0,
      angle: 0,
      moved: false,
      lastX: e.clientX,
      lastTime: e.timeStamp,
      speed: 0,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const turn = turnRef.current;
    const spinEl = spinRef.current;
    const innerEl = innerRef.current;
    if (!turn || e.pointerId !== turn.id || !spinEl || !innerEl) return;

    const dx = e.clientX - turn.x;
    if (!turn.moved) {
      if (Math.abs(dx) < 8) {
        if (Math.abs(e.clientY - turn.y) > 8) turnRef.current = null;
        return;
      }
      turn.moved = true;
      spinEl.setPointerCapture(turn.id);
      setSpinning(true);
    }
    turn.angle = turn.base + (dx / spinEl.offsetWidth) * 180;
    turn.speed = (e.clientX - turn.lastX) / Math.max(e.timeStamp - turn.lastTime, 1);
    turn.lastX = e.clientX;
    turn.lastTime = e.timeStamp;
    innerEl.style.transform = `rotateY(${turn.angle}deg)`;
  };

  const endTurn = () => {
    const turn = turnRef.current;
    const innerEl = innerRef.current;
    if (!turn) return;
    const { moved, angle, speed } = turn;
    turnRef.current = null;
    if (!moved || !innerEl) return;

    spunRef.current = true;
    window.setTimeout(() => {
      spunRef.current = false;
    }, 80);
    setSpinning(false);

    const target = Math.round((angle + speed * 240) / 180) * 180;
    innerEl.style.transform = `rotateY(${target}deg)`;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.setTimeout(
      () => {
        if (!innerRef.current) return;
        innerRef.current.style.transition = 'none';
        innerRef.current.style.transform = '';
        setFlipped(Math.abs(target % 360) === 180);
        void innerRef.current.offsetWidth;
        innerRef.current.style.transition = '';
      },
      reduceMotion ? 0 : 860,
    );
  };

  return (
    <section className="prices" id="prices" data-glow={tier}>
      <p className="eyebrow" data-reveal>
        Цены
      </p>
      <h2 data-lines>Чем дольше срок, тем выгоднее</h2>

      <div className="switch" role="group" aria-label="Срок подписки" data-switch data-reveal>
        <i
          className="switch__thumb"
          aria-hidden="true"
          style={{ transform: `translateX(${pickedIndex * 100}%)` }}
        />
        {TARIFFS.map((item, idx) => (
          <button
            key={item.id}
            type="button"
            className={idx === pickedIndex ? 'is-on' : undefined}
            onClick={() => selectTerm(idx)}
          >
            {item.shortLabel}
          </button>
        ))}
      </div>

      <ul className="prices__list">
        {TARIFFS.map((item, idx) => {
          const isPicked = idx === pickedIndex;
          const cls = [
            item.best ? 'is-best' : '',
            isPicked ? 'is-picked' : '',
            item.delayClass || '',
          ]
            .filter(Boolean)
            .join(' ');
          return (
            <li
              key={item.id}
              className={cls || undefined}
              data-reveal
              data-term={item.term}
              tabIndex={0}
              onClick={() => selectTerm(idx)}
              onPointerEnter={(e) => e.pointerType === 'mouse' && selectTerm(idx)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  selectTerm(idx);
                }
              }}
            >
              {isHoliday && item.best && (
                <img className="ny-branch" src="/img/ny/trimmings.webp" alt="" loading="lazy" />
              )}
              {item.best && <em>Выгоднее всего</em>}
              <h3>{item.title}</h3>
              <p className="prices__day">
                {item.perDay}
                <small>в&nbsp;день</small>
              </p>
              <p className="prices__total">
                <b data-price={item.id}>{item.price}</b>
                {item.totalSuffix}
              </p>
            </li>
          );
        })}
      </ul>

      <div className="tier" data-reveal>
        <div
          ref={spinRef}
          className={`tier__spin${flipped ? ' is-flipped' : ''}${spinning ? ' is-spinning' : ''}`}
          data-spin
          role="button"
          tabIndex={0}
          aria-label="Перевернуть карту"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={endTurn}
          onPointerCancel={endTurn}
          onClick={() => {
            if (!spunRef.current) setFlipped((f) => !f);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setFlipped((f) => !f);
            }
          }}
        >
          <div className="tier__inner" ref={innerRef}>
            <div
              key={sheenKey}
              className={`tier__card is-${tier}${sheenKey > 0 ? ' is-changed' : ''}`}
              data-tier-card
            >
              <i className="tier__face" />
              <i className="tier__face tier__face--silver" />
              <i className="tier__face tier__face--gold" />
              <div className="tier__top">
                <span className="logo">
                  Largo<span>VPN</span>
                </span>
                <small data-tier-name>{TIER_NAMES[tier]}</small>
              </div>
              <img
                src={frogSrc('/img/frog-play-still.webp')}
                alt=""
                width={305}
                height={334}
                loading="lazy"
              />
              <div className="tier__text">
                <small>Ваша карта в&nbsp;приложении</small>
                <b data-tier-term>{picked.title}</b>
              </div>
            </div>
            <div className="tier__back">
              <img
                src="/img/qr-bot.png?v=1"
                alt="QR-код: открыть бота в Telegram"
                width={440}
                height={440}
                loading="lazy"
              />
              <p>Наведите камеру телефона: бот откроется сразу</p>
            </div>
          </div>
        </div>
        <p className="tier__note">
          Срок определяет цвет карты: от&nbsp;6&nbsp;месяцев серебряная, от&nbsp;12 золотая.
        </p>
      </div>

      <ul className="prices__notes" data-reveal>
        <li>В&nbsp;любой подписке: 3&nbsp;устройства и&nbsp;трафик без&nbsp;лимита.</li>
        <li>
          Ещё одно устройство: <b data-price="device">29&nbsp;₽</b> в&nbsp;месяц.
        </li>
        <li>Подписка не&nbsp;продлевается сама: списаний без&nbsp;вашего ведома нет.</li>
      </ul>

      <div className="prices__cta" data-reveal>
        <a className="btn" href="https://t.me/largovpnsbot?start=site">
          Выбрать срок в&nbsp;боте
        </a>
        <a className="link" href="/my/pay">
          Или оплатить на&nbsp;сайте
        </a>
        <a className="link" href="/terms.html">
          Условия оплаты и&nbsp;возврата
        </a>
      </div>
    </section>
  );
}
