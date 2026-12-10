import es from './es.json';
import en from './en.json';

export type Language = 'es' | 'en';
export type TranslationParams = Readonly<Record<string, string | number>>;
type LanguageListener = (language: Language) => void;

const catalogues: Record<Language, Readonly<Record<string, string>>> = {
  es,
  en,
};
const listeners = new Set<LanguageListener>();
let language: Language = 'es';

export function getLanguage(): Language {
  return language;
}

/** Unsupported languages use the Spanish default. Notify only on a change. */
export function setLanguage(next: string): void {
  const resolved = next === 'en' ? 'en' : 'es';
  if (resolved === language) return;
  language = resolved;
  for (const listener of [...listeners]) listener(language);
}

/** Returns a cleanup function for screens that are removed from the DOM. */
export function onLanguageChange(listener: LanguageListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function t(key: string, params: TranslationParams = {}): string {
  const catalogue = catalogues[language];
  const template = Object.hasOwn(catalogue, key)
    ? catalogue[key]
    : Object.hasOwn(es, key)
      ? es[key as keyof typeof es]
      : undefined;
  if (template === undefined) return key;
  return template.replace(/\{(\w+)\}/g, (placeholder: string, name: string) =>
    Object.hasOwn(params, name) ? String(params[name]) : placeholder,
  );
}
