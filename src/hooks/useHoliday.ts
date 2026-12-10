import { useEffect, useMemo } from 'react';

const FIRST = new Date(2026, 11, 1);
const END = new Date(2027, 0, 15);
const STAGES: [Date, string][] = [
  [new Date(2026, 11, 1), 'connect'],
  [new Date(2026, 11, 8), 'card'],
  [new Date(2026, 11, 16), 'hero'],
  [new Date(2026, 11, 24), 'gift'],
  [new Date(2027, 0, 1), 'footer'],
];

const FROG_RE = /(^|\/)img\/frog-(cable|jump|pipe|play-still|shrug|sleep|wave)(-s)?\.webp/;

export function useHoliday(enabled = true) {
  const state = useMemo(() => {
    if (!enabled) return { isHoliday: false, heroStage: '' };
    const param = new URLSearchParams(window.location.search).get('ny');
    if (param === 'off') return { isHoliday: false, heroStage: '' };
    let today = new Date();
    if (param && /^\d{4}-\d\d-\d\d$/.test(param)) {
      const [y, m, d] = param.split('-').map(Number);
      today = new Date(y, m - 1, d, 20);
    }
    if (today < FIRST || today >= END) return { isHoliday: false, heroStage: '' };
    const stage = STAGES.filter(([from]) => today >= from).pop();
    return { isHoliday: true, heroStage: stage ? stage[1] : 'card' };
  }, [enabled]);

  useEffect(() => {
    if (!state.isHoliday) {
      document.documentElement.classList.remove('ny');
      return;
    }
    document.documentElement.classList.add('ny');
    return () => {
      document.documentElement.classList.remove('ny');
    };
  }, [state.isHoliday]);

  const frogSrc = (baseSrc: string) => {
    if (!state.isHoliday) return baseSrc;
    return baseSrc.replace(FROG_RE, '$1img/ny/frog-$2$3.webp');
  };

  return { ...state, frogSrc };
}
