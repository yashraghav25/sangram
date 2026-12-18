import {
  ApiError,
  type CaseStatusView,
  type Flag,
  type Instruction,
  type NearbyShelter,
  type ReportRequest,
  type ReportResponse,
} from "../../api/types";
import type { Fix, LocateFailure, Source } from "./source";

// Dev-only stand-in for the backend so the screen can be reviewed without it.
// Variants combine with commas: ?demo=denied,noshelter
//   denied | unavailable | slow   how geolocation behaves
//   offline                       first send fails, retry works
//   bad                           the API answers 400
//   noshelter | approx | joined   shape of the report response
//   recheck | closed | unanswered how the case progresses
//   photofail | photoslow         the photo upload fails, or outlasts the send timeout

const HERE: Fix = { lat: 28.6589, lon: 77.2262, accuracy: 18 };

// Fictional numbers: a real caretaker must never be dialled from a demo.
const SHELTERS: NearbyShelter[] = [
  shelter("011", "Fatehpuri Old Delhi Railway Station", "general", 28.66023, 77.2258, 131, "9999900011"),
  shelter("089", "Mori Gate BVK", "general", 28.66434, 77.22573, 42, "9999900089"),
  shelter("066", "Hall No. 4, Fatehpuri", "general", 28.65311, 77.21923, 18, null),
];

const WOMEN: NearbyShelter[] = [
  {
    ...shelter(
      "191",
      "Kabir Basti near Subzi Mandi Police Station (Women)",
      "women",
      28.67501,
      77.20349,
      9,
      "9999900191",
    ),
    location_approximate: true,
  },
];

function shelter(
  ns_code: string,
  name: string,
  kind: NearbyShelter["kind"],
  lat: number,
  lon: number,
  free: number,
  phone: string | null,
): NearbyShelter {
  return {
    ns_code,
    name,
    kind,
    lat,
    lon,
    distance_m: 0,
    location_approximate: false,
    free_beds_last_night: free,
    occupancy_night: delhiDate(-1),
    reported_at: `${delhiDate(0)}T07:56:00`,
    caretaker_phone: phone,
  };
}

