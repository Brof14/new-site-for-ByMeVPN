import { useRef, useState } from 'react';

interface FooterProps {
  isHoliday: boolean;
  frogSrc: (baseSrc: string) => string;
}

const SLEEPY = ['Хр-р-р…', 'Ещё пять минут…', 'Тс-с, я сплю', 'Разбудите в понедельник'];

export function Footer({ isHoliday, frogSrc }: FooterProps) {
  const [bubbleText, setBubbleText] = useState<string | null>(null);
  const turnRef = useRef(-1);
  const timerRef = useRef(0);

  const handleSleeperClick = () => {
    turnRef.current = (turnRef.current + 1) % SLEEPY.length;
    setBubbleText(SLEEPY[turnRef.current]);
    window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setBubbleText(null), 2400);
  };

  return (
    <footer className="foot">
      <button
        className="foot__sleeper"
        type="button"
        data-sleeper
        aria-label="Спящая лягушка Ларго"
        onClick={handleSleeperClick}
      >
        <span className="foot__bubble" data-sleeper-line hidden={bubbleText === null}>
          {bubbleText}
        </span>
        <img
          className="foot__frog"
          src={frogSrc('/img/frog-sleep.webp')}
          alt=""
          width={860}
          height={613}
          loading="lazy"
        />
      </button>
      <a className="logo" href="#top">
        Largo<span>VPN</span>
      </a>
      <nav className="foot__links" aria-label="Ссылки">
        <a href="https://t.me/ByMeVPNbot?start=site">Бот</a>
        <a href="https://t.me/ByMeVPN">Группа</a>
        <a href="https://t.me/ByMeVPNSupportBot">Поддержка</a>
        <a href="#prices">Цены</a>
        <a href="/terms.html">Пользовательское соглашение</a>
        <a href="/privacy.html">Политика конфиденциальности</a>
      </nav>
      {isHoliday && <p className="ny-wish">Тихих праздников</p>}
      <p className="foot__copy">© 2026 ByMeVPN · Поддержка: @ByMeVPNSupportBot</p>
    </footer>
  );
}
