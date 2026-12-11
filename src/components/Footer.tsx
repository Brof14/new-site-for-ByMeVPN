interface FooterProps {
  isHoliday: boolean;
  brandSrc: (baseSrc: string) => string;
}

export function Footer({ isHoliday, brandSrc }: FooterProps) {
  return (
    <footer className="foot">
      <div className="foot__mark">
        <img
          className="foot__logo"
          src={brandSrc('/img/bymevpn-logo.png')}
          alt="Логотип ByMeVPN"
          width={128}
          height={128}
          loading="lazy"
        />
      </div>
      <a className="logo" href="#top">
        ByMe<span>VPN</span>
      </a>
      <nav className="foot__links" aria-label="Ссылки">
        <a href="https://t.me/ByMeVPNbot?start=site">Бот</a>
        <a href="https://t.me/ByMeVPN">Канал</a>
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
