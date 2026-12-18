import { fetchAuthSession, signOut } from "aws-amplify/auth";
import { useCallback, useEffect, useMemo, useState } from "react";
import { NavLink, Route, Routes, useLocation } from "react-router-dom";
import { api } from "../../api/client";
import { groups } from "../../auth";
import { config } from "../../config";
import { LangToggle, type Pair, useLang } from "../../ui";
import { type Problem, type Source, useConsoleData, useNow } from "./data";
import { MapView, type Selection } from "./MapView";
import { OutboxView } from "./Outbox";
import { type Gate, SignIn } from "./SignIn";
import { VolunteersView } from "./Volunteers";
import { clock, count } from "./words";
import "./console.css";

const wantsDemo = import.meta.env.DEV && new URLSearchParams(window.location.search).has("demo");

const SIGNED_OUT: Pair<string> = { en: "Signed out.", hi: "साइन आउट हो गया।" };
const EXPIRED: Pair<string> = {
  en: "Your sign-in ended. Sign in again to keep watching.",
  hi: "आपका साइन-इन ख़त्म हो गया। देखते रहने के लिए फिर से साइन इन करें।",
};

export default function Console() {
  const [demo, setDemo] = useState<Source | null>(null);
  const [gate, setGate] = useState<Gate>({ kind: "checking" });

  const checkGroups = useCallback(async () => {
    const g = await groups();
    setGate(g.includes("operators") ? { kind: "operator" } : { kind: "notOperator" });
  }, []);

  useEffect(() => {
    if (import.meta.env.DEV && wantsDemo) {
      void import("./fixtures").then((m) => setDemo(m.demoSource));
      return;
    }
    fetchAuthSession()
      .then((s) => (s.tokens?.idToken ? checkGroups() : setGate({ kind: "signedOut" })))
      .catch(() => setGate({ kind: "signedOut" }));
  }, [checkGroups]);

  const end = useCallback(async (note: Pair<string>) => {
    await signOut().catch(() => undefined);
    setGate({ kind: "signedOut", note });
  }, []);
  const onSignOut = useCallback(() => void end(SIGNED_OUT), [end]);
  const onExpired = useCallback(() => void end(EXPIRED), [end]);

  if (wantsDemo) return demo ? <Desk source={demo} demo onSignOut={() => window.location.assign("/console")} /> : null;
  if (gate.kind !== "operator") return <SignIn gate={gate} onGate={setGate} afterSignIn={checkGroups} />;
  return <Desk source={api} onSignOut={onSignOut} onExpired={onExpired} />;
}

const W = {
  brand: { en: "Sangram", hi: "संग्राम" },
  views: { en: "Console views", hi: "कंसोल के हिस्से" },
  map: { en: "Map", hi: "नक्शा" },
  outbox: { en: "Outbox", hi: "संदेश" },
  volunteers: { en: "Volunteers", hi: "स्वयंसेवक" },
  open: { en: "open cases", hi: "खुले केस" },
  hot: { en: "hot spots now", hi: "अभी ताज़ा जगहें" },
  beds: { en: "beds free last night", hi: "कल रात खाली बिस्तर" },
  demo: { en: "Demo data, nothing is live", hi: "डेमो डेटा, कुछ भी असली नहीं" },
  refresh: { en: "Refresh", hi: "ताज़ा करें" },
  refreshing: { en: "Refreshing", hi: "ताज़ा हो रहा है" },
  signOut: { en: "Sign out", hi: "साइन आउट" },
  leaveDemo: { en: "Leave demo", hi: "डेमो छोड़ें" },
  loading: { en: "Loading tonight's reports.", hi: "आज रात की सूचनाएँ आ रही हैं।" },
} satisfies Record<string, Pair<string>>;

