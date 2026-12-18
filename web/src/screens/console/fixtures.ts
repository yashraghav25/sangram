import type {
  CaseSummary,
  GapLetter,
  Hotspot,
  OutboxMessage,
  ShelterSummary,
  VolunteerRecord,
} from "../../api/types";
import type { Source } from "./data";

const loaded = Date.now();
const at = (minutesAgo: number) => new Date(loaded - minutesAgo * 60000).toISOString();
const later = <T>(value: T) => new Promise<T>((resolve) => setTimeout(() => resolve(structuredClone(value)), 250));

const hotspots: Hotspot[] = [
  {
    id: "hs-oldd",
    lat: 28.6612,
    lon: 77.2281,
    state: "hot",
    confidence: 1,
    minutes_since_seen: 8,
    last_seen: at(8),
    reports: 3,
    people: 3,
    flags: ["elderly", "no_blanket"],
    recurring: true,
    nights_seen: 4,
    landmark: "Old Delhi railway station, platform 1 exit",
  },
  {
    id: "hs-kgate",
    lat: 28.6676,
    lon: 77.2289,
    state: "hot",
    confidence: 1,
    minutes_since_seen: 14,
    last_seen: at(14),
    reports: 1,
    people: 1,
    flags: ["unresponsive"],
    recurring: false,
    nights_seen: 1,
    landmark: "Kashmere Gate ISBT, under the Ring Road flyover",
  },
  {
    id: "hs-aiims",
    lat: 28.5684,
    lon: 77.2079,
    state: "fading",
    confidence: 0.63,
    minutes_since_seen: 85,
    last_seen: at(85),
    reports: 2,
    people: 5,
    flags: ["no_blanket", "children"],
    recurring: false,
    nights_seen: 1,
    landmark: "AIIMS metro gate 2, by the subway",
  },
  {
    id: "hs-anand",
    lat: 28.6469,
    lon: 77.3158,
    state: "fading",
    confidence: 0.36,
    minutes_since_seen: 133,
    last_seen: at(133),
    reports: 1,
    people: 2,
    flags: ["woman"],
    recurring: false,
    nights_seen: 1,
    landmark: "Anand Vihar ISBT, outside the bus terminal",
  },
  {
    id: "hs-skk",
    lat: 28.5893,
    lon: 77.2571,
    state: "quiet",
    confidence: 0.03,
    minutes_since_seen: 350,
    last_seen: at(350),
    reports: 9,
    people: 4,
    flags: ["no_blanket"],
    recurring: true,
    nights_seen: 6,
    landmark: "Sarai Kale Khan, near the ISBT footbridge",
  },
  {
    id: "hs-nzm",
    lat: 28.5912,
    lon: 77.2421,
    state: "quiet",
    confidence: 0.02,
    minutes_since_seen: 1290,
    last_seen: at(1290),
    reports: 1,
    people: 1,
    flags: [],
    recurring: false,
    nights_seen: 1,
    landmark: "Nizamuddin Dargah, Mathura Road side",
  },
];

