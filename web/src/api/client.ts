import { config } from "../config";
import { idToken } from "../auth";
import {
  ApiError,
  type CaseStatusView,
  type CaseSummary,
  type CaseView,
  type Hotspot,
  type OutboxMessage,
  type OutcomeRequest,
  type PhotoUpload,
  type ReportRequest,
  type ReportResponse,
  type ResponderCredentials,
  type ShelterSummary,
  type VolunteerProfile,
  type VolunteerProfileInput,
  type VolunteerRecord,
} from "./types";

type Auth = "none" | "user";

async function call<T>(method: string, path: string, body?: unknown, auth: Auth = "none"): Promise<T> {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers["content-type"] = "application/json";
  if (auth === "user") {
    const token = await idToken();
    if (!token) throw new ApiError(401, "Sign in first.");
    headers.authorization = token;
  }
  const res = await fetch(`${config.apiUrl}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) throw new ApiError(res.status, data?.error ?? `Request failed (${res.status})`);
  return data as T;
}

const enc = encodeURIComponent;

export const api = {
  report: (r: ReportRequest) => call<ReportResponse>("POST", "/reports", r),
  photoUpload: () => call<PhotoUpload>("POST", "/photos"),
  caseStatus: (caseId: string) => call<CaseStatusView>("GET", `/cases/${enc(caseId)}/status`),

  viewCase: (caseId: string, c: ResponderCredentials) => call<CaseView>("POST", `/cases/${enc(caseId)}/view`, c),
  claimCase: (caseId: string, c: ResponderCredentials) => call<CaseView>("POST", `/cases/${enc(caseId)}/claim`, c),
  reportOutcome: (caseId: string, r: OutcomeRequest) =>
    call<{ case_id: string; status: "closed"; outcome: string }>("POST", `/cases/${enc(caseId)}/outcome`, r),

  shelters: () => call<{ shelters: ShelterSummary[] }>("GET", "/shelters"),

  hotspots: () => call<{ city: string; as_of: string; hotspots: Hotspot[] }>("GET", "/hotspots", undefined, "user"),
  cases: () => call<{ cases: CaseSummary[] }>("GET", "/cases", undefined, "user"),
  outbox: () => call<{ outbox: OutboxMessage[] }>("GET", "/outbox", undefined, "user"),
  volunteers: () => call<{ volunteers: VolunteerRecord[] }>("GET", "/volunteers", undefined, "user"),
  blockVolunteer: (id: string, reason: string) =>
    call<VolunteerRecord>("POST", `/volunteers/${enc(id)}/block`, { reason }, "user"),
  unblockVolunteer: (id: string) => call<void>("DELETE", `/volunteers/${enc(id)}/block`, undefined, "user"),

  myProfile: () => call<VolunteerProfile>("GET", "/volunteers/me", undefined, "user"),
  saveProfile: (p: VolunteerProfileInput) => call<VolunteerProfile>("PUT", "/volunteers/me", p, "user"),
  deleteProfile: () => call<void>("DELETE", "/volunteers/me", undefined, "user"),
};
