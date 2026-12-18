import type { CaseStatus, Flag, Outcome, ShelterKind, Tier } from "../../api/types";
import { config } from "../../config";

type Text = { hi: string; en: string };

export function sentences(...parts: Text[]): Text {
  return { hi: parts.map((p) => p.hi).join(" "), en: parts.map((p) => p.en).join(" ") };
}

const { emergency, helpline } = config.city;

export const page = {
  brand: { hi: "संग्राम", en: "Sangram" },
  report: { hi: "ठंड में बाहर किसी की ख़बर दें", en: "Report someone out in the cold" },
  sent: { hi: "रिपोर्ट भेजी गई", en: "Report sent" },
  volunteer: { hi: "वॉलंटियर बनें", en: "Volunteer" },
} satisfies Record<string, Text>;

export const ask = {
  title: { hi: "कोई ठंड में बाहर है?", en: "Someone out in the cold?" },
  why: {
    hi: "आपकी जगह सिर्फ़ एक बार ली जाती है, ताकि सबसे पास का रैन बसेरा और मदद करने वाले मिल सकें।",
    en: "Your location is used once, to find the nearest shelter and people who can help.",
  },
} satisfies Record<string, Text>;

export const where = {
  label: { hi: "जगह", en: "Location" },
  locating: { hi: "आपकी जगह ढूँढ रहे हैं", en: "Finding where you are" },
  found: (m: number): Text => ({
    hi: `आपकी जगह मिल गई, लगभग ${m} मीटर तक सही।`,
    en: `Location found, accurate to about ${m} m.`,
  }),
  rough: (m: number): Text => ({
    hi: `जगह मोटे तौर पर मिली, लगभग ${m} मीटर तक। नक्शे पर ठीक वह जगह छुएँ जहाँ वे हैं।`,
    en: `Location is rough, to about ${m} m. Tap the exact spot where they are on the map.`,
  }),
  adjustHint: { hi: "नक्शे पर वह जगह छुएँ जहाँ वे हैं।", en: "Tap the spot where they are on the map." },
  adjust: { hi: "जगह बदलें", en: "Move spot" },
  hideMap: { hi: "नक्शा बंद करें", en: "Hide map" },
  picked: { hi: "नक्शे पर जगह चुन ली गई।", en: "Spot picked on the map." },
  pickedHint: { hi: "बदलने के लिए फिर से छुएँ।", en: "Tap again to move it." },
  pinCentre: { hi: "बीच के निशान पर जगह लगाएँ", en: "Put the spot at the centre mark" },
  denied: {
    hi: "लोकेशन बंद है। नक्शे पर उनकी जगह छुएँ, या लोकेशन चालू करके फिर कोशिश करें।",
    en: "Location is off. Tap their spot on the map, or turn it on and try again.",
  },
  unavailable: {
    hi: "आपकी जगह नहीं मिल पाई। नक्शे पर उनकी जगह छुएँ, या फिर कोशिश करें।",
    en: "Could not find your location. Tap their spot on the map, or try again.",
  },
  unsupported: {
    hi: "यह फ़ोन अपनी जगह नहीं बता सकता। नक्शे पर उनकी जगह छुएँ।",
    en: "This phone cannot share its location. Tap their spot on the map.",
  },
  pickFirst: {
    hi: "पहले नक्शे पर वह जगह छुएँ जहाँ वे हैं।",
    en: "First tap the spot where they are on the map.",
  },
  retry: { hi: "फिर कोशिश करें", en: "Try again" },
  mapLabel: { hi: "नक्शा: जहाँ वे हैं, वहाँ छुएँ", en: "Map: tap where they are" },
} as const;

export const who = {
  people: { hi: "कितने लोग हैं?", en: "How many people?" },
  person: { hi: "व्यक्ति", en: "person" },
  persons: { hi: "लोग", en: "people" },
  fewer: { hi: "एक कम", en: "One fewer" },
  more: { hi: "एक और", en: "One more" },
  notice: { hi: "आपने क्या देखा?", en: "What did you notice?" },
  landmark: { hi: "पास की कोई पहचान (ज़रूरी नहीं)", en: "A landmark nearby (optional)" },
  landmarkPlaceholder: { hi: "जैसे हनुमान मंदिर गेट के पास", en: "Near Hanuman Mandir gate" },
  dangerNow: {
    hi: `पहले ${emergency} पर फ़ोन करें, फिर यह भेजें।`,
    en: `Call ${emergency} first, then send this.`,
  },
} as const;

