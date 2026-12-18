import { ApiError, type CaseView, type Outcome, type ResponderCredentials } from "../../api/types";

// Picked with ?demo=<scenario>; a bare ?demo is the open case.
export type Scenario =
  | ""
  | "danger"
  | "nophoto"
  | "taken"
  | "claimed"
  | "closed"
  | "unanswered"
  | "forbidden"
  | "missing"
  | "offline";

// Stands in for the blurred photo: a drawn street corner under a sodium lamp,
// with no person in it, so the demo never shows anyone real.
const SPOT_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300">
<defs>
<radialGradient id="g" cx="153" cy="68" r="170" gradientUnits="userSpaceOnUse">
<stop offset="0" stop-color="#F2A541" stop-opacity=".75"/><stop offset=".35" stop-color="#F2A541" stop-opacity=".22"/>
<stop offset="1" stop-color="#F2A541" stop-opacity="0"/></radialGradient>
<linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#121a20"/><stop offset="1" stop-color="#26323b"/></linearGradient>
</defs>
<rect width="400" height="300" fill="url(#s)"/>
<rect y="18" width="400" height="34" fill="#0d1317"/>
<rect x="250" y="52" width="46" height="178" fill="#151e24"/>
<rect x="306" y="96" width="94" height="134" fill="#1b252c"/>
<g stroke="#10171c" stroke-width="3">${Array.from({ length: 9 }, (_, i) => `<line x1="306" x2="400" y1="${104 + i * 14}" y2="${104 + i * 14}"/>`).join("")}</g>
<rect y="230" width="400" height="70" fill="#2b2a26"/>
<rect y="226" width="400" height="6" fill="#3a3832"/>
<rect x="40" y="196" width="62" height="34" rx="3" fill="#3b3226"/>
<rect x="52" y="186" width="40" height="12" rx="2" fill="#4a3f2e"/>
<rect x="115" y="62" width="5" height="168" fill="#0f1519"/>
<path d="M118 62 q20 -10 34 2" stroke="#0f1519" stroke-width="4" fill="none"/>
<rect x="144" y="60" width="18" height="7" rx="2" fill="#F2A541"/>
<rect width="400" height="300" fill="url(#g)"/>
<ellipse cx="160" cy="262" rx="150" ry="26" fill="#F2A541" opacity=".12"/>
</svg>`;
const SPOT_PHOTO = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(SPOT_SVG)}`;

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

function baseCase(caseId: string): CaseView {
  return {
    case_id: caseId,
    status: "open",
    claimed_by: null,
    you_claimed: false,
    photo_url: null,
    lat: 28.6593,
    lon: 77.2263,
    landmark: "Old Delhi railway station, outside gate 1, near the auto stand",
    people: 2,
    flags: ["no_blanket"],
    reported_at: new Date(Date.now() - 6 * 60_000).toISOString(),
    shelters: [
      {
        ns_code: "011",
        name: "Fatehpuri Old Delhi Railway Station",
        kind: "general",
        distance_m: 120,
        lat: 28.66023,
        lon: 77.2258,
        location_approximate: false,
        free_beds_last_night: 131,
        occupancy_night: "2026-12-16",
        reported_at: "2026-12-17T07:42:37+05:30",
        // Not the real caretaker's number, so tapping it in a demo rings nobody.
        caretaker_phone: "0000000000",
      },
      {
        ns_code: "252",
        name: "Porta Cabin 1 Dangal Maidan Parking",
        kind: "general",
        distance_m: 490,
        lat: 28.65775,
        lon: 77.231,
        location_approximate: false,
        free_beds_last_night: 18,
        occupancy_night: "2026-12-16",
        reported_at: "2026-12-17T08:05:12+05:30",
        caretaker_phone: null,
      },
      {
        ns_code: "089",
        name: "Mori Gate BVK",
        kind: "general",
        distance_m: 563,
        lat: 28.66434,
        lon: 77.22573,
        location_approximate: false,
        free_beds_last_night: 9,
        occupancy_night: "2026-12-16",
        reported_at: "2026-12-17T07:58:40+05:30",
        caretaker_phone: null,
      },
    ],
    timeline: [{ at: new Date(Date.now() - 6 * 60_000).toISOString(), event: "opened" }],
  };
}

export function demoApi(scenario: Scenario) {
  let current: CaseView | null = null;

  return {
    async viewCase(caseId: string): Promise<CaseView> {
      await wait(500);
      if (scenario === "offline") throw new TypeError("Failed to fetch");
      if (scenario === "forbidden") throw new ApiError(403, "unknown case or wrong code");
      if (scenario === "missing") throw new ApiError(404, "no such case");
      const v = baseCase(caseId);
      if (scenario === "danger") {
        v.people = 1;
        v.flags = ["injured", "no_blanket", "unresponsive"];
      }
      if (scenario === "claimed") Object.assign(v, { status: "claimed", claimed_by: "volunteer#demo" });
      if (scenario === "closed") Object.assign(v, { status: "closed", claimed_by: "volunteer#demo" });
      if (scenario === "unanswered") v.status = "unanswered";
      current ??= v;
      return current;
    },
    async claimCase(caseId: string, c: ResponderCredentials): Promise<CaseView> {
      await wait(700);
      if (scenario === "taken") throw new ApiError(409, "already taken");
      // Like the backend, the photo is only revealed once this responder has taken the case.
      current = {
        ...(current ?? baseCase(caseId)),
        status: "claimed",
        claimed_by: c.responder_id,
        you_claimed: true,
        photo_url: scenario === "nophoto" ? null : SPOT_PHOTO,
      };
      return current;
    },
    async reportOutcome(caseId: string, r: ResponderCredentials & { outcome: Outcome; note?: string }) {
      await wait(700);
      if (current) current = { ...current, status: "closed" };
      return { case_id: caseId, status: "closed" as const, outcome: r.outcome };
    },
  };
}