const cases: CaseSummary[] = [
  {
    case_id: "hs-kgate-1766001720",
    hotspot_id: "hs-kgate",
    status: "open",
    current_tier: "caretaker",
    lat: 28.6676,
    lon: 77.2289,
    landmark: "Kashmere Gate ISBT, under the Ring Road flyover",
    people: 1,
    flags: ["unresponsive"],
    reported_at: at(14),
    claimed_by: null,
    claimed_by_name: null,
    outcome: null,
    timeline: [
      { at: at(14), event: "opened" },
      { at: at(14), event: "offered to caretaker" },
    ],
  },
  {
    case_id: "hs-oldd-1765999920",
    hotspot_id: "hs-oldd",
    status: "claimed",
    current_tier: "volunteer",
    lat: 28.6612,
    lon: 77.2281,
    landmark: "Old Delhi railway station, platform 1 exit",
    people: 3,
    flags: ["elderly", "no_blanket"],
    reported_at: at(44),
    claimed_by: "vol-harpreet",
    claimed_by_name: "Harpreet Kaur",
    outcome: null,
    timeline: [
      { at: at(44), event: "opened" },
      { at: at(44), event: "offered to caretaker" },
      { at: at(36), event: "offered to volunteer" },
      { at: at(29), event: "claimed by vol-harpreet" },
    ],
  },
  {
    case_id: "hs-anand-1765994760",
    hotspot_id: "hs-anand",
    status: "unanswered",
    current_tier: "rescue_team",
    lat: 28.6469,
    lon: 77.3158,
    landmark: "Anand Vihar ISBT, outside the bus terminal",
    people: 2,
    flags: ["woman"],
    reported_at: at(133),
    claimed_by: null,
    claimed_by_name: null,
    outcome: null,
    timeline: [
      { at: at(133), event: "opened" },
      { at: at(133), event: "offered to caretaker" },
      { at: at(125), event: "offered to rescue_team" },
      { at: at(110), event: "no responder claimed it" },
    ],
  },
  {
    case_id: "hs-aiims-1765997820",
    hotspot_id: "hs-aiims",
    status: "closed",
    current_tier: "caretaker",
    lat: 28.5684,
    lon: 77.2079,
    landmark: "AIIMS metro gate 2, by the subway",
    people: 5,
    flags: ["no_blanket", "children"],
    reported_at: at(98),
    claimed_by: "caretaker#203#caretaker",
    claimed_by_name: "Sunita Devi",
    outcome: "taken_to_shelter",
    timeline: [
      { at: at(98), event: "opened" },
      { at: at(98), event: "offered to caretaker" },
      { at: at(93), event: "claimed by caretaker#203#caretaker" },
      { at: at(52), event: "closed: taken_to_shelter" },
    ],
  },
];

const letter: GapLetter = {
  addressee: "City municipal office (demo)",
  subject: "Request for shelter for homeless people sleeping outside in Delhi this winter",
  body_en: `To
The Commissioner
City municipal office (demo)

Subject: Request for shelter for homeless people sleeping outside in Delhi this winter

Sir/Madam,

I live in [ward / locality], Delhi. Sangram is a community app on which residents report people sleeping outside on cold nights. Over 6 nights, residents of Delhi made 41 reports on it. They point to 6 places where people were sleeping outside, 2 of them on two or more nights, and an estimated 16 people in all (the reporters' own counts, which may include the same person more than once).

Background
- The Scheme of Shelter for Urban Homeless (SUH) was a component of DAY-NULM, administered through the States/UTs to provide permanent, all-weather shelters with basic facilities [1]. Its norm is permanent shelter for at least 100 persons for every one lakh urban population [2].
- DAY-NULM ended on 30 September 2024 [1].
- In PUCL v. Union of India, the Supreme Court in 2010 directed at least one shelter per one lakh population in every major urban area, open 24 hours a day [3].

I request you to keep shelters open 24 hours a day this winter, and to publish a phone number residents can call at night.

Yours faithfully,
[Your name]

Sources
[1] Press Information Bureau
[2] Delhi State Urban Livelihoods Mission
[3] iPleaders`,
  body_hi: `सेवा में,
आयुक्त,
नगर निगम कार्यालय (डेमो)

विषय: इस सर्दी शहर में खुले में सो रहे बेघर लोगों के लिए आश्रय का अनुरोध

महोदय/महोदया,

मेरा निवास [वार्ड / मोहल्ला] में है। Sangram एक सामुदायिक ऐप है, जिस पर लोग ठंडी रातों में खुले में सोते लोगों की सूचना देते हैं। 6 रातों में शहर के लोगों ने इस पर 41 सूचनाएँ दर्ज कीं।

- DAY-NULM 30 सितंबर 2024 को समाप्त हो गया [1]।
- PUCL बनाम भारत संघ में सर्वोच्च न्यायालय ने 2010 में निर्देश दिया था कि हर बड़े शहरी क्षेत्र में प्रति एक लाख आबादी पर कम से कम एक आश्रय हो [3]।

भवदीय,
[आपका नाम]

स्रोत
[1] Press Information Bureau`,
  citations: [
    {
      claim:
        "The Shelter for Urban Homeless (SUH) scheme was administered by MoHUA as a component of DAY-NULM, through the States/UTs. DAY-NULM ended on 30.09.2024.",
      source: "Press Information Bureau, Ministry of Housing and Urban Affairs: Establishment of Night Shelters",
      url: "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2246969",
    },
    {
      claim: "SUH norm: for every one lakh urban population, permanent shelters for at least 100 persons.",
      source: "Delhi State Urban Livelihoods Mission: Shelter for Urban Homeless (SUH)",
      url: "https://sulm.delhi.gov.in/sulm/shelter-urban-homeless-suh",
    },
    {
      claim:
        "In PUCL v. Union of India, the Supreme Court in 2010 directed at least one shelter per one lakh population in every major urban area, functional 24x7.",
      source: "iPleaders: Government scheme of shelters for homeless",
      url: "https://blog.ipleaders.in/homeless-india-schemes/",
    },
  ],
};

