interface FinalSectionProps {
  frogSrc: (baseSrc: string) => string;
}

export function FinalSection({ frogSrc }: FinalSectionProps) {
  return (
    <section className="final">
      <img
        className="final__frog"
        src={frogSrc('/img/frog-wave.webp')}
        alt=""
        width={674}
        height={861}
        loading="lazy"
        data-reveal
        data-drift
      />
      <h2 data-lines>Три дня бесплатно</h2>
      <p data-reveal className="d1">
        Без&nbsp;оплаты и&nbsp;привязки карты. Нужен только Telegram.
      </p>
      <div className="final__cta d2" data-reveal>
        <a className="btn" href="https://t.me/largovpnsbot?start=site">
          Открыть бота
        </a>
        <a className="link" href="https://t.me/vpnlargo">
          Наша группа
        </a>
      </div>
    </section>
  );
}
