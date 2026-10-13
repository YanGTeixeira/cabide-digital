import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { DEFAULT_LOCALE, TRANSLATIONS, type Locale } from '@/i18n/translations';

const STORAGE_KEY = 'cabide:locale';

function detectInitialLocale(): Locale {
  try {
    const saved = localStorage.getItem(STORAGE_KEY) as Locale | null;
    if (saved && TRANSLATIONS[saved]) return saved;
  } catch {
    // localStorage indisponível — segue com o default
  }
  const browserLang = navigator.language?.slice(0, 2).toLowerCase();
  if (browserLang === 'es') return 'es';
  if (browserLang === 'en') return 'en';
  return DEFAULT_LOCALE;
}

type Vars = Record<string, string | number>;

interface LocaleContextValue {
  locale: Locale;
  setLocale: (l: Locale) => void;
  t: (key: string, vars?: Vars) => string;
}

const LocaleContext = createContext<LocaleContextValue | null>(null);

function interpolate(template: string, vars?: Vars): string {
  if (!vars) return template;
  return template.replace(/\{\{(\w+)\}\}/g, (_, key) => String(vars[key] ?? ''));
}

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(detectInitialLocale);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  function setLocale(l: Locale) {
    setLocaleState(l);
    try {
      localStorage.setItem(STORAGE_KEY, l);
    } catch {
      // sem localStorage disponível, tudo bem — só não persiste entre sessões
    }
  }

  const t = useMemo(() => {
    const dict = TRANSLATIONS[locale];
    const fallback = TRANSLATIONS[DEFAULT_LOCALE];
    return (key: string, vars?: Vars) => interpolate(dict[key] ?? fallback[key] ?? key, vars);
  }, [locale]);

  return <LocaleContext.Provider value={{ locale, setLocale, t }}>{children}</LocaleContext.Provider>;
}

export function useT(): LocaleContextValue {
  const ctx = useContext(LocaleContext);
  if (!ctx) throw new Error('useT precisa estar dentro de <LocaleProvider>');
  return ctx;
}