const kg = "1 person sleeping out in the cold near Kashmere Gate ISBT, under the Ring Road flyover (unresponsive)";
const kgHi = "Kashmere Gate ISBT, under the Ring Road flyover के पास 1 व्यक्ति ठंड में बाहर सो रहे हैं (unresponsive)";
const od = "3 people sleeping out in the cold near Old Delhi railway station, platform 1 exit (elderly, no_blanket)";
const odHi = "Old Delhi railway station, platform 1 exit के पास 3 व्यक्ति ठंड में बाहर सो रहे हैं (elderly, no_blanket)";
const av = "2 people sleeping out in the cold near Anand Vihar ISBT, outside the bus terminal (woman)";
const avHi = "Anand Vihar ISBT, outside the bus terminal के पास 2 व्यक्ति ठंड में बाहर सो रहे हैं (woman)";
const ai = "5 people sleeping out in the cold near AIIMS metro gate 2, by the subway (children, no_blanket)";
const aiHi = "AIIMS metro gate 2, by the subway के पास 5 व्यक्ति ठंड में बाहर सो रहे हैं (children, no_blanket)";

function offer(caseId: string, minutesAgo: number, to: OutboxMessage["to"], code: string, what: [string, string]) {
  return {
    case_id: caseId,
    kind: "offer",
    to,
    en: `Sangram: ${what[0]}. Can you check on them? Claim case ${caseId} with code ${code}.`,
    hi: `संग्राम: ${what[1]}। क्या आप देख सकते हैं? केस ${caseId} कोड ${code} से लें।`,
    status: to.channel === "email" ? "sent" : to.channel === "sms" ? "queued" : "not_sent",
    created_at: at(minutesAgo),
    claim: { path: `/cases/${caseId}/claim`, responder_id: to.id, code },
  } satisfies OutboxMessage;
}

const control = { id: "control_room#delhi", tier: "control_room", name: "Night shelter control room (demo)", channel: "outbox" } as const;

