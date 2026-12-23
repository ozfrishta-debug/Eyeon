"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { applyLocale, readStoredLocale, t, type Locale, type MessageKey } from "./i18n";

type LocaleContextValue = {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: (key: MessageKey) => string;
};

const LocaleContext = createContext<LocaleContextValue | null>(null);

export function LocaleProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>("he");

  useEffect(() => {
    const stored = readStoredLocale();
    setLocaleState(stored);
    applyLocale(stored);
  }, []);

  useEffect(() => {
    applyLocale(locale);
    const expected = locale === "he" ? "SpotPeek — תמונות וביקורות חיות מכל מקום" : "SpotPeek — Live photos and reviews from anywhere";
    const syncTitle = () => {
      if (document.title !== expected) document.title = expected;
    };
    syncTitle();
    const titleNode = document.querySelector("title");
    const observer = titleNode ? new MutationObserver(syncTitle) : null;
    if (titleNode && observer) observer.observe(titleNode, { childList: true, characterData: true, subtree: true });
    const timer = window.setTimeout(syncTitle, 50);
    return () => {
      observer?.disconnect();
      window.clearTimeout(timer);
    };
  }, [locale]);

  const value = useMemo<LocaleContextValue>(
    () => ({
      locale,
      setLocale: (next) => {
        setLocaleState(next);
        applyLocale(next);
      },
      t: (key) => t(locale, key),
    }),
    [locale],
  );

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export function useI18n() {
  const value = useContext(LocaleContext);
  if (!value) throw new Error("LocaleProvider is missing");
  return value;
}
