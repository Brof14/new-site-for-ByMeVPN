import { useEffect, useState } from 'react';
import { DocPage } from './components/DocPage';
import { FaqSection } from './components/FaqSection';
import { FinalSection } from './components/FinalSection';
import { Footer } from './components/Footer';
import { GiftSection } from './components/GiftSection';
import { Header } from './components/Header';
import { Hero } from './components/Hero';
import { Preloader } from './components/Preloader';
import { PricesSection } from './components/PricesSection';
import { StepsSection } from './components/StepsSection';
import { StickyCta } from './components/StickyCta';
import { WhySection } from './components/WhySection';
import { useHoliday } from './hooks/useHoliday';
import { useDocumentMeta } from './hooks/useDocumentMeta';
import { useSiteEffects } from './hooks/useSiteEffects';

type RouteKind = 'home' | 'terms' | 'privacy';

function getRoute(pathname: string): RouteKind {
  if (pathname === '/terms.html' || pathname === '/terms') return 'terms';
  if (pathname === '/privacy.html' || pathname === '/privacy') return 'privacy';
  return 'home';
}

export function App() {
  const [route, setRoute] = useState<RouteKind>(() => getRoute(window.location.pathname));

  useEffect(() => {
    const onPopState = () => setRoute(getRoute(window.location.pathname));
    window.addEventListener('popstate', onPopState);

    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
      const anchor = (e.target as HTMLElement).closest('a');
      if (!anchor) return;
      const href = anchor.getAttribute('href');
      if (!href || href.startsWith('http') || href.startsWith('#')) return;
      const url = new URL(anchor.href, window.location.origin);
      if (url.origin !== window.location.origin) return;
      const nextRoute = getRoute(url.pathname);
      if (url.pathname === '/' || nextRoute !== 'home') {
        e.preventDefault();
        window.history.pushState({}, '', url.pathname + url.hash);
        setRoute(nextRoute);
        if (url.hash) {
          requestAnimationFrame(() => {
            document.querySelector(url.hash)?.scrollIntoView();
          });
        } else {
          window.scrollTo(0, 0);
        }
      }
    };
    document.addEventListener('click', onClick);
    return () => {
      window.removeEventListener('popstate', onPopState);
      document.removeEventListener('click', onClick);
    };
  }, []);

  const isHome = route === 'home';
  const { isHoliday, heroStage, frogSrc } = useHoliday(isHome);
  useSiteEffects(isHome);
  useDocumentMeta(route);

  useEffect(() => {
    if (isHome) {
      document.title = 'LargoVPN — VPN в Telegram';
    }
  }, [isHome]);

  if (route === 'terms' || route === 'privacy') {
    return <DocPage kind={route} />;
  }

  return (
    <>
      <Preloader />
      <a className="skip" href="#main">
        К&nbsp;содержанию
      </a>
      <Header />
      <main id="main">
        <Hero isHoliday={isHoliday} heroStage={heroStage} />
        <WhySection frogSrc={frogSrc} />
        <StepsSection frogSrc={frogSrc} />
        <PricesSection isHoliday={isHoliday} frogSrc={frogSrc} />
        <GiftSection frogSrc={frogSrc} />
        <FaqSection frogSrc={frogSrc} />
        <FinalSection frogSrc={frogSrc} />
      </main>
      <Footer isHoliday={isHoliday} frogSrc={frogSrc} />
      <StickyCta />
    </>
  );
}

export default App;