const outbox: OutboxMessage[] = [
  offer(
    "hs-kgate-1766001720",
    14,
    { id: "caretaker#114#caretaker", tier: "caretaker", name: "Mohd. Irfan", channel: "outbox" },
    "q7Lx2mVb0NcT",
    [kg, kgHi],
  ),
  offer("hs-kgate-1766001720", 14, control, "Zp4sKe9wHa1R", [kg, kgHi]),
  offer(
    "hs-oldd-1765999920",
    44,
    { id: "caretaker#027#caretaker", tier: "caretaker", name: "Ramesh Kumar", channel: "outbox" },
    "Bv3nQ8yTe5Lk",
    [od, odHi],
  ),
  offer(
    "hs-oldd-1765999920",
    36,
    { id: "vol-harpreet", tier: "volunteer", name: "Harpreet Kaur", channel: "email" },
    "Wm6cR1uJd9Ps",
    [od, odHi],
  ),
  {
    ...offer(
      "hs-oldd-1765999920",
      36,
      { id: "vol-aman", tier: "volunteer", name: "Aman Verma", channel: "email" },
      "Pf2gX7kWq3Dn",
      [od, odHi],
    ),
    status: "failed",
  },
  {
    case_id: "hs-oldd-1765999920",
    kind: "recheck",
    to: { id: "reporter#hs-oldd-1765999920", tier: "reporter", name: "Reporter", channel: "outbox" },
    en: "Sangram: no one has reached them yet. Are they still there? Report again from the same spot to keep the alert hot.",
    hi: "संग्राम: अभी तक कोई नहीं पहुँचा। क्या वे अब भी वहीं हैं? उसी जगह से दोबारा रिपोर्ट करें।",
    status: "not_sent",
    created_at: at(24),
  },
  offer(
    "hs-anand-1765994760",
    133,
    { id: "caretaker#318#caretaker", tier: "caretaker", name: "Anil Yadav", channel: "outbox" },
    "Kc2hV7pXa4Gm",
    [av, avHi],
  ),
  offer(
    "hs-anand-1765994760",
    125,
    { id: "rescue_team#cluster-9", tier: "rescue_team", name: "Rescue van, cluster 9", channel: "outbox" },
    "Ty8bN3fQw6Ez",
    [av, avHi],
  ),
  {
    case_id: "hs-anand-1765994760",
    kind: "unanswered",
    to: { id: "municipal#delhi", tier: "municipal", name: letter.addressee, channel: "outbox" },
    en: `Sangram: ${av}. No shelter caretaker, volunteer or rescue team took this case.`,
    hi: `संग्राम: ${avHi}। किसी केयरटेकर, स्वयंसेवक या रेस्क्यू टीम ने यह केस नहीं लिया।`,
    status: "not_sent",
    created_at: at(110),
  },
  {
    case_id: "hs-anand-1765994760",
    kind: "gap_letter",
    to: { id: "reporter#hs-anand-1765994760", tier: "reporter", name: "Reporter", channel: "outbox" },
    en: letter.subject,
    hi: "सेवा में,",
    status: "not_sent",
    created_at: at(110),
    letter,
  },
  offer(
    "hs-aiims-1765997820",
    98,
    { id: "caretaker#203#caretaker", tier: "caretaker", name: "Sunita Devi", channel: "outbox" },
    "Hd5kM2rLs8Yc",
    [ai, aiHi],
  ),
];

