import type { Flag, NearbyShelter, Outcome, ShelterKind } from "../../api/types";
import { config } from "../../config";

type Text = { hi: string; en: string };

const helpline = config.city.helpline.phone;

export const copy = {
  loading: { hi: "केस खुल रहा है", en: "Opening the case" },
  badLink: {
    title: { hi: "यह लिंक अधूरा है", en: "This link is incomplete" },
    body: {
      hi: "मैसेज में आया पूरा लिंक दोबारा खोलें। उसके आखिर में कोड होता है।",
      en: "Open the full link from your message again. The code is at the end of it.",
    },
  },
  forbidden: {
    title: { hi: "यह लिंक गलत है या पुराना हो गया है", en: "This link is wrong or has expired" },
    body: {
      hi: `संग्राम का सबसे नया मैसेज खोलें, या कंट्रोल रूम को ${helpline} पर कॉल करें।`,
      en: `Open the latest message from Sangram, or call the control room on ${helpline}.`,
    },
  },
  notFound: {
    title: { hi: "यह केस नहीं मिला", en: "This case was not found" },
    body: {
      hi: "देख लें कि लिंक वही है जो मैसेज में आया था।",
      en: "Check that the link is the one from your message.",
    },
  },
  offline: {
    title: { hi: "संग्राम से कनेक्शन नहीं हो पाया", en: "Could not reach Sangram" },
    body: { hi: "सिग्नल देखें और फिर से कोशिश करें।", en: "Check your signal and try again." },
  },
  serverError: {
    title: { hi: "केस अभी नहीं खुल पाया", en: "The case did not open" },
    body: { hi: "एक मिनट बाद फिर से कोशिश करें।", en: "Try again in a minute." },
  },
  retry: { hi: "फिर से कोशिश करें", en: "Try again" },
  callHelpline: { hi: `कंट्रोल रूम ${helpline}`, en: `Control room ${helpline}` },

  reported: (n: number, unit: "now" | "min" | "hour" | "day"): Text => {
    if (unit === "now") return { hi: "अभी बताया गया", en: "reported just now" };
    if (unit === "min") return { hi: "मिनट पहले", en: n === 1 ? "minute ago" : "minutes ago" };
    if (unit === "hour") return { hi: n === 1 ? "घंटा पहले" : "घंटे पहले", en: n === 1 ? "hour ago" : "hours ago" };
    return { hi: "दिन पहले", en: n === 1 ? "day ago" : "days ago" };
  },
  people: (n: number | null): Text => {
    if (!n) return { hi: "खुले में कोई सो रहा है", en: "Someone sleeping out" };
    if (n === 1) return { hi: "खुले में सो रहा एक व्यक्ति", en: "One person sleeping out" };
    return { hi: `खुले में सो रहे ${n} लोग`, en: `${n} people sleeping out` };
  },
  landmark: { hi: "जगह", en: "Place" },
  call112: { hi: `${config.city.emergency} पर कॉल करें`, en: `Call ${config.city.emergency}` },
  mapLabel: {
    hi: "नक्शा: वे कहाँ हैं और पास के रैन बसेरे",
    en: "Map of where they are and the nearest shelters",
  },

  photoThumb: { hi: "जगह की फ़ोटो, चेहरे धुंधले", en: "Photo of the spot, faces blurred" },
  photoOpen: { hi: "फ़ोटो बड़ी करें", en: "Open the photo" },
  photoClose: { hi: "फ़ोटो बंद करें", en: "Close the photo" },
  photoAbout: {
    hi: "हर चेहरा धुंधला किया गया है। फ़ोटो 24 घंटे बाद मिटा दी जाती है।",
    en: "Every face is blurred. The photo is deleted after 24 hours.",
  },

  more: { hi: "और देखें", en: "More" },
  back: { hi: "केस पर वापस", en: "Back to the case" },
  sheltersHeading: { hi: "पास के रैन बसेरे", en: "Shelters nearby" },
  shelterHeading: { hi: "सबसे पास का रैन बसेरा", en: "Nearest shelter with beds" },
  bedsFree: { hi: "बिस्तर खाली", en: "free beds" },
  bedsFreeLastNight: { hi: "बिस्तर कल रात खाली थे", en: "beds free last night" },
  approximate: { hi: "जगह अंदाज़न", en: "location approximate" },
  callCaretaker: { hi: "केयरटेकर को कॉल करें", en: "Call the caretaker" },
  noShelter: {
    hi: `पास के किसी रैन बसेरे में कल रात बिस्तर खाली नहीं थे। कंट्रोल रूम को ${helpline} पर कॉल करें।`,
    en: `No shelter nearby had free beds last night. Call the control room on ${helpline}.`,
  },

  go: { hi: "हम जा रहे हैं", en: "I'll go" },
  goHint: { hi: "इसके बाद किसी और से जाने को नहीं कहा जाएगा।", en: "After this, nobody else is asked to go." },
  claimFailed: { hi: "केस नहीं ले पाए। फिर से दबाएँ।", en: "The case was not taken. Press again." },

  takenByOther: {
    hi: "किसी और ने अभी यह केस ले लिया है। आपके तैयार रहने का शुक्रिया, अब आपको कुछ नहीं करना है।",
    en: "Someone else has just taken this case. Thank you for being ready; nothing more is needed from you.",
  },
  claimedElsewhere: {
    hi: "यह केस किसी और के पास है, इसलिए आपको कुछ नहीं करना है।",
    en: "Someone else has this case, so nothing is needed from you.",
  },
  closedElsewhere: {
    hi: "यह केस बंद हो चुका है, अब कुछ नहीं करना है।",
    en: "This case is already closed; nothing more is needed.",
  },
  closedByYou: { hi: "आपने यह केस बंद कर दिया है। धन्यवाद।", en: "You closed this case. Thank you." },
  unanswered: {
    hi: "समय पर किसी ने यह केस नहीं लिया, इसलिए इसे शहर के अधिकारियों को सौंप दिया गया है।",
    en: "Nobody took this case in time, so it has been passed to the city authorities.",
  },

  yours: { hi: "केस आपके पास है", en: "This case is yours" },
  directions: { hi: "रास्ता देखें", en: "Get directions" },
  checklistHeading: { hi: "वहाँ पहुँचकर", en: "When you get there" },
  checklist: [
    { hi: "मदद करने से पहले पूछें कि उन्हें क्या चाहिए।", en: "Ask before helping." },
    { hi: "पूछें कि क्या उन्हें कंबल चाहिए।", en: "Offer a blanket." },
  ] satisfies Text[],
  checklistDanger: {
    hi: `अगर वे जवाब न दें या उलझन में लगें, तो ${config.city.emergency} पर कॉल करें।`,
    en: `If they don't respond or seem confused, call ${config.city.emergency}.`,
  },
  outcomeHeading: { hi: "क्या हुआ?", en: "What happened?" },
  addNote: { hi: "नोट जोड़ें", en: "Add a note" },
  noteLabel: { hi: "छोटा नोट, अगर लिखना चाहें", en: "Short note, if you want" },
  close: { hi: "केस बंद करें", en: "Close case" },
  closeHint: { hi: "पहले चुनें कि क्या हुआ।", en: "Choose what happened first." },
  closeFailed: { hi: "केस बंद नहीं हो पाया। फिर से दबाएँ।", en: "The case did not close. Press again." },
  closeForbidden: {
    hi: "यह केस सिर्फ़ वही बंद कर सकता है जिसने इसे लिया था।",
    en: "Only the person who took this case can close it.",
  },
  closed: { hi: "केस बंद हो गया। धन्यवाद।", en: "Case closed. Thank you." },
  closedAfter: { hi: "अब आप यह पेज बंद कर सकते हैं।", en: "You can close this page now." },
} as const;

