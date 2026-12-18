import type { Language, Offer, OrgType, VolunteerProfile, VolunteerProfileInput } from "../../api/types";
import { config } from "../../config";

export type Text = { hi: string; en: string };

export const ORG_TYPES: OrgType[] = ["ngo", "gurudwara", "student_group", "individual", "other"];
export const OFFERS: Offer[] = ["blankets", "transport", "food", "first_aid"];
export const LANGUAGES: Language[] = ["hi", "en", "pa", "ur"];

export const MIN_RADIUS_M = 100;
export const MAX_RADIUS_M = 5000;
const MAX_TEXT = 100;
// Mirrors radius_km in cities/delhi.json; the web config only carries the centre.
const CITY_RADIUS_M = 40_000;
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

export type Point = { lat: number; lon: number };

export type Draft = {
  name: string;
  org_type: OrgType | "";
  org: string;
  area: Point | null;
  radius_m: number;
  start: string;
  end: string;
  can_offer: Offer[];
  languages: Language[];
  email_alerts: boolean;
};

export type DraftField = "name" | "org_type" | "org" | "area" | "hours";
export type DraftErrors = Partial<Record<DraftField, Text>>;

export function emptyDraft(): Draft {
  return {
    name: "",
    org_type: "",
    org: "",
    area: null,
    radius_m: 1000,
    start: "21:00",
    end: "05:00",
    can_offer: [],
    languages: [],
    email_alerts: false,
  };
}

export function draftOf(p: VolunteerProfile): Draft {
  return {
    name: p.name,
    org_type: p.org_type,
    org: p.org ?? "",
    area: { lat: p.area.lat, lon: p.area.lon },
    radius_m: p.area.radius_m,
    start: p.hours.start,
    end: p.hours.end,
    can_offer: p.can_offer ?? [],
    languages: p.languages ?? [],
    email_alerts: p.email_alerts !== "off",
  };
}

function distanceM(a: Point, b: Point): number {
  const rad = Math.PI / 180;
  const dp = (b.lat - a.lat) * rad;
  const dl = (b.lon - a.lon) * rad;
  const h = Math.sin(dp / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dl / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.sqrt(h));
}

export function insideCity(p: Point): boolean {
  return distanceM(p, config.city.centre) <= CITY_RADIUS_M;
}

const squash = (s: string) => s.split(/\s+/).filter(Boolean).join(" ");

export function validate(d: Draft): { errors: DraftErrors; input: VolunteerProfileInput | null } {
  const errors: DraftErrors = {};
  const name = squash(d.name);
  const org = squash(d.org);
  if (!name) errors.name = { hi: "अपना नाम लिखें।", en: "Write your name." };
  else if (name.length > MAX_TEXT) errors.name = { hi: "नाम 100 अक्षरों तक रखें।", en: "Keep the name to 100 characters." };
  if (!d.org_type) errors.org_type = { hi: "इनमें से एक चुनें।", en: "Choose one of these." };
  if (org.length > MAX_TEXT) errors.org = { hi: "नाम 100 अक्षरों तक रखें।", en: "Keep the name to 100 characters." };
  if (!d.area) {
    errors.area = { hi: "नक्शे पर अपना इलाका चुनें।", en: "Choose your area on the map." };
  } else if (!insideCity(d.area)) {
    errors.area = OUTSIDE_CITY;
  } else if (!Number.isInteger(d.radius_m) || d.radius_m < MIN_RADIUS_M || d.radius_m > MAX_RADIUS_M) {
    errors.area = { hi: "दूरी 100 मीटर से 5 किलोमीटर के बीच रखें।", en: "Keep the distance between 100 m and 5 km." };
  }
  if (!HHMM.test(d.start) || !HHMM.test(d.end))
    errors.hours = { hi: "शुरू और ख़त्म होने का समय चुनें।", en: "Choose a start and end time." };

  if (Object.keys(errors).length || !d.area || !d.org_type) return { errors, input: null };
  const input: VolunteerProfileInput = {
    name,
    org_type: d.org_type,
    area: { lat: round6(d.area.lat), lon: round6(d.area.lon), radius_m: d.radius_m },
    hours: { start: d.start, end: d.end },
    can_offer: OFFERS.filter((o) => d.can_offer.includes(o)),
    languages: LANGUAGES.filter((l) => d.languages.includes(l)),
    email_alerts: d.email_alerts,
  };
  if (org) input.org = org;
  return { errors, input };
}

const round6 = (x: number) => Math.round(x * 1e6) / 1e6;

export const OUTSIDE_CITY: Text = {
  hi: "यह जगह दिल्ली से बाहर है। दिल्ली के अंदर कोई जगह चुनें।",
  en: "That place is outside Delhi. Choose a place inside Delhi.",
};

const WALK_M_PER_MIN = 80;
const SCOOTER_M_PER_MIN = 400;

export function radiusWords(m: number): Text {
  const dist: Text =
    m < 1000
      ? { hi: `${m} मीटर`, en: `${m} metres` }
      : { hi: `${trim(m / 1000)} किलोमीटर`, en: `${trim(m / 1000)} km` };
  const walk = Math.max(1, Math.round(m / WALK_M_PER_MIN));
  if (walk <= 40) {
    return {
      hi: `इस जगह से ${dist.hi} तक, यानी पैदल लगभग ${walk} मिनट`,
      en: `Up to ${dist.en} from this point, about a ${walk}-minute walk`,
    };
  }
  const ride = Math.max(1, Math.round(m / SCOOTER_M_PER_MIN));
  return {
    hi: `इस जगह से ${dist.hi} तक, यानी स्कूटर से लगभग ${ride} मिनट`,
    en: `Up to ${dist.en} from this point, about ${ride} minutes by scooter`,
  };
}

