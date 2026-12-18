import { api } from "../../api/client";
import type { CaseStatusView, ReportRequest, ReportResponse } from "../../api/types";
import { uploadPhoto } from "./photo";

export type Fix = { lat: number; lon: number; accuracy: number };
export type LocateFailure = "denied" | "unavailable" | "unsupported";

export type Source = {
  locate: () => Promise<Fix>;
  report: (r: ReportRequest) => Promise<ReportResponse>;
  /** Uploads a prepared JPEG and resolves to its photo_id. */
  photo: (blob: Blob, signal: AbortSignal) => Promise<string>;
  caseStatus: (caseId: string) => Promise<CaseStatusView>;
  pollMs: number;
};

function locate(): Promise<Fix> {
  return new Promise((resolve, reject) => {
    if (!("geolocation" in navigator)) return reject("unsupported" satisfies LocateFailure);
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lon: p.coords.longitude, accuracy: p.coords.accuracy }),
      (e) => reject((e.code === e.PERMISSION_DENIED ? "denied" : "unavailable") satisfies LocateFailure),
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 60_000 },
    );
  });
}

const live: Source = { locate, report: api.report, photo: uploadPhoto, caseStatus: api.caseStatus, pollMs: 20_000 };

function devSource(): Source {
  const params = new URLSearchParams(window.location.search);
  if (!params.has("demo")) return live;
  const variants = new Set((params.get("demo") ?? "").split(",").filter(Boolean));
  const fixtures = import("./fixtures").then((f) => f.demoSource(variants));
  return {
    locate: () => fixtures.then((s) => s.locate()),
    report: (r) => fixtures.then((s) => s.report(r)),
    photo: (blob, signal) => fixtures.then((s) => s.photo(blob, signal)),
    caseStatus: (id) => fixtures.then((s) => s.caseStatus(id)),
    pollMs: 4_000,
  };
}

// The DEV check must stay a bare constant so production builds drop
// devSource and with it the fixtures chunk.
export const source: Source = import.meta.env.DEV ? devSource() : live;
