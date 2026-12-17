import type { CaseStatus, Flag, Outcome, ShelterKind, Tier } from "../../api/types";
import { config } from "../../config";

type Text = { hi: string; en: string };

export function sentences(...parts: Text[]): Text {
  return { hi: parts.map((p) => p.hi).join(" "), en: parts.map((p) => p.en).join(" ") };
}

const { emergency, helpline } = config.city;

export const ask = {
  title: { hi: "कोई ठंड में बाहर है?", en: "Someone out in the cold?" },
  why: {
    hi: "आपकी जगह सिर्फ़ एक बार ली जाती है, ताकि सबसे पास का रैन बसेरा और मदद करने वाले लोग मिल सकें।",
    en: "Your location is used once, to find the nearest shelter and the people who can help.",
  },
} satisfies Record<string, Text>;

export const where = {
  locating: { hi: "आपकी जगह ढूँढ रहे हैं", en: "Finding where you are" },
  found: (m: number): Text => ({
    hi: `आपकी जगह मिल गई, लगभग ${m} मीटर तक सही।`,
    en: `Location found, accurate to about ${m} m.`,
  }),
  rough: (m: number): Text => ({
    hi: `जगह मोटे तौर पर मिली, लगभग ${m} मीटर तक। नीचे नक्शे पर ठीक वह जगह छुएँ जहाँ वे हैं।`,
    en: `Location is rough, to about ${m} m. Tap the exact spot where they are on the map below.`,
  }),
  adjust: {
    hi: "अगर वे कहीं और हैं, तो नीचे नक्शे पर उनकी जगह छुएँ।",
    en: "If they are somewhere else, tap their spot on the map below.",
  },
  picked: { hi: "नक्शे पर जगह चुन ली गई।", en: "Spot picked on the map." },
  pickedHint: { hi: "बदलने के लिए नक्शे पर फिर से छुएँ।", en: "Tap the map again to move it." },
  pinCentre: { hi: "बीच के निशान पर जगह लगाएँ", en: "Put the spot at the centre mark" },
  denied: {
    hi: "लोकेशन बंद है। इसे चालू करें, या कोई पहचान की जगह लिखें।",
    en: "Location is off. Turn it on, or type a landmark.",
  },
  unavailable: {
    hi: "आपकी जगह नहीं मिल पाई। फिर से कोशिश करें, या कोई पहचान की जगह लिखें।",
    en: "Could not find your location. Try again, or type a landmark.",
  },
  unsupported: {
    hi: "यह फ़ोन अपनी जगह नहीं बता सकता। कोई पहचान की जगह लिखें।",
    en: "This phone cannot share its location. Type a landmark.",
  },
  needsPoint: {
    hi: "रिपोर्ट के लिए नक्शे पर एक जगह चाहिए, ताकि मदद सही जगह पहुँचे। नीचे नक्शे पर वह जगह छुएँ जहाँ वे हैं।",
    en: "A report needs a point on the map so help reaches the right place. Tap the spot where they are on the map below.",
  },
  pickFirst: {
    hi: "पहले नक्शे पर वह जगह छुएँ जहाँ वे हैं।",
    en: "First tap the spot where they are on the map.",
  },
  retry: { hi: "फिर से जगह ढूँढें", en: "Try location again" },
  mapLabel: "नक्शा: जहाँ वे हैं, वहाँ छुएँ / Map: tap where they are",
} as const;

export const who = {
  people: { hi: "कितने लोग हैं?", en: "How many people?" },
  person: { hi: "व्यक्ति", en: "person" },
  persons: { hi: "लोग", en: "people" },
  fewer: "एक कम / One fewer",
  more: "एक और / One more",
  notice: { hi: "आपने क्या देखा?", en: "What did you notice?" },
  noticeHint: { hi: "जो सही हो, चुनें", en: "Choose any that apply" },
  landmark: { hi: "पास की कोई पहचान (ज़रूरी नहीं)", en: "A landmark nearby (optional)" },
  landmarkPlaceholder: "Near Hanuman Mandir gate",
  dangerNow: {
    hi: `अगर वे जवाब नहीं दे रहे या घायल हैं, तो अभी ${emergency} पर फ़ोन करें। यह रिपोर्ट उसके बाद भेज सकते हैं।`,
    en: `If they are not responding or are hurt, call ${emergency} now. You can send this after.`,
  },
} as const;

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
  queued: { hi: "जगह मिलते ही भेज देंगे", en: "Sends as soon as your location is found" },
  failed: {
    hi: "भेजा नहीं जा सका। इंटरनेट देखें और फिर से भेजें। आपकी भरी हुई जानकारी यहीं है।",
    en: "Could not send. Check your connection and send again. What you entered is still here.",
  },
  rejected: { hi: "यह रिपोर्ट नहीं ली गई।", en: "The report was not accepted." },
  volunteer: {
    hi: "ठंडी रातों में मदद करना चाहते हैं? वॉलंटियर बनें",
    en: "Want to help on cold nights? Sign up as a volunteer",
  },
} as const;

export const call = {
  emergency: { hi: `${emergency} पर फ़ोन करें`, en: `Call ${emergency}` },
  emergencyNow: { hi: `अभी ${emergency} पर फ़ोन करें`, en: `Call ${emergency} now` },
  caretaker: { hi: "केयरटेकर को फ़ोन करें", en: "Call the caretaker" },
  directions: { hi: "रास्ता देखें", en: "Directions" },
  helpline: { hi: `${helpline.phone} पर फ़ोन करें`, en: `Call ${helpline.phone}` },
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
  bedsShort: { hi: "ख़ाली बिस्तर", en: "free beds" },
  noShelter: {
    hi: "पास में कल रात ख़ाली बिस्तर वाला कोई सही रैन बसेरा नहीं मिला।",
    en: "No suitable shelter nearby had free beds last night.",
  },
  helpline: {
    hi: `रैन बसेरा कंट्रोल रूम को ${helpline.phone} पर इस जगह के साथ फ़ोन करें।`,
    en: `Call the ${helpline.name} on ${helpline.phone} with this location.`,
  },
  whatToDo: { hi: "अब क्या करें", en: "What to do now" },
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
