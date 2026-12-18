import type { Language, Offer, OrgType } from "../../api/types";
import { ApiError } from "../../api/types";
import type { Text } from "./profile";

export const t = {
  screen: { hi: "Sangram स्वयंसेवक", en: "Sangram volunteers" },
  role: { hi: "स्वयंसेवक", en: "Volunteers" },
  checking: { hi: "आपका खाता देख रहे हैं", en: "Checking your account" },
  loadingProfile: { hi: "आपकी प्रोफ़ाइल ला रहे हैं", en: "Loading your profile" },
  loadFailed: { hi: "प्रोफ़ाइल नहीं खुल पाई", en: "Your profile did not load" },
  tryAgain: { hi: "फिर कोशिश करें", en: "Try again" },
  signInAgain: { hi: "फिर से साइन इन करें", en: "Sign in again" },
  back: { hi: "वापस", en: "Back" },
  signOut: { hi: "साइन आउट करें", en: "Sign out" },
  signingOut: { hi: "साइन आउट हो रहा है", en: "Signing out" },
  signOutFailed: { hi: "साइन आउट नहीं हो पाया। फिर कोशिश करें।", en: "Signing out did not work. Try again." },

  demo: {
    hi: "डेमो: कोई खाता नहीं बनता, कोई SMS या ईमेल नहीं जाता।",
    en: "Demo: no account is created and no SMS or email is sent.",
  },

  intro: {
    title: { hi: "ठंडी रात में किसी को रैन बसेरे तक पहुँचाएँ", en: "Help someone reach a shelter on a cold night" },
    body: {
      hi: "जब कोई राहगीर बताता है कि आपके पास कोई बाहर सो रहा है, तो Sangram आपसे पूछ सकता है कि क्या आप जा सकते हैं। कंबल या चाय ले जाएँ, बात करें, और वे चाहें तो रैन बसेरे तक पहुँचने में मदद करें। इलाका और समय आप ख़ुद चुनते हैं।",
      en: "When a passer-by reports someone sleeping out near you, Sangram can ask you to go. Bring a blanket or tea, talk with them, and help them reach a shelter if they want. You choose your area and hours.",
    },
    safety: {
      hi: "किसी महिला या बच्चों से जुड़े केस सिर्फ़ रैन बसेरे के स्टाफ़ और बचाव दल को जाते हैं।",
      en: "Reports about a woman or children go only to shelter staff and rescue teams.",
    },
    create: { hi: "खाता बनाएँ", en: "Create an account" },
    signIn: { hi: "मेरा खाता है, साइन इन करें", en: "I have an account: sign in" },
  },

  field: {
    email: { hi: "ईमेल", en: "Email" },
    phone: { hi: "मोबाइल नंबर", en: "Mobile number" },
    phoneHint: { hi: "कोड और केस के SMS इसी नंबर पर आएँगे।", en: "Codes and case alerts come to this number." },
    password: { hi: "पासवर्ड", en: "Password" },
    newPassword: { hi: "नया पासवर्ड", en: "New password" },
    passwordHint: {
      hi: "कम से कम 10 अक्षर, जिनमें एक छोटा अंग्रेज़ी अक्षर (a–z) और एक अंक हो।",
      en: "At least 10 characters, with a lowercase letter and a number.",
    },
    showPassword: { hi: "पासवर्ड दिखाएँ", en: "Show password" },
    show: { hi: "दिखाएँ", en: "Show" },
    hide: { hi: "छिपाएँ", en: "Hide" },
    code: { hi: "6 अंकों का कोड", en: "6-digit code" },
  },

  invalid: {
    email: { hi: "पूरा ईमेल लिखें, जैसे name@example.com", en: "Type the full email, like name@example.com" },
    phone: { hi: "10 अंकों का मोबाइल नंबर लिखें, जैसे 98765 43210", en: "Type a 10-digit mobile number, like 98765 43210" },
    password: {
      hi: "पासवर्ड में कम से कम 10 अक्षर, एक छोटा अंग्रेज़ी अक्षर और एक अंक चाहिए।",
      en: "The password needs at least 10 characters, a lowercase letter and a number.",
    },
    typePassword: { hi: "पासवर्ड लिखें।", en: "Type your password." },
    code: { hi: "कोड के सभी 6 अंक लिखें।", en: "Type all 6 digits of the code." },
  },

  signUp: {
    title: { hi: "खाता बनाएँ", en: "Create an account" },
    submit: { hi: "खाता बनाएँ", en: "Create an account" },
    busy: { hi: "खाता बन रहा है", en: "Creating your account" },
    toSignIn: { hi: "पहले से खाता है? साइन इन करें", en: "Already have an account? Sign in" },
  },

  confirm: {
    title: { hi: "फ़ोन पर आया कोड लिखें", en: "Type the code from your phone" },
    sent: (phone: string | null): Text =>
      phone
        ? { hi: `हमने ${phone} पर 6 अंकों का कोड भेजा है।`, en: `We sent a 6-digit code to ${phone}.` }
        : {
            hi: "हमने आपके खाते वाले फ़ोन पर 6 अंकों का कोड भेजा है।",
            en: "We sent a 6-digit code to the phone on your account.",
          },
    notDelivered: (phone: string | null): Text => ({
      hi: `हमने ${phone ?? "आपके फ़ोन"} पर कोड भेजने की कोशिश की, पर SMS नहीं पहुँचा।`,
      en: `We tried to send a code to ${phone ?? "your phone"}, but the SMS was not delivered.`,
    }),
    submit: { hi: "फ़ोन नंबर पक्का करें", en: "Confirm my phone" },
    busy: { hi: "कोड जाँच रहे हैं", en: "Checking the code" },
    resend: { hi: "कोड दोबारा भेजें", en: "Send the code again" },
    resending: { hi: "कोड भेज रहे हैं", en: "Sending the code" },
    resent: { hi: "नया कोड भेज दिया है।", en: "A new code is on its way." },
    pilot: {
      hi: "पायलट के दौरान कोड सिर्फ़ उन नंबरों पर पहुँचता है जिन्हें Sangram टीम ने जोड़ा है। दो मिनट में कोड न आए, तो Sangram टीम से अपना नंबर जुड़वाएँ, फिर कोड दोबारा भेजें।",
      en: "During the pilot, codes reach only numbers the Sangram team has added. If no code arrives in two minutes, ask the Sangram team to add yours, then send the code again.",
    },
    alreadyConfirmed: {
      hi: "यह फ़ोन नंबर पहले ही पक्का हो चुका है। अपने पासवर्ड से साइन इन करें।",
      en: "This phone number is already confirmed. Sign in with your password.",
    },
  },

  signIn: {
    title: { hi: "साइन इन करें", en: "Sign in" },
    submit: { hi: "साइन इन करें", en: "Sign in" },
    busy: { hi: "साइन इन हो रहा है", en: "Signing in" },
    forgot: { hi: "पासवर्ड भूल गए?", en: "Forgot your password?" },
    toSignUp: { hi: "नया खाता बनाएँ", en: "Create an account" },
    afterConfirm: {
      hi: "फ़ोन नंबर पक्का हो गया। अब अपने पासवर्ड से साइन इन करें।",
      en: "Your phone is confirmed. Now sign in with your password.",
    },
    signedOut: { hi: "आप साइन आउट हो गए हैं।", en: "You are signed out." },
  },

  forgot: {
    title: { hi: "नया पासवर्ड बनाएँ", en: "Set a new password" },
    body: {
      hi: "अपना ईमेल लिखें। हम आपके पक्के फ़ोन नंबर पर कोड भेजेंगे।",
      en: "Type your email. We will send a code to your confirmed phone number.",
    },
    submit: { hi: "कोड भेजें", en: "Send the code" },
    busy: { hi: "कोड भेज रहे हैं", en: "Sending the code" },
    sent: (d: { medium: "SMS" | "EMAIL" | null; destination: string | null }): Text => {
      if (d.medium === "EMAIL")
        return {
          hi: `हमने ${d.destination ?? "आपके ईमेल"} पर कोड भेजा है।`,
          en: `We sent a code to ${d.destination ?? "your email"}.`,
        };
      return {
        hi: `हमने ${d.destination ?? "आपके फ़ोन"} पर SMS से कोड भेजा है।`,
        en: `We sent a code by SMS to ${d.destination ?? "your phone"}.`,
      };
    },
    noAccount: {
      hi: "अगर इस ईमेल से खाता है, तो कोड आ जाएगा। न आए, तो ईमेल की वर्तनी जाँचें।",
      en: "If there is an account with this email, the code will arrive. If it does not, check the spelling of the email.",
    },
    change: { hi: "पासवर्ड बदलें और साइन इन करें", en: "Change password and sign in" },
    changing: { hi: "पासवर्ड बदल रहे हैं", en: "Changing your password" },
  },

  form: {
    titleNew: { hi: "आप कहाँ और कब मदद कर सकते हैं", en: "Where and when you can help" },
    titleEdit: { hi: "प्रोफ़ाइल बदलें", en: "Edit your profile" },
    leadNew: {
      hi: "इसी से तय होता है कि कौन-से केस आपको भेजे जाएँ। सहेजते ही आप सक्रिय हो जाते हैं।",
      en: "This decides which cases are offered to you. You're active as soon as you save it.",
    },
    name: { hi: "आपका नाम", en: "Your name" },
    nameHint: { hi: "Sangram के ऑपरेटर आपको इसी नाम से पहचानेंगे।", en: "Sangram's operators will know you by this name." },
    orgType: { hi: "आप किसकी ओर से आ रहे हैं", en: "Who you are volunteering with" },
    org: { hi: "संस्था, गुरुद्वारे या समूह का नाम", en: "Name of the organisation, gurudwara or group" },
    optional: { hi: "ज़रूरी नहीं", en: "Optional" },
    area: { hi: "आपका इलाका", en: "Your area" },
    areaHint: { hi: "नक्शे पर अपने इलाके के बीच में टैप करें।", en: "Tap the middle of your area on the map." },
    areaSet: {
      hi: "पीला घेरा आपका इलाका है। बदलने के लिए नक्शे पर कहीं और टैप करें।",
      en: "The amber circle is your area. Tap elsewhere on the map to move it.",
    },
    areaUnset: { hi: "अभी कोई जगह नहीं चुनी।", en: "No place chosen yet." },
    mapLabel: { hi: "अपना इलाका चुनने के लिए नक्शा", en: "Map for choosing your area" },
    locate: { hi: "मेरी अभी की जगह लें", en: "Use where I am now" },
    locating: { hi: "आपकी जगह ढूँढ रहे हैं", en: "Finding your location" },
    locDenied: {
      hi: "फ़ोन में लोकेशन बंद है। उसे चालू करें, या नक्शे पर टैप करें, या नीचे से कोई जगह चुनें।",
      en: "Location is off. Turn it on, tap the map, or pick a place below.",
    },
    locFailed: {
      hi: "आपकी जगह नहीं मिल पाई। नक्शे पर टैप करें, या नीचे से कोई जगह चुनें।",
      en: "Your location could not be found. Tap the map, or pick a place below.",
    },
    place: { hi: "या कोई जानी-पहचानी जगह चुनें", en: "Or pick a known place" },
    placeNone: { hi: "जगह चुनें", en: "Choose a place" },
    radius: { hi: "आप कितनी दूर तक जा सकते हैं", en: "How far you can go" },
    hours: { hi: "आप कब मदद कर सकते हैं", en: "When you can help" },
    from: { hi: "कब से", en: "From" },
    until: { hi: "कब तक", en: "Until" },
    offers: { hi: "आप क्या ला सकते हैं", en: "What you can bring" },
    languages: { hi: "आप कौन-सी भाषाएँ बोलते हैं", en: "Languages you speak" },
    email: { hi: "जब मेरे पास किसी को मदद चाहिए, मुझे ईमेल करें", en: "Email me when someone near me needs help" },
    emailFirst: (to: string | null): Text => ({
      hi: `AWS पहले ${to ?? "आपके ईमेल"} पर पुष्टि का ईमेल भेजेगा। उसका लिंक खोलने के बाद ही केस ईमेल पर आएँगे।`,
      en: `AWS first sends a confirmation email to ${to ?? "your email"}. Cases come by email only after you click its link.`,
    }),
    emailAlreadyOn: (to: string | null): Text => ({
      hi: `ईमेल अलर्ट चालू हैं${to ? `: ${to}` : "।"}`,
      en: `Email alerts are on${to ? `: ${to}` : "."}`,
    }),
    submitNew: { hi: "प्रोफ़ाइल सहेजें", en: "Save my profile" },
    sendingNew: { hi: "सहेज रहे हैं", en: "Saving" },
    submitEdit: { hi: "बदलाव सहेजें", en: "Save changes" },
    savingEdit: { hi: "सहेज रहे हैं", en: "Saving" },
    cancel: { hi: "रहने दें", en: "Cancel" },
    fixBelow: { hi: "कुछ जवाब अधूरे हैं। ऊपर देखें।", en: "Some answers need fixing. See above." },
    rejected: { hi: "सर्वर ने यह प्रोफ़ाइल नहीं ली:", en: "The server did not accept this profile:" },
    emailRejected: { hi: "ईमेल अलर्ट चालू नहीं हो पाए:", en: "Email alerts could not be turned on:" },
    deleted: {
      hi: "आपकी प्रोफ़ाइल मिट गई। आपका खाता अब भी है।",
      en: "Your profile is deleted. Your account is still here.",
    },
  },

  view: {
    active: { hi: "आप सक्रिय हैं", en: "You're active" },
    activeBody: {
      hi: "आपके समय में आपके आसपास के केस आपको भेजे जा सकते हैं। किसी महिला या बच्चों से जुड़े केस सिर्फ़ रैन बसेरे के स्टाफ़ और बचाव दल को जाते हैं। कुछ ग़लत हो, तो ऑपरेटर आपको केस भेजना रोक सकते हैं।",
      en: "Cases near you during your hours can be offered to you. Reports about a woman or children go only to shelter staff and rescue teams. If something goes wrong, operators can stop offers.",
    },
    blocked: {
      hi: "अभी आपको केस नहीं भेजे जा रहे हैं; इसके बारे में बात करने के लिए Sangram टीम से संपर्क करें।",
      en: "Cases are no longer being offered to you; to talk about it, contact the Sangram team.",
    },
    taken: (n: number): Text => ({ hi: "केस आपने लिए", en: n === 1 ? "case taken" : "cases taken" }),
    smsOn: (phone: string): Text => ({ hi: `SMS अलर्ट चालू हैं: ${phone}`, en: `SMS alerts are on: ${phone}` }),
    smsOnNoPhone: { hi: "SMS अलर्ट चालू हैं।", en: "SMS alerts are on." },
    smsOff: {
      hi: "SMS अलर्ट बंद हैं, क्योंकि आपका फ़ोन नंबर पक्का नहीं हुआ है।",
      en: "SMS alerts are off because your phone number is not confirmed.",
    },
    emailOff: { hi: "ईमेल अलर्ट बंद हैं।", en: "Email alerts are off." },
    emailPending: {
      hi: "अपना इनबॉक्स देखें और AWS से आए ईमेल में पुष्टि का लिंक खोलें।",
      en: "Check your inbox and click the confirmation link from AWS.",
    },
    checkAgain: { hi: "लिंक खोल लिया, फिर से देखें", en: "I clicked it: check again" },
    area: { hi: "इलाका", en: "Area" },
    hours: { hi: "समय", en: "Hours" },
    offers: { hi: "ला सकते हैं", en: "Can bring" },
    languages: { hi: "भाषाएँ", en: "Languages" },
    org: { hi: "किसकी ओर से", en: "With" },
    none: { hi: "कुछ नहीं चुना", en: "Nothing chosen" },
    saved: (when: Text): Text => ({ hi: `आख़िरी बार ${when.hi} को सहेजा`, en: `Last saved ${when.en}` }),
    created: { hi: "प्रोफ़ाइल सहेज ली।", en: "Profile saved." },
    changesSaved: { hi: "बदलाव सहेज लिए।", en: "Changes saved." },
    edit: { hi: "प्रोफ़ाइल बदलें", en: "Edit profile" },
    delete: { hi: "प्रोफ़ाइल मिटाएँ", en: "Delete profile" },
    deleteTitle: { hi: "प्रोफ़ाइल मिटाएँ?", en: "Delete your profile?" },
    deleteBody: {
      hi: "इससे आपका इलाका और समय मिट जाएँगे, और आपको केस आने बंद हो जाएँगे। आपका खाता नहीं मिटेगा: आप कभी भी साइन इन करके नई प्रोफ़ाइल बना सकते हैं।",
      en: "This removes your area and hours, and cases stop coming to you. Your account stays: you can sign in and make a new profile any time.",
    },
    deleteYes: { hi: "हाँ, प्रोफ़ाइल मिटाएँ", en: "Yes, delete my profile" },
    deleting: { hi: "मिटा रहे हैं", en: "Deleting" },
    keep: { hi: "रहने दें", en: "Keep my profile" },
  },
};

