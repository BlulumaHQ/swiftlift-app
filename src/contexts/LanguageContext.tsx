import { createContext, useContext, useState, useEffect, type ReactNode } from "react";
import type { Language } from "@/lib/translations";

const STORAGE_KEY = "siteLanguage";

interface LanguageContextType {
  lang: Language;
  setLang: (lang: Language) => void;
}

const getInitialLang = (): Language => {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === "en" || stored === "zh") return stored;
  } catch {}
  return "en";
};

/** The Chinese font is downloaded only for visitors who read the site in Chinese. */
const loadChineseFont = () => {
  if (document.getElementById("zh-font")) return;
  const link = document.createElement("link");
  link.id = "zh-font";
  link.rel = "stylesheet";
  link.href = "https://fonts.googleapis.com/css2?family=Noto+Sans+SC:wght@400;500;700;900&display=swap";
  document.head.appendChild(link);
};

const LanguageContext = createContext<LanguageContextType>({ lang: "en", setLang: () => {} });

export const LanguageProvider = ({ children }: { children: ReactNode }) => {
  const [lang, setLangState] = useState<Language>(getInitialLang);

  useEffect(() => {
    if (lang === "zh") loadChineseFont();
  }, [lang]);

  const setLang = (newLang: Language) => {
    setLangState(newLang);
    try { localStorage.setItem(STORAGE_KEY, newLang); } catch {}
  };

  return (
    <LanguageContext.Provider value={{ lang, setLang }}>
      {children}
    </LanguageContext.Provider>
  );
};

export const useLanguage = () => useContext(LanguageContext);