export const flagText: Record<Flag, Text> = {
  no_blanket: { hi: "कंबल नहीं है", en: "No blanket" },
  elderly: { hi: "बुज़ुर्ग", en: "Elderly" },
  woman: { hi: "महिला", en: "A woman" },
  children: { hi: "साथ में बच्चे", en: "Children with them" },
  injured: { hi: "चोट लगी है", en: "Injured" },
  unresponsive: { hi: "जवाब नहीं दे रहे", en: "Not responding" },
};

export const outcomeText: Record<Outcome, Text> = {
  taken_to_shelter: { hi: "रैन बसेरे पहुँचाया", en: "Taken to a shelter" },
  helped_on_spot: { hi: "वहीं मदद की", en: "Helped on the spot" },
  refused_help: { hi: "मदद से मना किया", en: "They refused help" },
  not_found: { hi: "वहाँ कोई नहीं मिला", en: "Nobody was there" },
  ambulance: { hi: "एम्बुलेंस बुलाई", en: "Ambulance called" },
  other: { hi: "कुछ और", en: "Something else" },
};

const shelterKindText: Record<ShelterKind, Text> = {
  women: { hi: "महिलाओं के लिए", en: "for women" },
  family: { hi: "परिवारों के लिए", en: "for families" },
  men: { hi: "पुरुषों के लिए", en: "for men" },
  special: { hi: "विशेष ज़रूरतों के लिए", en: "for special needs" },
  general: { hi: "सबके लिए", en: "open to all" },
};

export function distance(m: number): Text {
  if (m < 1000) return { hi: `${Math.round(m / 10) * 10} मीटर दूर`, en: `${Math.round(m / 10) * 10} m away` };
  const km = (m / 1000).toFixed(1);
  return { hi: `${km} किलोमीटर दूर`, en: `${km} km away` };
}

export function shortDistance(m: number): Text {
  if (m < 1000) return { hi: `${Math.round(m / 10) * 10} मी`, en: `${Math.round(m / 10) * 10} m` };
  const km = (m / 1000).toFixed(1);
  return { hi: `${km} किमी`, en: `${km} km` };
}

export function shelterMeta(s: NearbyShelter): Text {
  const parts = [distance(s.distance_m), shelterKindText[s.kind]];
  if (s.location_approximate) parts.push(copy.approximate);
  return { hi: parts.map((p) => p.hi).join(", "), en: parts.map((p) => p.en).join(", ") };
}
