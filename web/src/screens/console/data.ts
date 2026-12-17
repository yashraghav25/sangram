import { useCallback, useEffect, useRef, useState } from "react";
import type { api } from "../../api/client";
import {
  ApiError,
  type CaseSummary,
  type Hotspot,
  type OutboxMessage,
  type ShelterSummary,
  type VolunteerRecord,
} from "../../api/types";

export type Source = Pick<
  typeof api,
  "hotspots" | "cases" | "outbox" | "volunteers" | "shelters" | "approveVolunteer" | "revokeVolunteer"
>;

export type Data = {
  hotspots: Hotspot[];
  cases: CaseSummary[];
  outbox: OutboxMessage[];
  volunteers: VolunteerRecord[];
  shelters: ShelterSummary[];
};

export type Problem =
  | { kind: "expired" }
  | { kind: "forbidden" }
  | { kind: "network" }
  | { kind: "server"; message: string };

export const REFRESH_MS = 30_000;

function classify(err: unknown): Problem {
  if (err instanceof ApiError) {
    if (err.status === 401) return { kind: "expired" };
    if (err.status === 403) return { kind: "forbidden" };
    return { kind: "server", message: err.message };
  }
  return { kind: "network" };
}

export function useConsoleData(source: Source) {
  const [data, setData] = useState<Data | null>(null);
  const [loadedAt, setLoadedAt] = useState<number | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const lastRun = useRef(0);

  const refresh = useCallback(
    async (withShelters = false) => {
      if (inFlight.current) return;
      inFlight.current = true;
      lastRun.current = Date.now();
      setBusy(true);
      // Shelter occupancy changes twice a day and the list is the largest
      // response, so the 30-second cycle leaves it out.
      const [h, c, o, v, s] = await Promise.allSettled([
        source.hotspots(),
        source.cases(),
        source.outbox(),
        source.volunteers(),
        withShelters ? source.shelters() : Promise.resolve(null),
      ]);
      setData((prev) => {
        const next: Data = prev ?? { hotspots: [], cases: [], outbox: [], volunteers: [], shelters: [] };
        return {
          hotspots: h.status === "fulfilled" ? h.value.hotspots : next.hotspots,
          cases: c.status === "fulfilled" ? c.value.cases : next.cases,
          outbox: o.status === "fulfilled" ? o.value.outbox : next.outbox,
          volunteers: v.status === "fulfilled" ? v.value.volunteers : next.volunteers,
          shelters: s.status === "fulfilled" && s.value ? s.value.shelters : next.shelters,
        };
      });
      const failed = [h, c, o, v, s].find((r) => r.status === "rejected");
      if (failed) {
        setProblem(classify(failed.reason));
      } else {
        setProblem(null);
        setLoadedAt(Date.now());
      }
      inFlight.current = false;
      setBusy(false);
    },
    [source],
  );

  useEffect(() => {
    // Deferred so StrictMode's mount, unmount, mount in development fetches once.
    const first = window.setTimeout(() => void refresh(true), 0);
    let timer: number | undefined;
    const start = () => {
      window.clearInterval(timer);
      timer = window.setInterval(() => void refresh(), REFRESH_MS);
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        window.clearInterval(timer);
        return;
      }
      if (Date.now() - lastRun.current >= REFRESH_MS) void refresh();
      start();
    };
    if (document.visibilityState === "visible") start();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [refresh]);

  const replaceVolunteer = useCallback((v: VolunteerRecord) => {
    setData((prev) => prev && { ...prev, volunteers: prev.volunteers.map((x) => (x.id === v.id ? v : x)) });
  }, []);

  return { data, loadedAt, problem, busy, refresh, replaceVolunteer };
}

export function useNow(everyMs: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), everyMs);
    return () => window.clearInterval(t);
  }, [everyMs]);
  return now;
}
