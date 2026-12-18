import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

export type Lang = "hi" | "en";
export type Pair<T = ReactNode> = { hi: T; en: T };

const KEY = "sangram.lang";

function initial(): Lang {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === "hi" || saved === "en") return saved;
  } catch {
    // Private browsing can refuse storage; fall through to the phone's language.
  }
  const langs = navigator.languages?.length ? navigator.languages : [navigator.language];
  return langs.some((l) => l?.toLowerCase().startsWith("hi")) ? "hi" : "en";
}

type Ctx = { lang: Lang; setLang: (l: Lang) => void; t: <T>(p: Pair<T>) => T };

const LangContext = createContext<Ctx | null>(null);

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(initial);

  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    try {
      localStorage.setItem(KEY, l);
    } catch {
      // Not remembered across visits, but the switch still applies now.
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const value = useMemo<Ctx>(() => ({ lang, setLang, t: (p) => p[lang] }), [lang, setLang]);
  return <LangContext.Provider value={value}>{children}</LangContext.Provider>;
}

export function useLang(): Ctx {
  const ctx = useContext(LangContext);
  if (!ctx) throw new Error("useLang needs a LangProvider above it");
  return ctx;
}

export function LangToggle({ className }: { className?: string }) {
  const { lang, setLang } = useLang();
  return (
    <div className={["lang-toggle", className].filter(Boolean).join(" ")} role="group" aria-label="Language / भाषा">
      <button type="button" lang="hi" aria-pressed={lang === "hi"} onClick={() => setLang("hi")}>
        हिं
      </button>
      <button type="button" lang="en" aria-pressed={lang === "en"} onClick={() => setLang("en")}>
        EN
      </button>
    </div>
  );
}
