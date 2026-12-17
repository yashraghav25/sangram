import { fetchAuthSession, signOut } from "aws-amplify/auth";
import { useCallback, useEffect, useMemo, useState } from "react";
import { NavLink, Route, Routes, useLocation } from "react-router-dom";
import { api } from "../../api/client";
import { groups } from "../../auth";
import { config } from "../../config";
import { type Problem, type Source, useConsoleData, useNow } from "./data";
import { MapView, type Selection } from "./MapView";
import { OutboxView } from "./Outbox";
import { type Gate, SignIn } from "./SignIn";
import { VolunteersView } from "./Volunteers";
import { clock, count } from "./words";
import "./console.css";

const wantsDemo = import.meta.env.DEV && new URLSearchParams(window.location.search).has("demo");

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

  const end = useCallback(async (note: string) => {
    await signOut().catch(() => undefined);
    setGate({ kind: "signedOut", note });
  }, []);
  const onSignOut = useCallback(() => void end("Signed out."), [end]);
  const onExpired = useCallback(() => void end("Your sign-in ended. Sign in again to keep watching."), [end]);

  if (wantsDemo) return demo ? <Desk source={demo} demo onSignOut={() => window.location.assign("/console")} /> : null;
  if (gate.kind !== "operator") return <SignIn gate={gate} onGate={setGate} afterSignIn={checkGroups} />;
  return <Desk source={api} onSignOut={onSignOut} onExpired={onExpired} />;
}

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
      waiting: data.volunteers.filter((v) => !v.approved).length,
    };
  }, [data]);

  return (
    <div className="c-app">
      <header className="c-head">
        <p className="c-brand">Sangram</p>
        <nav className="c-nav" aria-label="Console views">
          <NavLink end to={{ pathname: "/console", search: q }}>
            Map
          </NavLink>
          <NavLink to={{ pathname: "/console/outbox", search: q }}>Outbox</NavLink>
          <NavLink to={{ pathname: "/console/volunteers", search: q }}>
            Volunteers
            {stats && stats.waiting > 0 && <span className="c-nav-count">{stats.waiting} to review</span>}
          </NavLink>
        </nav>
        <div className="c-stats">
          <Stat n={stats?.open} label="open cases" />
          <Stat n={stats?.hot} label="hot hotspots" />
          <Stat n={stats?.beds} label="beds free last night" />
        </div>
        <div className="c-actions">
          {demo && <span className="c-demo">Demo data, nothing is live</span>}
          <Updated loadedAt={loadedAt} busy={busy} />
          <button type="button" className="c-textbtn" onClick={() => void refresh(true)} disabled={busy}>
            {busy ? "Refreshing" : "Refresh"}
          </button>
          <button type="button" className="c-textbtn" onClick={onSignOut}>
            {demo ? "Leave demo" : "Sign out"}
          </button>
        </div>
      </header>
      {problem && problem.kind !== "expired" && <ProblemBar problem={problem} loadedAt={loadedAt} />}
      {!data ? (
        <p className="c-loading">Loading tonight's reports.</p>
      ) : (
        <Routes>
          <Route
            path="outbox"
            element={<OutboxView outbox={data.outbox} cases={data.cases} />}
          />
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
  const now = useNow(1000);
  if (loadedAt === null) return <span className="c-updated">{busy ? "Loading" : "Not loaded yet"}</span>;
  const s = Math.max(0, Math.round((now - loadedAt) / 1000));
  const text = s < 5 ? "updated just now" : s < 120 ? `updated ${s}s ago` : `updated ${Math.round(s / 60)} min ago`;
  return (
    <span className="c-updated" title={`Last updated at ${clock(loadedAt)}`}>
      {text}
    </span>
  );
}

function ProblemBar({ problem, loadedAt }: { problem: Problem; loadedAt: number | null }) {
  const since = loadedAt ? ` Showing what loaded at ${clock(loadedAt)}.` : "";
  const text =
    problem.kind === "forbidden"
      ? "Sangram refused this account's request. Ask your administrator to check it is in the operators group, then sign in again."
      : problem.kind === "network"
        ? `Can't reach Sangram.${since} Trying again every 30 seconds while this tab is open.`
        : problem.kind === "server"
          ? `Sangram returned an error: ${problem.message}.${since} Trying again every 30 seconds.`
          : "Your sign-in ended. Sign in again to keep watching.";
  return (
    <p className="c-problem" role="alert">
      {text} If a person is in danger now, call {config.city.emergency}.
    </p>
  );
}
