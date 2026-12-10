import { useEffect } from 'react';

interface PageMeta {
  title: string;
  description: string;
  canonical: string;
  ogType: 'website' | 'article';
  ogTitle: string;
  ogDescription: string;
  ogUrl: string;
}

const ORIGIN = window.location.origin;
const OG_IMAGE = `${ORIGIN}/img/bymevpn-og.svg?v=1`;

const PAGES: Record<string, PageMeta> = {
  home: {
    title: 'ByMeVPN — VPN в Telegram',
    description:
      'ByMeVPN: подписка оформляется в Telegram за минуту. Без почты, телефона и автосписаний. Первые три дня — бесплатно.',
    canonical: `${ORIGIN}/`,
    ogType: 'website',
    ogTitle: 'ByMeVPN',
    ogDescription: 'VPN в Telegram. Первые три дня — бесплатно.',
    ogUrl: `${ORIGIN}/`,
  },
  terms: {
    title: 'Пользовательское соглашение — ByMeVPN',
    description: 'Условия использования ByMeVPN: подписка, оплата, возврат и поддержка.',
    canonical: `${ORIGIN}/terms.html`,
    ogType: 'article',
    ogTitle: 'Пользовательское соглашение — ByMeVPN',
    ogDescription: 'Условия использования ByMeVPN: подписка, оплата, возврат и поддержка.',
    ogUrl: `${ORIGIN}/terms.html`,
  },
  privacy: {
    title: 'Политика конфиденциальности — ByMeVPN',
    description: 'Какие данные ByMeVPN получает, зачем и как их защищаем.',
    canonical: `${ORIGIN}/privacy.html`,
    ogType: 'article',
    ogTitle: 'Политика конфиденциальности — ByMeVPN',
    ogDescription: 'Какие данные ByMeVPN получает, зачем и как их защищаем.',
    ogUrl: `${ORIGIN}/privacy.html`,
  },
};

function setMeta(selector: string, attrs: Record<string, string>) {
  let el = document.head.querySelector<HTMLMetaElement>(selector);
  if (!el) {
    el = document.createElement('meta');
    const [key, value] = Object.entries(attrs)[0];
    el.setAttribute(key, value);
    document.head.appendChild(el);
  }
  Object.entries(attrs).forEach(([key, value]) => el?.setAttribute(key, value));
}

function setCanonical(href: string) {
  let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!link) {
    link = document.createElement('link');
    link.rel = 'canonical';
    document.head.appendChild(link);
  }
  link.href = href;
}

/** Мета-данные страницы: заголовок, описание, canonical и Open Graph — как на исходном сайте. */
export function useDocumentMeta(route: keyof typeof PAGES | string) {
  useEffect(() => {
    const page = PAGES[route] ?? PAGES.home;
    document.title = page.title;
    setMeta('meta[name="description"]', { name: 'description', content: page.description });
    setMeta('meta[name="theme-color"]', { name: 'theme-color', content: '#07111d' });
    setCanonical(page.canonical);
    setMeta('meta[property="og:type"]', { property: 'og:type', content: page.ogType });
    setMeta('meta[property="og:url"]', { property: 'og:url', content: page.ogUrl });
    setMeta('meta[property="og:title"]', { property: 'og:title', content: page.ogTitle });
    setMeta('meta[property="og:description"]', {
      property: 'og:description',
      content: page.ogDescription,
    });
    setMeta('meta[property="og:image"]', { property: 'og:image', content: OG_IMAGE });
    setMeta('meta[property="og:image:width"]', { property: 'og:image:width', content: '1200' });
    setMeta('meta[property="og:image:height"]', { property: 'og:image:height', content: '630' });
    setMeta('meta[name="twitter:card"]', { name: 'twitter:card', content: 'summary_large_image' });
  }, [route]);
}