function delhiDate(offsetDays: number): string {
  const d = new Date(Date.now() + offsetDays * 86_400_000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(d);
}

function metres(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const r = 6_371_000;
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return Math.round(2 * r * Math.asin(Math.sqrt(h)));
}

function km(m: number): string {
  return `${(m / 1000).toFixed(1)} km`;
}

// Mirrors src/common/instructions.py so the demo reads like the real thing.
function instructions(flags: Flag[], shelters: NearbyShelter[]): Instruction[] {
  const out: Instruction[] = [];
  if (flags.includes("unresponsive") || flags.includes("injured")) {
    out.push({
      id: "call_emergency",
      en: "Call 112 now. If they do not respond, are confused, or are shivering badly, it may be hypothermia. Stay with them until help comes.",
      hi: "अभी 112 पर फ़ोन करें। अगर वे जवाब नहीं दे रहे, उलझे हुए हैं या बहुत काँप रहे हैं, तो यह हाइपोथर्मिया हो सकता है। मदद आने तक उनके पास रहें।",
    });
  }
  out.push({
    id: "warmth",
    en: "Ask before you help. Offer a blanket or something warm to drink, and help them off the bare ground.",
    hi: "मदद से पहले पूछ लें। कंबल या कुछ गरम पीने को दें, और उन्हें नंगी ज़मीन से हटने में मदद करें।",
  });
  const s = shelters[0];
  if (s) {
    const approxEn = s.location_approximate ? ", approximate location" : "";
    const approxHi = s.location_approximate ? " (अनुमानित जगह)" : "";
    const phoneEn = s.caretaker_phone ? ` Caretaker: ${s.caretaker_phone}.` : "";
    const phoneHi = s.caretaker_phone ? ` केयरटेकर: ${s.caretaker_phone}।` : "";
    out.push({
      id: "nearest_shelter",
      en: `Nearest suitable shelter: ${s.name}, ${km(s.distance_m)} away${approxEn}. It had ${s.free_beds_last_night} free beds last night.${phoneEn}`,
      hi: `सबसे पास का रैन बसेरा: ${s.name}, ${km(s.distance_m)} दूर${approxHi}। कल रात वहाँ ${s.free_beds_last_night} बिस्तर ख़ाली थे।${phoneHi}`,
    });
  }
  out.push({
    id: "rescue_van",
    en: "Rescue vans are out now. Call DUSIB shelter control room on 14461 with this location.",
    hi: "रेस्क्यू वैन अभी चल रही हैं। इस जगह के साथ 14461 पर फ़ोन करें।",
  });
  return out;
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function demoSource(variants: Set<string>): Omit<Source, "pollMs"> {
  let attempts = 0;
  let sends = 0;
  let caseOpenedAt = 0;

  return {
    async locate() {
      await wait(variants.has("slow") ? 6_000 : 1_200);
      for (const failure of ["denied", "unavailable"] satisfies LocateFailure[]) {
        if (variants.has(failure)) throw failure;
      }
      return HERE;
    },

    async report(r: ReportRequest): Promise<ReportResponse> {
      await wait(900);
      attempts += 1;
      if (variants.has("offline") && attempts === 1) throw new TypeError("Failed to fetch");
      if (variants.has("bad")) throw new ApiError(400, "location is outside Delhi");
      sends += 1;

      const flags = r.flags ?? [];
      const pool = flags.includes("woman") || flags.includes("children") ? WOMEN : SHELTERS;
      const shelters = variants.has("noshelter")
        ? []
        : pool
            .map((s, i) => ({
              ...s,
              distance_m: metres(r, s),
              location_approximate: s.location_approximate || (variants.has("approx") && i === 0),
            }))
            .sort((a, b) => a.distance_m - b.distance_m);

      const firstOfEpisode = sends === 1 && !variants.has("joined");
      if (firstOfEpisode) caseOpenedAt = Date.now();
      const now = new Date().toISOString();
      return {
        report_id: `demo-${sends}`,
        case_id: firstOfEpisode ? "demo-case" : null,
        hotspot: {
          id: "demo-hotspot",
          lat: r.lat,
          lon: r.lon,
          state: "hot",
          confidence: 1,
          minutes_since_seen: 0,
          last_seen: now,
          reports: variants.has("joined") ? 3 : sends,
          people: r.people ?? 1,
          flags,
          recurring: true,
          nights_seen: 4,
          landmark: r.landmark ?? "",
          merged_with_earlier_reports: !firstOfEpisode,
        },
        instructions: instructions(flags, shelters),
        shelters,
      };
    },

    async photo(blob: Blob, signal: AbortSignal): Promise<string> {
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(resolve, variants.has("photoslow") ? 60_000 : 1_000);
        signal.addEventListener("abort", () => {
          clearTimeout(timer);
          reject(signal.reason);
        });
      });
      if (variants.has("photofail")) throw new TypeError("Failed to fetch");
      return `demo-photo-${blob.size}`;
    },

    async caseStatus(caseId: string): Promise<CaseStatusView> {
      await wait(300);
      const s = (Date.now() - caseOpenedAt) / 1000;
      const base: CaseStatusView = {
        case_id: caseId,
        status: "open",
        current_tier: "caretaker",
        outcome: null,
        recheck_due: false,
        updated_at: new Date().toISOString(),
        timeline: [],
      };
      if (variants.has("unanswered")) return { ...base, status: "unanswered", current_tier: "rescue_team" };
      if (variants.has("recheck")) return { ...base, recheck_due: s > 5 };
      if (s < 8) return base;
      if (variants.has("closed") && s > 16) return { ...base, status: "closed", outcome: "taken_to_shelter" };
      return { ...base, status: "claimed" };
    },
  };
}
