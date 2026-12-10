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

const ORIGIN = 'https://largovpn.info';
const OG_IMAGE = `${ORIGIN}/img/og.jpg?v=2`;

const PAGES: Record<string, PageMeta> = {
  home: {
    title: 'LargoVPN — VPN в Telegram',
    description:
      'LargoVPN: подписка оформляется в Telegram за минуту. Без почты, телефона и автосписаний. Первые три дня — бесплатно.',
    canonical: `${ORIGIN}/`,
    ogType: 'website',
    ogTitle: 'LargoVPN',
    ogDescription: 'VPN в Telegram. Первые три дня — бесплатно.',
    ogUrl: `${ORIGIN}/`,
  },
  terms: {
    title: 'Пользовательское соглашение — LargoVPN',
    description: 'Условия использования LargoVPN: подписка, оплата, возврат и поддержка.',
    canonical: `${ORIGIN}/terms.html`,
    ogType: 'article',
    ogTitle: 'Пользовательское соглашение — LargoVPN',
    ogDescription: 'Условия использования LargoVPN: подписка, оплата, возврат и поддержка.',
    ogUrl: `${ORIGIN}/terms.html`,
  },
  privacy: {
    title: 'Политика конфиденциальности — LargoVPN',
    description: 'Какие данные LargoVPN получает, зачем и как их защищаем.',
    canonical: `${ORIGIN}/privacy.html`,
    ogType: 'article',
    ogTitle: 'Политика конфиденциальности — LargoVPN',
    ogDescription: 'Какие данные LargoVPN получает, зачем и как их защищаем.',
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
    setMeta('meta[name="theme-color"]', { name: 'theme-color', content: '#0b0f0c' });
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
