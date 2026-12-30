import pages from './pages.json';
import { useSyncExternalStore } from 'react';
import { messages } from './messages';

export const languages = { az: 'Azərbaycan dili', en: 'English', tr: 'Türkçe' };
export type Language = keyof typeof languages;
type Key = keyof typeof messages;
const isLang = (code: unknown): code is Language =>
  code === 'en' || code === 'tr' || code === 'az';
function initial(): Language {
  const fromLink = new URLSearchParams(location.search).get('lang');
  if (isLang(fromLink)) return fromLink;
  const page = location.pathname.slice(1).replace(/\.html$/, '');
  if (isLang(page)) return page;
  if (document.getElementById('museum-data') && isLang(document.documentElement.lang))
    return document.documentElement.lang;
  try {
    const preferred = localStorage.getItem('museum-language');
    if (isLang(preferred)) return preferred;
  } catch {
    /* Storage is optional. */
  }
  return 'az';
}
export let language = initial();
export function msg(key: Key, value?: number | string) {
  const text: string = messages[key][language];
  if (value === undefined) return text;
  if (language === 'az' && value === 3 && (key === 'replay' || key === 'light'))
    return text.replace('{n}-ci', '3-cü');
  return text.replace(/\{(?:name|n)\}/, () => String(value));
}
function sync() {
  document.documentElement.lang = language;
  document.title = pages[language].title;
}
sync();
const listeners = new Set<() => void>();
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
export function useLanguage() {
  return useSyncExternalStore(subscribe, () => language);
}
export function select(code: Language) {
  language = code;
  sync();
  try {
    localStorage.setItem('museum-language', code);
  } catch {
    /* Private browsing */
  }
  if (location.protocol.startsWith('http')) {
    const url = new URL(location.href);
    url.pathname = '/';
    url.searchParams.set('lang', code);
    history.replaceState(history.state, '', url);
  }
  listeners.forEach((fn) => fn());
}