const volunteers: VolunteerRecord[] = [
  {
    id: "vol-aman",
    name: "Aman Verma",
    org_type: "student_group",
    org: "Hostel winter drive (demo)",
    area: { lat: 28.6612, lon: 77.2216, radius_m: 3000 },
    hours: { start: "21:00", end: "00:30" },
    can_offer: ["blankets", "food"],
    languages: ["hi", "en"],
    sms_alerts: false,
    phone: null,
    updated_at: at(190),
    email_alerts: "on",
    blocked: false,
    cases_taken: 0,
  },
  {
    id: "vol-farzana",
    name: "Farzana Sheikh",
    org_type: "ngo",
    org: "Night Seva Collective (demo)",
    area: { lat: 28.5905, lon: 77.2456, radius_m: 2500 },
    hours: { start: "22:00", end: "03:00" },
    can_offer: ["blankets", "first_aid", "transport"],
    languages: ["hi", "ur", "en"],
    sms_alerts: true,
    phone: "+91 98110 00000",
    updated_at: at(60 * 26),
    email_alerts: "pending_confirmation",
    blocked: false,
    cases_taken: 2,
  },
  {
    id: "vol-harpreet",
    name: "Harpreet Kaur",
    org_type: "gurudwara",
    org: "Neighbourhood langar seva (demo)",
    area: { lat: 28.6562, lon: 77.2321, radius_m: 2000 },
    hours: { start: "20:00", end: "02:00" },
    can_offer: ["blankets", "food", "transport"],
    languages: ["pa", "hi", "en"],
    sms_alerts: false,
    phone: "+91 98990 00000",
    updated_at: at(60 * 72),
    email_alerts: "on",
    blocked: false,
    cases_taken: 5,
  },
  {
    id: "vol-neha",
    name: "Neha Joshi",
    org_type: "individual",
    area: { lat: 28.5684, lon: 77.2079, radius_m: 1500 },
    hours: { start: "19:30", end: "23:00" },
    can_offer: ["food"],
    languages: ["hi"],
    sms_alerts: false,
    phone: null,
    updated_at: at(60 * 5),
    email_alerts: "off",
    blocked: false,
    cases_taken: 0,
  },
  {
    id: "vol-rohit",
    name: "Rohit Malhotra",
    org_type: "other",
    org: "Weekend riders club (demo)",
    area: { lat: 28.6469, lon: 77.3158, radius_m: 4000 },
    hours: { start: "23:00", end: "04:00" },
    can_offer: ["transport"],
    languages: ["hi", "en"],
    sms_alerts: true,
    phone: "+91 99990 00000",
    updated_at: at(60 * 50),
    email_alerts: "off",
    blocked: true,
    cases_taken: 1,
  },
];

const shelters: ShelterSummary[] = [
  ["027", "Fatehpuri Masjid, Chandni Chowk", "men", 28.6564, 77.2219, 120, 18],
  ["114", "Kashmere Gate, Hanuman Mandir", "men", 28.6618, 77.2376, 100, 22],
  ["115", "Yamuna Pushta, Gate 2", "general", 28.6534, 77.2459, 250, 41],
  ["118", "Jama Masjid, Meena Bazaar", "family", 28.6496, 77.2357, 60, 6],
  ["203", "AIIMS, Ansari Nagar", "family", 28.5659, 77.2093, 150, 0],
  ["204", "Safdarjung Hospital, gate 7", "general", 28.5681, 77.2047, 90, 9],
  ["240", "Nizamuddin, Bhogal Road", "women", 28.5869, 77.2484, 40, 7],
  ["241", "Sarai Kale Khan, near ISBT", "men", 28.5878, 77.2589, 120, 26],
  ["318", "Anand Vihar, Bus Terminal", "general", 28.6492, 77.3134, 80, 3],
  ["405", "Geeta Colony, Shamshan Ghat road", "women", 28.6553, 77.2705, 30, 4],
].map(([ns_code, name, kind, lat, lon, capacity, free]) => ({
  ns_code: ns_code as string,
  name: name as string,
  kind: kind as ShelterSummary["kind"],
  category: "Pucca building",
  lat: lat as number,
  lon: lon as number,
  location_approximate: false,
  capacity: capacity as number,
  free_beds_last_night: free as number,
  occupancy_night: at(60 * 20).slice(0, 10),
  reported_at: at(60 * 5),
}));

export const demoSource: Source = {
  hotspots: () => later({ city: "delhi", as_of: new Date().toISOString(), hotspots }),
  cases: () => later({ cases }),
  outbox: () => later({ outbox }),
  volunteers: () => later({ volunteers }),
  shelters: () => later({ shelters }),
  blockVolunteer: (id) => {
    const v = volunteers.find((x) => x.id === id)!;
    v.blocked = true;
    return later(v);
  },
  unblockVolunteer: (id) => {
    volunteers.find((x) => x.id === id)!.blocked = false;
    return later(undefined);
  },
};
