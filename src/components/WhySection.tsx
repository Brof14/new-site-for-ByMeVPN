interface WhySectionProps {
  brandSrc: (baseSrc: string) => string;
}

export function WhySection({ brandSrc }: WhySectionProps) {
  return (
    <section className="why" id="why">
      <p className="eyebrow" data-reveal>
        Почему ByMeVPN
      </p>
      <h2 data-lines>Никаких сюрпризов</h2>
      <ul className="bento">
        <li className="bento__big" data-reveal>
          <div>
            <h3>Без автосписаний</h3>
            <p>Подписка не&nbsp;продлится сама. Напомним за&nbsp;3&nbsp;дня и&nbsp;за&nbsp;день, а&nbsp;решать вам.</p>
          </div>
          <img
            src={brandSrc('/img/bymevpn-logo.png')}
            alt="Логотип ByMeVPN"
            width={128}
            height={128}
            loading="lazy"
            data-drift
          />
        </li>
        <li className="d1" data-reveal>
          <b>
            <span data-count-to="3">3</span>&nbsp;дня
          </b>
          <span>бесплатно и&nbsp;без карты</span>
        </li>
        <li className="d2" data-reveal>
          <b>
            <span data-count-to="3">3</span>
          </b>
          <span>устройства в&nbsp;одной подписке</span>
        </li>
        <li className="bento__wide d1" data-reveal>
          <h3>Без&nbsp;анкет</h3>
          <p>
            Нужен только Telegram: ни&nbsp;почты, ни&nbsp;телефона, ни&nbsp;паролей. Что вы&nbsp;открываете,
            мы&nbsp;не&nbsp;записываем.
          </p>
        </li>
        <li className="bento__wide" data-reveal>
          <h3>Без&nbsp;лимита трафика</h3>
          <p>Смотрите и&nbsp;скачивайте сколько нужно&nbsp;— счётчика нет.</p>
        </li>
        <li className="bento__wide d1" data-reveal>
          <b>
            <span data-count-to="1">1</span> минута
          </b>
          <span>от&nbsp;оплаты до&nbsp;подключения</span>
        </li>
      </ul>
    </section>
  );
}
