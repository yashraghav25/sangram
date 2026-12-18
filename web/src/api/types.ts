// The contract between the web app and the backend (src/intake, src/cases,
// src/volunteers in the repo root). Field names match the JSON the Lambdas return.

export type Flag = "woman" | "children" | "elderly" | "injured" | "unresponsive" | "no_blanket";
export const FLAGS: Flag[] = ["no_blanket", "elderly", "woman", "children", "injured", "unresponsive"];

export type ShelterKind = "women" | "family" | "men" | "special" | "general";

export type Instruction = { id: string; en: string; hi: string };

export type NearbyShelter = {
  ns_code: string;
  name: string;
  kind: ShelterKind;
  distance_m: number;
  lat: number;
  lon: number;
  location_approximate: boolean;
  free_beds_last_night: number;
  occupancy_night: string | null;
  reported_at: string | null;
  caretaker_phone: string | null;
};

export type HotspotState = "hot" | "fading" | "quiet";

export type Hotspot = {
  id: string;
  lat: number;
  lon: number;
  state: HotspotState;
  confidence: number;
  minutes_since_seen: number;
  last_seen: string;
  reports: number;
  people: number;
  flags: Flag[];
  recurring: boolean;
  nights_seen: number;
  landmark: string;
};

// POST /reports
export type ReportRequest = {
  lat: number;
  lon: number;
  people?: number;
  flags?: Flag[];
  landmark?: string;
  /** From POST /photos; the photo is blurred server-side before any responder can see it. */
  photo_id?: string;
};

// POST /photos: a presigned S3 POST for one JPEG (max 5 MB). Faces are blurred
// by Rekognition and the original deleted before the photo can be viewed.
export type PhotoUpload = { photo_id: string; upload: { url: string; fields: Record<string, string> } };
export type ReportResponse = {
  report_id: string;
  case_id: string | null;
  hotspot: Hotspot & { merged_with_earlier_reports: boolean };
  instructions: Instruction[];
  shelters: NearbyShelter[];
};

export type CaseStatus = "open" | "claimed" | "closed" | "unanswered";
export type Tier = "caretaker" | "volunteer" | "rescue_team";
export type Outcome = "taken_to_shelter" | "helped_on_spot" | "refused_help" | "not_found" | "ambulance" | "other";
export const OUTCOMES: Outcome[] = ["taken_to_shelter", "helped_on_spot", "refused_help", "not_found", "ambulance", "other"];

export type TimelineEvent = { at: string; event: string };

// GET /cases/{case_id}/status (public: no names, phones or exact location)
export type CaseStatusView = {
  case_id: string;
  status: CaseStatus;
  current_tier: Tier | null;
  outcome: Outcome | null;
  recheck_due: boolean;
  updated_at: string;
  timeline: TimelineEvent[];
};

// POST /cases/{case_id}/view and /claim (responder holding a claim code)
export type ResponderCredentials = { responder_id: string; code: string };
export type CaseView = {
  case_id: string;
  status: CaseStatus;
  claimed_by: string | null;
  you_claimed: boolean;
  /** Short-lived link to the face-blurred photo of the spot, or null if none was taken or it is still being blurred. */
  photo_url: string | null;
  lat: number;
  lon: number;
  landmark: string;
  people: number;
  flags: Flag[];
  reported_at: string;
  shelters: NearbyShelter[];
  timeline: TimelineEvent[];
};

// POST /cases/{case_id}/outcome
export type OutcomeRequest = ResponderCredentials & { outcome: Outcome; note?: string };

// GET /shelters (public DUSIB data, no phone numbers)
export type ShelterSummary = {
  ns_code: string;
  name: string;
  kind: ShelterKind;
  category: string;
  lat: number;
  lon: number;
  location_approximate: boolean;
  capacity: number | null;
  free_beds_last_night: number | null;
  occupancy_night: string | null;
  reported_at: string | null;
};

// Operator routes (Cognito user in the "operators" group)
export type CaseSummary = {
  case_id: string;
  hotspot_id: string;
  status: CaseStatus;
  current_tier: Tier | null;
  lat: number;
  lon: number;
  landmark: string;
  people: number;
  flags: Flag[];
  reported_at: string;
  claimed_by: string | null;
  claimed_by_name: string | null;
  outcome: Outcome | null;
  timeline: TimelineEvent[];
};

export type OutboxMessage = {
  case_id: string;
  kind: "offer" | "recheck" | "unanswered" | "gap_letter";
  to: { id: string; tier: string; name: string; phone?: string; channel: "outbox" | "sms" | "email" };
  en: string;
  hi: string;
  status: "not_sent" | "queued" | "sent" | "failed";
  created_at: string;
  claim?: { path: string; responder_id: string; code: string };
  letter?: GapLetter;
};

export type GapLetter = {
  addressee: string;
  subject: string;
  body_en: string;
  body_hi: string;
  citations: { claim: string; source: string; url: string }[];
};

export type OrgType = "ngo" | "gurudwara" | "student_group" | "individual" | "other";
export type Offer = "blankets" | "transport" | "food" | "first_aid";
export type Language = "en" | "hi" | "pa" | "ur";

// PUT/GET /volunteers/me
export type VolunteerProfileInput = {
  name: string;
  org_type: OrgType;
  org?: string;
  area: { lat: number; lon: number; radius_m: number };
  hours: { start: string; end: string };
  can_offer?: Offer[];
  languages?: Language[];
  email_alerts?: boolean;
};
export type VolunteerProfile = Omit<VolunteerProfileInput, "email_alerts"> & {
  sms_alerts: boolean;
  phone: string | null;
  updated_at: string;
  /** Offers by email to the account's verified address; AWS sends a confirmation email first. */
  email_alerts: "off" | "pending_confirmation" | "on";
  blocked: boolean;
  cases_taken: number;
};

// GET /volunteers (operators)
export type VolunteerRecord = VolunteerProfile & { id: string; block_reason?: string | null; blocked_by?: string | null };

export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}