export const photo = {
  add: { hi: "जगह की फ़ोटो लें", en: "Add a photo of the spot" },
  privacy: {
    hi: "चेहरे अपने-आप धुंधले होते हैं। सिर्फ़ केस लेने वाला देखेगा, 24 घंटे में मिट जाएगी।",
    en: "Faces are blurred automatically. Only the responder who takes the case sees it. Deleted after 24 hours.",
  },
  preparing: { hi: "फ़ोटो तैयार कर रहे हैं", en: "Getting the photo ready" },
  added: { hi: "फ़ोटो जुड़ गई", en: "Photo added" },
  remove: { hi: "फ़ोटो हटाएँ", en: "Remove photo" },
  thumb: { hi: "जगह की फ़ोटो", en: "Photo of the spot" },
  unreadable: {
    hi: "यह फ़ोटो नहीं खुली। दूसरी लें, या बिना फ़ोटो भेजें।",
    en: "This photo could not be opened. Take another, or send without one.",
  },
} as const;

export const DANGER: Flag[] = ["injured", "unresponsive"];

export const flagText: Record<Flag, Text> = {
  no_blanket: { hi: "कंबल नहीं है", en: "No blanket" },
  elderly: { hi: "बुज़ुर्ग हैं", en: "Elderly" },
  woman: { hi: "महिला हैं", en: "A woman" },
  children: { hi: "साथ में बच्चे हैं", en: "Children" },
  injured: { hi: "चोट लगी है", en: "Injured" },
  unresponsive: { hi: "जवाब नहीं दे रहे", en: "Not responding" },
};

export const send = {
  action: { hi: "उनकी जगह भेजें", en: "Send their location" },
  sending: { hi: "उनकी जगह भेज रहे हैं", en: "Sending their location" },
  sendingPhoto: { hi: "फ़ोटो भेज रहे हैं", en: "Sending the photo" },
  queued: { hi: "जगह मिलते ही भेज देंगे", en: "Sends as soon as your location is found" },
  failed: {
    hi: "भेजा नहीं जा सका। इंटरनेट देखें और फिर से भेजें। आपकी भरी हुई जानकारी यहीं है।",
    en: "Could not send. Check your connection and send again. What you entered is still here.",
  },
  rejected: { hi: "यह रिपोर्ट नहीं ली गई।", en: "The report was not accepted." },
} as const;

export const call = {
  emergency: { hi: `${emergency} पर फ़ोन करें`, en: `Call ${emergency}` },
  emergencyNow: { hi: `अभी ${emergency} पर फ़ोन करें`, en: `Call ${emergency} now` },
  caretaker: { hi: "केयरटेकर को फ़ोन करें", en: "Call the caretaker" },
  directions: { hi: "रास्ता देखें", en: "Directions" },
  helpline: { hi: `${helpline.phone} पर फ़ोन करें`, en: `Call ${helpline.phone}` },
  short: { hi: "फ़ोन", en: "Call" },
  shelter: (name: string): Text => ({ hi: `${name} को फ़ोन करें`, en: `Call ${name}` }),
} as const;

export const result = {
  sent: { hi: "उनकी जगह भेज दी गई", en: "Their location is sent" },
  away: (d: Text): Text => ({ hi: `${d.hi} दूर`, en: `${d.en} away` }),
  approximate: { hi: "अनुमानित जगह", en: "Approximate location" },
  noCaretaker: {
    hi: "इस रैन बसेरे का फ़ोन नंबर नहीं दिया गया है।",
    en: "No phone number is listed for this shelter.",
  },
  others: { hi: "पास के और रैन बसेरे", en: "Other shelters nearby" },
  freeBeds: (night: Text): Text => ({ hi: `बिस्तर ${night.hi} ख़ाली थे`, en: `free beds ${night.en}` }),
  otherMeta: (d: Text, beds: number): Text => ({
    hi: `${d.hi} दूर, ${beds} ख़ाली बिस्तर`,
    en: `${d.en} away, ${beds} free beds`,
  }),
  noShelter: {
    hi: "पास में कल रात ख़ाली बिस्तर वाला कोई सही रैन बसेरा नहीं मिला।",
    en: "No suitable shelter nearby had free beds last night.",
  },
  helpline: {
    hi: `रैन बसेरा कंट्रोल रूम को ${helpline.phone} पर इस जगह के साथ फ़ोन करें।`,
    en: `Call the ${helpline.name} on ${helpline.phone} with this location.`,
  },
  whatToDo: { hi: "अब क्या करें", en: "What to do now" },
  more: { hi: "अब क्या करें, और पास के रैन बसेरे", en: "What to do now, and other shelters" },
  photoSent: {
    hi: "फ़ोटो भी गई। किसी के देखने से पहले चेहरे धुंधले होंगे।",
    en: "The photo went too. Faces are blurred before anyone sees it.",
  },
  photoFailed: {
    hi: "फ़ोटो नहीं जा सकी, इसलिए उनकी जगह बिना फ़ोटो भेजी गई।",
    en: "The photo did not go through, so their location was sent without it.",
  },
} as const;