export const ORG_TYPE_TEXT: Record<OrgType, Text> = {
  ngo: { hi: "कोई NGO", en: "An NGO" },
  gurudwara: { hi: "गुरुद्वारा", en: "A gurudwara" },
  student_group: { hi: "छात्रों का समूह", en: "A student group" },
  individual: { hi: "अकेले, अपनी ओर से", en: "On my own" },
  other: { hi: "कुछ और", en: "Something else" },
};

export const OFFER_TEXT: Record<Offer, Text> = {
  blankets: { hi: "कंबल", en: "Blankets" },
  transport: { hi: "रैन बसेरे तक ले जाने के लिए गाड़ी", en: "A vehicle to reach a shelter" },
  food: { hi: "खाना या चाय", en: "Food or tea" },
  first_aid: { hi: "प्राथमिक उपचार", en: "First aid" },
};

export const LANGUAGE_TEXT: Record<Language, Text> = {
  hi: { hi: "हिंदी", en: "Hindi" },
  en: { hi: "अंग्रेज़ी", en: "English" },
  pa: { hi: "पंजाबी", en: "Punjabi" },
  ur: { hi: "उर्दू", en: "Urdu" },
};

const NETWORK: Text = {
  hi: "इंटरनेट नहीं मिल रहा। कनेक्शन जाँचें और फिर कोशिश करें।",
  en: "No internet connection. Check it and try again.",
};

