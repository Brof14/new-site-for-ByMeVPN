import { useEffect, useState } from 'react';

export function StickyCta() {
  const [isOn, setIsOn] = useState(false);

  useEffect(() => {
    const selectors = ['.hero__cta', '.prices__cta', '.giftcards__cta', '.final__cta', '.foot'];
    const shown = new Set<Element>();
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.isIntersecting) shown.add(e.target);
        else shown.delete(e.target);
      }
      setIsOn(shown.size === 0);
    });

    selectors.forEach((sel) => {
      const el = document.querySelector(sel);
      if (el) io.observe(el);
    });

    return () => io.disconnect();
  }, []);

  return (
    <a
      className={`btn sticky-cta${isOn ? ' is-on' : ''}`}
      href="https://t.me/largovpnsbot?start=site"
      data-sticky
    >
      Попробовать бесплатно
    </a>
  );
}