export const nearestLabel: Record<ShelterKind, Text> = {
  general: { hi: "सबसे पास का रैन बसेरा", en: "Nearest shelter" },
  men: { hi: "सबसे पास का रैन बसेरा", en: "Nearest shelter" },
  special: { hi: "सबसे पास का रैन बसेरा", en: "Nearest shelter" },
  women: { hi: "महिलाओं के लिए सबसे पास का रैन बसेरा", en: "Nearest shelter for women" },
  family: { hi: "परिवारों के लिए सबसे पास का रैन बसेरा", en: "Nearest shelter for families" },
};

const asking: Record<Tier, Text> = {
  caretaker: { hi: "पास के रैन बसेरे के केयरटेकर से पूछ रहे हैं…", en: "Asking the nearest shelter caretaker…" },
  volunteer: { hi: "पास के वॉलंटियरों से पूछ रहे हैं…", en: "Asking volunteers nearby…" },
  rescue_team: { hi: "DUSIB की रेस्क्यू टीम से पूछ रहे हैं…", en: "Asking DUSIB’s rescue team…" },
};

const coming: Record<Tier, Text> = {
  caretaker: { hi: "रैन बसेरे के केयरटेकर आ रहे हैं", en: "A shelter caretaker is on the way" },
  volunteer: { hi: "एक वॉलंटियर आ रहे हैं", en: "A volunteer is on the way" },
  rescue_team: { hi: "रेस्क्यू टीम आ रही है", en: "A rescue team is on the way" },
};

const outcome: Record<Outcome, Text> = {
  taken_to_shelter: { hi: "उन्हें रैन बसेरे ले जाया गया।", en: "They were taken to a shelter." },
  helped_on_spot: { hi: "मदद करने वाले ने वहीं उनकी मदद की।", en: "A responder helped them where they were." },
  refused_help: {
    hi: "मदद करने वाले पहुँचे, पर उन्होंने जाने से मना किया।",
    en: "A responder reached them. They chose not to go.",
  },
  not_found: { hi: "मदद करने वाले पहुँचे, पर वे वहाँ नहीं मिले।", en: "A responder went, but could not find them." },
  ambulance: { hi: "उन्हें एम्बुलेंस से ले जाया गया।", en: "They were taken by ambulance." },
  other: { hi: "मदद करने वाले ने यह मामला बंद किया।", en: "A responder closed this case." },
};

export function statusText(status: CaseStatus, tier: Tier | null, closedAs: Outcome | null): Text {
  if (status === "closed") {
    const o = outcome[closedAs ?? "other"];
    return { hi: `${o.hi} रुकने के लिए धन्यवाद।`, en: `${o.en} Thank you for stopping.` };
  }
  if (status === "unanswered") {
    return {
      hi: `अभी तक किसी ने यह नहीं लिया। इस जगह के साथ ${helpline.phone} पर फ़ोन करें।`,
      en: `No one has taken this yet. Call ${helpline.phone} with this location.`,
    };
  }
  return status === "claimed" ? coming[tier ?? "caretaker"] : asking[tier ?? "caretaker"];
}

export const status = {
  joined: {
    hi: "इस जगह के बारे में कुछ मिनट पहले दूसरों ने भी बताया है। मदद के लिए पहले से पूछा जा रहा है।",
    en: "Others reported this spot in the last few minutes. Help is already being asked for.",
  },
  pollFailed: {
    hi: "अभी नई जानकारी नहीं मिल रही। फिर कोशिश कर रहे हैं।",
    en: "Cannot check for updates right now. Trying again.",
  },
  recheck: { hi: "क्या वे अब भी वहीं हैं?", en: "Are they still there?" },
  stillThere: { hi: "हाँ, अब भी वहीं हैं", en: "Yes, still there" },
  resending: { hi: "फिर से भेज रहे हैं", en: "Sending again" },
  resent: {
    hi: "भेज दिया। मदद करने वालों को पता है कि वे अब भी वहीं हैं।",
    en: "Sent. Responders know they are still there.",
  },
  resendFailed: {
    hi: "भेजा नहीं जा सका। इंटरनेट देखें और फिर से भेजें।",
    en: "Could not send. Check your connection and send again.",
  },
} as const;