const trim = (x: number) => (Math.round(x * 10) / 10).toString();

export const toMin = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
const fromMin = (m: number) => {
  const x = ((m % 1440) + 1440) % 1440;
  return `${String(Math.floor(x / 60)).padStart(2, "0")}:${String(x % 60).padStart(2, "0")}`;
};

function hiPeriod(h: number): string {
  if (h < 4) return "रात";
  if (h < 12) return "सुबह";
  if (h < 16) return "दोपहर";
  if (h < 20) return "शाम";
  return "रात";
}

export function timeWords(hhmm: string): Text {
  const h = Number(hhmm.slice(0, 2));
  const mm = hhmm.slice(3, 5);
  const h12 = h % 12 === 0 ? 12 : h % 12;
  const clock = mm === "00" ? `${h12}` : `${h12}:${mm}`;
  let en = `${clock} ${h < 12 ? "am" : "pm"}`;
  if (hhmm === "00:00") en = "midnight";
  if (hhmm === "12:00") en = "noon";
  return { hi: `${hiPeriod(h)} ${clock} बजे`, en };
}

export function spanMinutes(start: string, end: string): number {
  return (toMin(end) - toMin(start) + 1440) % 1440 || 1440;
}

function durationWords(min: number): Text {
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (!m) return { hi: `${h} घंटे`, en: `${h} ${h === 1 ? "hour" : "hours"}` };
  if (!h) return { hi: `${m} मिनट`, en: `${m} minutes` };
  return { hi: `${h} घंटे ${m} मिनट`, en: `${h} h ${m} min` };
}

export function hoursWords(start: string, end: string): Text {
  const span = spanMinutes(start, end);
  if (span === 1440) return { hi: "पूरे 24 घंटे", en: "All 24 hours" };
  const s = timeWords(start);
  const e = timeWords(end);
  const d = durationWords(span);
  const overnight = toMin(end) <= toMin(start);
  return {
    hi: `${s.hi} से ${e.hi} तक (${d.hi})`,
    en: `${s.en} to ${e.en}${overnight && toMin(end) > 0 ? " next morning" : ""} (${d.en})`,
  };
}

const STEP = 30;

export function slots(first: string, include: string[]): string[] {
  const base = toMin(first);
  const out: string[] = [];
  for (let i = 0; i < 1440; i += STEP) out.push(fromMin(base + i));
  for (const t of include) {
    if (HHMM.test(t) && !out.includes(t)) out.push(t);
  }
  return out.sort((a, b) => ((toMin(a) - base + 1440) % 1440) - ((toMin(b) - base + 1440) % 1440));
}

export const afterStart = (start: string) => fromMin(toMin(start) + STEP);

export function zoomFor(radius_m: number, lat: number): number {
  // Fit the circle's diameter into roughly 210px of a 390px-wide phone map. MapLibre zoom is
  // defined on 512px tiles, so zoom 0 is 78,271.5 m per pixel at the equator, not 156,543.
  const metresPerPx = (2 * radius_m) / 210;
  const z = Math.log2((78_271.517 * Math.cos((lat * Math.PI) / 180)) / metresPerPx);
  return Math.max(9, Math.min(16, Math.round(z * 2) / 2));
}

export type Place = { id: string; name: Text; lat: number; lon: number };

export const PLACES: Place[] = [
  { id: "kashmere-gate", name: { hi: "कश्मीरी गेट ISBT", en: "Kashmere Gate ISBT" }, lat: 28.6675, lon: 77.2285 },
  { id: "jama-masjid", name: { hi: "जामा मस्जिद", en: "Jama Masjid" }, lat: 28.6507, lon: 77.2334 },
  { id: "ndls", name: { hi: "नई दिल्ली रेलवे स्टेशन", en: "New Delhi Railway Station" }, lat: 28.643, lon: 77.2194 },
  { id: "bangla-sahib", name: { hi: "गुरुद्वारा बंगला साहिब", en: "Gurudwara Bangla Sahib" }, lat: 28.6264, lon: 77.2091 },
  { id: "nizamuddin", name: { hi: "हज़रत निज़ामुद्दीन दरगाह", en: "Nizamuddin Dargah" }, lat: 28.5913, lon: 77.2425 },
  { id: "sarai-kale-khan", name: { hi: "सराय काले ख़ाँ", en: "Sarai Kale Khan" }, lat: 28.5893, lon: 77.256 },
  { id: "aiims", name: { hi: "एम्स", en: "AIIMS" }, lat: 28.5672, lon: 77.21 },
  { id: "anand-vihar", name: { hi: "आनंद विहार ISBT", en: "Anand Vihar ISBT" }, lat: 28.6469, lon: 77.3159 },
];

export function indianMobile(raw: string): string | null {
  let digits = raw.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) digits = digits.slice(2);
  else if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  return /^[6-9]\d{9}$/.test(digits) ? `+91${digits}` : null;
}

export function showPhone(e164: string): string {
  const d = e164.replace(/^\+91/, "");
  return d.length === 10 ? `+91 ${d.slice(0, 5)} ${d.slice(5)}` : e164;
}

export const emailOk = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim());

export const passwordOk = (s: string) => s.length >= 10 && /[a-z]/.test(s) && /\d/.test(s);
