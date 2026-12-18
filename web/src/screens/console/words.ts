import type { CaseSummary, Flag, Language, Offer, OrgType, Outcome, OutboxMessage, VolunteerRecord } from "../../api/types";
import type { Lang, Pair } from "../../ui";

type P = Pair<string>;

export const DANGER: readonly Flag[] = ["unresponsive", "injured"];

export const FLAG_WORDS: Record<Flag, P> = {
  unresponsive: { en: "not responding", hi: "जवाब नहीं दे रहे" },
  injured: { en: "injured", hi: "घायल" },
  elderly: { en: "elderly", hi: "बुज़ुर्ग" },
  woman: { en: "a woman", hi: "एक महिला" },
  children: { en: "children", hi: "बच्चे" },
  no_blanket: { en: "no blanket", hi: "कंबल नहीं" },
};

const TIER_PLURAL: Record<string, P> = {
  caretaker: { en: "shelter caretakers", hi: "रैन बसेरों के केयरटेकर" },
  volunteer: { en: "volunteers", hi: "स्वयंसेवक" },
  rescue_team: { en: "rescue teams", hi: "रेस्क्यू टीमें" },
  control_room: { en: "the control room", hi: "कंट्रोल रूम" },
  municipal: { en: "the municipal body", hi: "नगर निकाय" },
  reporter: { en: "the reporter", hi: "सूचना देने वाले" },
};

const TIER_ONE: Record<string, P> = {
  caretaker: { en: "Shelter caretaker", hi: "रैन बसेरे के केयरटेकर" },
  volunteer: { en: "Volunteer", hi: "स्वयंसेवक" },
  rescue_team: { en: "Rescue team", hi: "रेस्क्यू टीम" },
  control_room: { en: "Control room", hi: "कंट्रोल रूम" },
  municipal: { en: "Municipal body", hi: "नगर निकाय" },
  reporter: { en: "Reporter", hi: "सूचना देने वाले" },
};

export const tierPlural = (tier: string, lang: Lang) => TIER_PLURAL[tier]?.[lang] ?? tier.replace(/_/g, " ");
export const tierOne = (tier: string, lang: Lang) => TIER_ONE[tier]?.[lang] ?? tier.replace(/_/g, " ");

export const OUTCOME_WORDS: Record<Outcome | "no_update", P> = {
  taken_to_shelter: { en: "taken to a shelter", hi: "रैन बसेरे ले जाया गया" },
  helped_on_spot: { en: "helped on the spot", hi: "वहीं मदद की गई" },
  refused_help: { en: "refused help", hi: "मदद लेने से मना किया" },
  not_found: { en: "not found", hi: "वहाँ नहीं मिले" },
  ambulance: { en: "ambulance called", hi: "एम्बुलेंस बुलाई गई" },
  other: { en: "other", hi: "अन्य" },
  no_update: { en: "no update from the responder", hi: "मदद करने वाले से कोई ख़बर नहीं" },
};

const outcomeWords = (o: string, lang: Lang) => OUTCOME_WORDS[o as Outcome]?.[lang] ?? o.replace(/_/g, " ");

export const KIND_WORDS: Record<OutboxMessage["kind"], P> = {
  offer: { en: "Offer to take the case", hi: "केस लेने का अनुरोध" },
  recheck: { en: "Asks if they are still there", hi: "पूछता है कि क्या वे अब भी वहीं हैं" },
  unanswered: { en: "Nobody took the case", hi: "किसी ने केस नहीं लिया" },
  gap_letter: { en: "Letter for the reporter to send", hi: "सूचना देने वाले के भेजने के लिए पत्र" },
};

export const ORG_WORDS: Record<OrgType, P> = {
  ngo: { en: "NGO", hi: "एनजीओ" },
  gurudwara: { en: "Gurudwara", hi: "गुरुद्वारा" },
  student_group: { en: "Student group", hi: "छात्र समूह" },
  individual: { en: "On their own", hi: "अपने तौर पर" },
  other: { en: "Other group", hi: "अन्य समूह" },
};

export const OFFER_WORDS: Record<Offer, P> = {
  blankets: { en: "blankets", hi: "कंबल" },
  transport: { en: "transport", hi: "गाड़ी" },
  food: { en: "food", hi: "खाना" },
  first_aid: { en: "first aid", hi: "प्राथमिक उपचार" },
};

export const LANGUAGE_WORDS: Record<Language, P> = {
  en: { en: "English", hi: "अंग्रेज़ी" },
  hi: { en: "Hindi", hi: "हिंदी" },
  pa: { en: "Punjabi", hi: "पंजाबी" },
  ur: { en: "Urdu", hi: "उर्दू" },
};

export const EMAIL_WORDS: Record<VolunteerRecord["email_alerts"], P> = {
  on: { en: "Email offers on", hi: "ईमेल से अनुरोध चालू" },
  pending_confirmation: { en: "Email waiting for them to confirm", hi: "ईमेल: उनकी पुष्टि बाकी" },
  off: { en: "Email off", hi: "ईमेल बंद" },
};