const TOO_MANY: Text = {
  hi: "बहुत बार कोशिश हो गई। 15 मिनट रुककर फिर कोशिश करें।",
  en: "Too many tries. Wait 15 minutes and try again.",
};

function isNetwork(e: unknown): boolean {
  return (
    (e instanceof TypeError && /fetch|network/i.test(e.message)) || (e instanceof Error && e.name === "NetworkError")
  );
}

/** Cognito errors arrive as AuthError with the service's exception name in `name`. */
export function authProblem(e: unknown): Text {
  if (isNetwork(e)) return NETWORK;
  const name = e instanceof Error ? e.name : "";
  switch (name) {
    case "UsernameExistsException":
    case "AliasExistsException":
      return {
        hi: "इस ईमेल से खाता पहले से है। साइन इन करें, या पासवर्ड भूल गए हों तो नया बनाएँ।",
        en: "An account with this email already exists. Sign in, or set a new password if you forgot it.",
      };
    case "InvalidPasswordException":
      return t.invalid.password;
    case "InvalidParameterException":
      return {
        hi: "ईमेल या मोबाइल नंबर सही नहीं लगा। दोनों जाँचकर फिर कोशिश करें।",
        en: "The email or mobile number does not look right. Check both and try again.",
      };
    case "CodeMismatchException":
      return {
        hi: "यह कोड मेल नहीं खाता। सबसे नए SMS का कोड फिर से लिखें।",
        en: "That code does not match. Type the code from the latest SMS again.",
      };
    case "ExpiredCodeException":
      return { hi: "यह कोड पुराना हो गया है। नया कोड मँगवाएँ।", en: "That code has expired. Ask for a new one." };
    case "CodeDeliveryFailureException":
      return t.confirm.pilot;
    case "LimitExceededException":
    case "TooManyRequestsException":
    case "TooManyFailedAttemptsException":
      return TOO_MANY;
    case "NotAuthorizedException":
    case "UserNotFoundException":
      return { hi: "ईमेल या पासवर्ड ग़लत है।", en: "The email or password is wrong." };
    case "PasswordResetRequiredException":
      return {
        hi: "इस खाते के लिए पहले नया पासवर्ड बनाना होगा।",
        en: "This account needs a new password first.",
      };
    case "EmptySignInUsername":
    case "EmptySignUpUsername":
      return t.invalid.email;
    default:
      return {
        hi: `कुछ गड़बड़ हो गई (${name || "unknown"})। एक मिनट बाद फिर कोशिश करें।`,
        en: `Something went wrong (${name || "unknown"}). Try again in a minute.`,
      };
  }
}

export type ApiProblem = { text: Text; serverMessage?: string; signInAgain?: boolean };

export function apiProblem(e: unknown): ApiProblem {
  if (isNetwork(e)) return { text: NETWORK };
  if (e instanceof ApiError) {
    if (e.status === 400) return { text: t.form.rejected, serverMessage: e.message };
    if (e.status === 401 || e.status === 403)
      return {
        text: { hi: "आपका साइन इन पुराना हो गया है। फिर से साइन इन करें।", en: "Your sign-in has expired. Sign in again." },
        signInAgain: true,
      };
    return {
      text: {
        hi: `Sangram के सर्वर में दिक्कत आई (${e.status})। आपके जवाब यहीं हैं; एक मिनट बाद फिर कोशिश करें।`,
        en: `Sangram's server had a problem (${e.status}). Your answers are still here; try again in a minute.`,
      },
    };
  }
  return {
    text: { hi: "कुछ गड़बड़ हो गई। एक मिनट बाद फिर कोशिश करें।", en: "Something went wrong. Try again in a minute." },
  };
}
