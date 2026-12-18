import { useMemo } from 'react';
import { en } from './en';
import { ne } from './ne';
import { useStore } from '../store/useStore';

export type Lang = 'en' | 'ne';

const DICTS: Record<Lang, Record<string, string>> = { en, ne };

export function translate(lang: Lang, key: string, params?: Record<string, string | number>): string {
  const dict = DICTS[lang] || DICTS.en;
  let text = dict[key] ?? DICTS.en[key] ?? key;
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      text = text.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v));
    }
  }
  return text;
}

/** Reactive translation hook bound to the current language setting. */
export function useT() {
  const lang = useStore((s) => s.settings.language);
  return useMemo(
    () => (key: string, params?: Record<string, string | number>) => translate(lang, key, params),
    [lang]
  );
}

export function localeOf(lang: Lang): string {
  return lang === 'ne' ? 'ne-NP' : 'en-US';
}
