import type { CaseSummary, Flag, Language, Offer, OrgType, Outcome, OutboxMessage } from "../../api/types";

export const DANGER: readonly Flag[] = ["unresponsive", "injured"];

export const FLAG_WORDS: Record<Flag, string> = {
  unresponsive: "not responding",
  injured: "injured",
  elderly: "elderly",
  woman: "a woman",
  children: "children",
  no_blanket: "no blanket",
};

const TIER_PLURAL: Record<string, string> = {
  caretaker: "shelter caretakers",
  volunteer: "volunteers",
  rescue_team: "rescue teams",
  control_room: "the control room",
  municipal: "the municipal body",
  reporter: "the reporter",
};

const TIER_ONE: Record<string, string> = {
  caretaker: "Shelter caretaker",
  volunteer: "Volunteer",
  rescue_team: "Rescue team",
  control_room: "Control room",
  municipal: "Municipal body",
  reporter: "Reporter",
};

export const tierPlural = (tier: string) => TIER_PLURAL[tier] ?? tier.replace(/_/g, " ");
export const tierOne = (tier: string) => TIER_ONE[tier] ?? tier.replace(/_/g, " ");

export const OUTCOME_WORDS: Record<Outcome | "no_update", string> = {
  taken_to_shelter: "taken to a shelter",
  helped_on_spot: "helped on the spot",
  refused_help: "refused help",
  not_found: "not found",
  ambulance: "ambulance called",
  other: "other",
  no_update: "no update from the responder",
};

const outcomeWords = (o: string) => OUTCOME_WORDS[o as Outcome] ?? o.replace(/_/g, " ");

export const KIND_WORDS: Record<OutboxMessage["kind"], string> = {
  offer: "Offer to take the case",
  recheck: "Asks if they are still there",
  unanswered: "Nobody took the case",
  gap_letter: "Letter for the reporter to send",
};

export const ORG_WORDS: Record<OrgType, string> = {
  ngo: "NGO",
  gurudwara: "Gurudwara",
  student_group: "Student group",
  individual: "Individual",
  other: "Other group",
};

export const OFFER_WORDS: Record<Offer, string> = {
  blankets: "blankets",
  transport: "transport",
  food: "food",
  first_aid: "first aid",
};

export const LANGUAGE_WORDS: Record<Language, string> = {
  en: "English",
  hi: "Hindi",
  pa: "Punjabi",
  ur: "Urdu",
};

export function hasDanger(flags: readonly Flag[]) {
  return flags.some((f) => DANGER.includes(f));
}

export function list(words: string[]) {
  if (words.length < 2) return words.join("");
  return `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;
}

export const people = (n: number) => `${n} ${n === 1 ? "person" : "people"}`;

export function caseStatus(c: CaseSummary): string {
  switch (c.status) {
    case "open":
      return c.current_tier ? `Asking ${tierPlural(c.current_tier)}` : "Finding responders";
    case "claimed":
      return `Taken by ${c.claimed_by_name ?? "a responder"}`;
    case "unanswered":
      return "Nobody took it";
    case "closed":
      return `Closed, ${outcomeWords(c.outcome ?? "no_update")}`;
  }
}

export function timelineWords(event: string, c: CaseSummary): string {
  if (event === "opened") return "Case opened";
  if (event === "no responder claimed it") return "Nobody took it";
  const offered = event.match(/^offered to (.+)$/);
  if (offered) return `Offered to ${tierPlural(offered[1])}`;
  const claimed = event.match(/^claimed by (.+)$/);
  if (claimed) {
    const who = claimed[1] === c.claimed_by && c.claimed_by_name ? c.claimed_by_name : tierOne(claimed[1].split("#")[0]);
    return `Taken by ${who}`;
  }
  const closed = event.match(/^closed: (.+)$/);
  if (closed) return `Closed, ${outcomeWords(closed[1])}`;
  return event;
}

const clockFmt = new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit" });
const dayFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short" });

export const clock = (iso: string | number) => clockFmt.format(new Date(iso)).replace(/\s?([ap])m$/i, " $1m");
export const day = (iso: string) => dayFmt.format(new Date(iso));

export function minutesSince(iso: string, now: number) {
  return Math.max(0, Math.floor((now - Date.parse(iso)) / 60000));
}

export function agoParts(iso: string, now: number): [string, string] {
  const m = minutesSince(iso, now);
  if (m < 1) return ["0", "min ago"];
  if (m < 100) return [String(m), "min ago"];
  const h = Math.floor(m / 60);
  if (h < 48) return [String(h), h === 1 ? "hour ago" : "hours ago"];
  return [String(Math.floor(h / 24)), "days ago"];
}

export function ago(iso: string, now: number) {
  const [n, unit] = agoParts(iso, now);
  return n === "0" ? "just now" : `${n} ${unit}`;
}

export function hours(start: string, end: string) {
  const fmt = (t: string) => {
    const [h, m] = t.split(":").map(Number);
    const suffix = h < 12 ? "am" : "pm";
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return m ? `${h12}:${String(m).padStart(2, "0")} ${suffix}` : `${h12} ${suffix}`;
  };
  return `${fmt(start)} to ${fmt(end)}`;
}

export const count = new Intl.NumberFormat("en-IN");
