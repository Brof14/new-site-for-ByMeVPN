interface FinalSectionProps {
  brandSrc: (baseSrc: string) => string;
}

export function FinalSection({ brandSrc }: FinalSectionProps) {
  return (
    <section className="final">
      <img
        className="final__frog"
        src={brandSrc('/img/bymevpn-logo.png')}
        alt="Логотип ByMeVPN"
        width={128}
        height={128}
        loading="lazy"
        data-reveal
        data-drift
      />
      <h2 data-lines>Три дня бесплатно</h2>
      <p data-reveal className="d1">
        Без&nbsp;оплаты и&nbsp;привязки карты. Нужен только Telegram.
      </p>
      <div className="final__cta d2" data-reveal>
        <a className="btn" href="https://t.me/ByMeVPNbot?start=site">
          Открыть бота
        </a>
        <a className="link" href="https://t.me/ByMeVPN">
          Наша группа
        </a>
      </div>
    </section>
  );
}