function Desk({
  source,
  demo,
  onSignOut,
  onExpired,
}: {
  source: Source;
  demo?: boolean;
  onSignOut: () => void;
  onExpired?: () => void;
}) {
  const { lang, t } = useLang();
  const { data, loadedAt, problem, busy, refresh, replaceVolunteer } = useConsoleData(source);
  const [selection, setSelection] = useState<Selection | null>(null);
  const { search } = useLocation();
  const q = demo ? search : "";

  useEffect(() => {
    if (problem?.kind === "expired") onExpired?.();
  }, [problem, onExpired]);

  const stats = useMemo(() => {
    if (!data) return null;
    return {
      open: data.cases.filter((c) => c.status !== "closed").length,
      hot: data.hotspots.filter((h) => h.state === "hot").length,
      beds: data.shelters.reduce((sum, s) => sum + (s.free_beds_last_night ?? 0), 0),
      failed: data.outbox.filter((m) => m.status === "failed").length,
    };
  }, [data]);

  return (
    <div className="c-app">
      <header className="c-head">
        <p className="c-brand">{t(W.brand)}</p>
        <nav className="c-nav" aria-label={t(W.views)}>
          <NavLink end to={{ pathname: "/console", search: q }}>
            {t(W.map)}
          </NavLink>
          <NavLink to={{ pathname: "/console/outbox", search: q }}>
            {t(W.outbox)}
            {stats && stats.failed > 0 && (
              <span className="c-nav-count">
                {lang === "hi"
                  ? `${stats.failed} ईमेल नहीं ${stats.failed === 1 ? "गया" : "गए"}`
                  : `${stats.failed} ${stats.failed === 1 ? "email" : "emails"} failed`}
              </span>
            )}
          </NavLink>
          <NavLink to={{ pathname: "/console/volunteers", search: q }}>{t(W.volunteers)}</NavLink>
        </nav>
        <div className="c-stats">
          <Stat n={stats?.open} label={t(W.open)} />
          <Stat n={stats?.hot} label={t(W.hot)} />
          <Stat n={stats?.beds} label={t(W.beds)} />
        </div>
        <div className="c-fresh">
          <Updated loadedAt={loadedAt} busy={busy} />
          <button type="button" className="c-textbtn" onClick={() => void refresh(true)} disabled={busy}>
            {busy ? t(W.refreshing) : t(W.refresh)}
          </button>
        </div>
        <div className="c-actions">
          {demo && <span className="c-demo">{t(W.demo)}</span>}
          <LangToggle />
          <button type="button" className="c-textbtn" onClick={onSignOut}>
            {demo ? t(W.leaveDemo) : t(W.signOut)}
          </button>
        </div>
      </header>
      {problem && problem.kind !== "expired" && <ProblemBar problem={problem} loadedAt={loadedAt} />}
      {!data ? (
        <p className="c-loading">{t(W.loading)}</p>
      ) : (
        <Routes>
          <Route path="outbox" element={<OutboxView outbox={data.outbox} cases={data.cases} />} />
          <Route
            path="volunteers"
            element={
              <VolunteersView
                volunteers={data.volunteers}
                source={source}
                onChanged={replaceVolunteer}
                refresh={() => void refresh()}
              />
            }
          />
          <Route
            path="*"
            element={<MapView data={data} selection={selection} onSelect={setSelection} search={q} />}
          />
        </Routes>
      )}
    </div>
  );
}

function Stat({ n, label }: { n: number | undefined; label: string }) {
  return (
    <p className="c-stat">
      <span className="c-stat-n">{n === undefined ? "–" : count.format(n)}</span>{" "}
      <span className="c-stat-label">{label}</span>
    </p>
  );
}

function Updated({ loadedAt, busy }: { loadedAt: number | null; busy: boolean }) {
  const { lang } = useLang();
  const hi = lang === "hi";
  const now = useNow(1000);
  if (loadedAt === null) {
    const text = busy ? (hi ? "आ रहा है" : "Loading") : hi ? "अभी तक नहीं आया" : "Not loaded yet";
    return <span className="c-updated">{text}</span>;
  }
  const s = Math.max(0, Math.round((now - loadedAt) / 1000));
  const m = Math.round(s / 60);
  const text =
    s < 5
      ? hi
        ? "अभी अपडेट हुआ"
        : "updated just now"
      : s < 120
        ? hi
          ? `${s} सेकंड पहले अपडेट हुआ`
          : `updated ${s}s ago`
        : hi
          ? `${m} मिनट पहले अपडेट हुआ`
          : `updated ${m} min ago`;
  return (
    <span className="c-updated" title={`${hi ? "आख़िरी अपडेट" : "Last updated at"} ${clock(loadedAt, lang)}`}>
      {text}
    </span>
  );
}

function ProblemBar({ problem, loadedAt }: { problem: Problem; loadedAt: number | null }) {
  const { lang } = useLang();
  const hi = lang === "hi";
  const at = loadedAt ? clock(loadedAt, lang) : null;
  const since = at ? (hi ? ` ${at} तक का डेटा दिख रहा है।` : ` Showing what loaded at ${at}.`) : "";
  const text =
    problem.kind === "forbidden"
      ? hi
        ? "संग्राम ने इस खाते का अनुरोध नहीं माना। अपने एडमिन से पूछें कि यह खाता ऑपरेटर समूह में है या नहीं, फिर दोबारा साइन इन करें।"
        : "Sangram refused this account's request. Ask your administrator to check it is in the operators group, then sign in again."
      : problem.kind === "network"
        ? hi
          ? `संग्राम से संपर्क नहीं हो रहा।${since} जब तक यह टैब खुला है, हर 30 सेकंड में फिर कोशिश होगी।`
          : `Can't reach Sangram.${since} Trying again every 30 seconds while this tab is open.`
        : problem.kind === "server"
          ? hi
            ? `संग्राम में गड़बड़ी: ${problem.message}।${since} हर 30 सेकंड में फिर कोशिश होगी।`
            : `Sangram returned an error: ${problem.message}.${since} Trying again every 30 seconds.`
          : EXPIRED[lang];
  const danger = hi
    ? ` अगर किसी की जान ख़तरे में है, तो अभी ${config.city.emergency} पर फ़ोन करें।`
    : ` If a person is in danger now, call ${config.city.emergency}.`;
  return (
    <p className="c-problem" role="alert">
      {text}
      {danger}
    </p>
  );
}