export function hasDanger(flags: readonly Flag[]) {
  return flags.some((f) => DANGER.includes(f));
}

export function list(words: string[], lang: Lang) {
  if (words.length < 2) return words.join("");
  return `${words.slice(0, -1).join(", ")} ${lang === "hi" ? "और" : "and"} ${words[words.length - 1]}`;
}

export const people = (n: number, lang: Lang) =>
  lang === "hi" ? `${n} ${n === 1 ? "व्यक्ति" : "लोग"}` : `${n} ${n === 1 ? "person" : "people"}`;

export function caseStatus(c: CaseSummary, lang: Lang): string {
  const hi = lang === "hi";
  switch (c.status) {
    case "open":
      if (!c.current_tier) return hi ? "मदद करने वालों को ढूँढ रहे हैं" : "Finding responders";
      return hi ? `${tierPlural(c.current_tier, lang)} से पूछ रहे हैं` : `Asking ${tierPlural(c.current_tier, lang)}`;
    case "claimed":
      return hi
        ? `${c.claimed_by_name ?? "एक मदद करने वाले"} ने लिया`
        : `Taken by ${c.claimed_by_name ?? "a responder"}`;
    case "unanswered":
      return hi ? "किसी ने नहीं लिया" : "Nobody took it";
    case "closed":
      return `${hi ? "बंद" : "Closed"}, ${outcomeWords(c.outcome ?? "no_update", lang)}`;
  }
}

export function timelineWords(event: string, c: CaseSummary, lang: Lang): string {
  const hi = lang === "hi";
  if (event === "opened") return hi ? "केस खुला" : "Case opened";
  if (event === "no responder claimed it") return hi ? "किसी ने नहीं लिया" : "Nobody took it";
  const offered = event.match(/^offered to (.+)$/);
  if (offered) {
    const who = tierPlural(offered[1], lang);
    return hi ? `${who} को अनुरोध भेजा` : `Offered to ${who}`;
  }
  const claimed = event.match(/^claimed by (.+)$/);
  if (claimed) {
    const who =
      claimed[1] === c.claimed_by && c.claimed_by_name ? c.claimed_by_name : tierOne(claimed[1].split("#")[0], lang);
    return hi ? `${who} ने लिया` : `Taken by ${who}`;
  }
  const closed = event.match(/^closed: (.+)$/);
  if (closed) return `${hi ? "बंद" : "Closed"}, ${outcomeWords(closed[1], lang)}`;
  return event;
}

const clockFmt = new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit" });
const dayFmt: Record<Lang, Intl.DateTimeFormat> = {
  en: new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short" }),
  hi: new Intl.DateTimeFormat("hi-IN", { day: "numeric", month: "short" }),
};

// Spoken Hindi names the part of the day ("रात 9:30") rather than using am/pm.
function dayPart(h: number) {
  if (h >= 4 && h < 12) return "सुबह";
  if (h >= 12 && h < 16) return "दोपहर";
  if (h >= 16 && h < 19) return "शाम";
  return "रात";
}

function hiTime(h: number, m: number) {
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${dayPart(h)} ${h12}${m ? `:${String(m).padStart(2, "0")}` : ""}`;
}

export function clock(iso: string | number, lang: Lang) {
  const d = new Date(iso);
  if (lang === "hi") {
    const h = d.getHours();
    return `${dayPart(h)} ${h % 12 === 0 ? 12 : h % 12}:${String(d.getMinutes()).padStart(2, "0")}`;
  }
  return clockFmt.format(d).replace(/\s?([ap])m$/i, " $1m");
}

export const day = (iso: string, lang: Lang) => dayFmt[lang].format(new Date(iso));

export function minutesSince(iso: string, now: number) {
  return Math.max(0, Math.floor((now - Date.parse(iso)) / 60000));
}

export function agoParts(iso: string, now: number, lang: Lang): [string, string] {
  const hi = lang === "hi";
  const m = minutesSince(iso, now);
  if (m < 100) return [String(m), hi ? "मिनट पहले" : "min ago"];
  const h = Math.floor(m / 60);
  if (h < 48) return [String(h), hi ? (h === 1 ? "घंटा पहले" : "घंटे पहले") : h === 1 ? "hour ago" : "hours ago"];
  return [String(Math.floor(h / 24)), hi ? "दिन पहले" : "days ago"];
}

export function ago(iso: string, now: number, lang: Lang) {
  const [n, unit] = agoParts(iso, now, lang);
  if (n === "0") return lang === "hi" ? "अभी" : "just now";
  return `${n} ${unit}`;
}

export function hours(start: string, end: string, lang: Lang) {
  const [sh, sm] = start.split(":").map(Number);
  const [eh, em] = end.split(":").map(Number);
  if (lang === "hi") return `${hiTime(sh, sm)} से ${hiTime(eh, em)} बजे तक`;
  const fmt = (h: number, m: number) => {
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return `${h12}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h < 12 ? "am" : "pm"}`;
  };
  return `${fmt(sh, sm)} to ${fmt(eh, em)}`;
}

export const count = new Intl.NumberFormat("en-IN");
