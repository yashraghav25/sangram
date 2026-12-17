type Text = { hi: string; en: string };

// DUSIB timestamps carry no offset and are Delhi wall-clock time; reading
// them in the phone's own zone would shift them for anyone not set to IST.
const ZONE = "Asia/Kolkata";
const IST = "+05:30";

const MONTHS_HI = [
  "जनवरी",
  "फ़रवरी",
  "मार्च",
  "अप्रैल",
  "मई",
  "जून",
  "जुलाई",
  "अगस्त",
  "सितंबर",
  "अक्टूबर",
  "नवंबर",
  "दिसंबर",
];
const MONTHS_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function parse(iso: string): Date {
  return new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(iso) ? iso : iso + IST);
}

function delhiParts(d: Date) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: ZONE,
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(d);
  const n = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  return { y: n("year"), m: n("month"), d: n("day"), hour: n("hour"), minute: n("minute") };
}

function dayNumber(p: { y: number; m: number; d: number }): number {
  return Math.round(Date.UTC(p.y, p.m - 1, p.d) / 86_400_000);
}

function dayWord(then: { y: number; m: number; d: number }, now: Date): Text {
  const diff = dayNumber(delhiParts(now)) - dayNumber(then);
  if (diff === 0) return { hi: "आज", en: "today" };
  if (diff === 1) return { hi: "कल", en: "yesterday" };
  return { hi: `${then.d} ${MONTHS_HI[then.m - 1]} को`, en: `on ${then.d} ${MONTHS_EN[then.m - 1]}` };
}

function partOfDayHi(hour: number): string {
  if (hour >= 4 && hour < 12) return "सुबह";
  if (hour >= 12 && hour < 16) return "दोपहर";
  if (hour >= 16 && hour < 19) return "शाम";
  return "रात";
}

export function reportedAt(iso: string, now = new Date()): Text {
  const p = delhiParts(parse(iso));
  const mm = String(p.minute).padStart(2, "0");
  const h12 = p.hour % 12 || 12;
  const day = dayWord(p, now);
  return {
    hi: `${day.hi} ${partOfDayHi(p.hour)} ${h12}:${mm} बजे की जानकारी`,
    en: `reported ${h12}:${mm} ${p.hour < 12 ? "AM" : "PM"} ${day.en}`,
  };
}

export function whichNight(occupancyNight: string | null, now = new Date()): Text {
  const last = { hi: "कल रात", en: "last night" };
  if (!occupancyNight) return last;
  const [y, m, d] = occupancyNight.split("-").map(Number);
  if (dayNumber(delhiParts(now)) - dayNumber({ y, m, d }) <= 1) return last;
  return { hi: `${d} ${MONTHS_HI[m - 1]} की रात`, en: `on the night of ${d} ${MONTHS_EN[m - 1]}` };
}

export function distance(m: number): Text {
  if (m < 1000) {
    const r = Math.max(10, Math.round(m / 10) * 10);
    return { hi: `${r} मीटर`, en: `${r} m` };
  }
  const km = (m / 1000).toFixed(m < 10_000 ? 1 : 0);
  return { hi: `${km} किमी`, en: `${km} km` };
}

export function directionsUrl(lat: number, lon: number): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lon}`;
}

export function tel(phone: string): string {
  return `tel:${phone.replace(/[^\d+]/g, "")}`;
}
