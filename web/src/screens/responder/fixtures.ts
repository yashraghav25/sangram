import { ApiError, type CaseView, type Outcome, type ResponderCredentials } from "../../api/types";

// Picked with ?demo=<scenario>; a bare ?demo is the open case.
export type Scenario =
  "" | "danger" | "taken" | "claimed" | "closed" | "unanswered" | "forbidden" | "missing" | "offline";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

function baseCase(caseId: string): CaseView {
  return {
    case_id: caseId,
    status: "open",
    claimed_by: null,
    you_claimed: false,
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
      current = { ...(current ?? baseCase(caseId)), status: "claimed", claimed_by: c.responder_id, you_claimed: true };
      return current;
    },
    async reportOutcome(caseId: string, r: ResponderCredentials & { outcome: Outcome; note?: string }) {
      await wait(700);
      if (current) current = { ...current, status: "closed" };
      return { case_id: caseId, status: "closed" as const, outcome: r.outcome };
    },
  };
}
