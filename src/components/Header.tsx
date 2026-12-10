import { useEffect, useRef, useState } from 'react';

const NAV_ITEMS = [
  { href: '#why', label: 'Почему мы' },
  { href: '#steps', label: 'Подключение' },
  { href: '#prices', label: 'Цены' },
  { href: '#gift', label: 'Подарок' },
  { href: '#faq', label: 'Вопросы' },
];

export function Header() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const [currentHash, setCurrentHash] = useState('');
  const headerRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 10 || open);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [open]);

  useEffect(() => {
    const onDocClick = (event: MouseEvent) => {
      if (open && headerRef.current && !headerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('click', onDocClick);
    return () => document.removeEventListener('click', onDocClick);
  }, [open]);

  useEffect(() => {
    const targets = [
      document.querySelector('#top'),
      document.querySelector('.final'),
      ...NAV_ITEMS.map((item) => document.querySelector(item.href)),
    ].filter((el): el is Element => Boolean(el));

    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          const id = e.target.id;
          setCurrentHash(id && id !== 'top' ? `#${id}` : '');
        }
      },
      { rootMargin: '-45% 0px -50% 0px' },
    );

    targets.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);

  const headerClass = ['top', scrolled || open ? 'is-scrolled' : '', open ? 'is-open' : '']
    .filter(Boolean)
    .join(' ');

  return (
    <header className={headerClass} ref={headerRef} data-top>
      <a className="logo" href="#top" aria-label="LargoVPN — в начало">
        Largo<span>VPN</span>
      </a>
      <nav className="top__nav" id="top-menu" aria-label="Разделы">
        {NAV_ITEMS.map((item) => (
          <a
            key={item.href}
            href={item.href}
            className={currentHash === item.href ? 'is-current' : undefined}
            onClick={() => setOpen(false)}
          >
            {item.label}
          </a>
        ))}
        <a className="top__cabinet" href="/my/" onClick={() => setOpen(false)}>
          Личный кабинет
        </a>
      </nav>
      <button
        className="top__menu"
        type="button"
        aria-label="Меню"
        aria-expanded={open}
        aria-controls="top-menu"
        data-menu
        onClick={() => setOpen((prev) => !prev)}
      >
        <i />
        <i />
      </button>
      <a className="btn btn--small" href="https://t.me/largovpnsbot?start=site">
        Открыть бота
      </a>
    </header>
  );
}
