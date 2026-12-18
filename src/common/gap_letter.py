"""A letter residents send to their municipal body where Sangram has no shelter or van to hand a sighting to.

Fixed templates, not model output: residents sign and send this under their own name, so every
statement in it is reviewed once and backed by a citation. Sangram never sends it.
"""

from __future__ import annotations

from datetime import datetime

_MONTHS_HI = (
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
)

# Checked 17 Dec 2026. [1], [3] and [6] were confirmed only through search excerpts (PIB blocks automated fetches,
# the other two are PDFs), so re-read them before relying on their exact wording.
CITATIONS = [
    {
        "claim": "The Shelter for Urban Homeless (SUH) scheme was administered by MoHUA as a component of DAY-NULM, "
        "through the States/UTs, to provide permanent all-weather shelters with basic facilities. DAY-NULM ended on "
        "30.09.2024. The primary responsibility for rehabilitating homeless persons lies with the States/UTs.",
        "source": "Press Information Bureau, Ministry of Housing and Urban Affairs: Establishment of Night Shelters",
        "url": "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2246969",
    },
    {
        "claim": "SUH norm: for every one lakh urban population, permanent shelters for at least 100 persons; "
        "all-weather, open 24x7, with water, sanitation, electricity and kitchen/cooking space.",
        "source": "Delhi State Urban Livelihoods Mission: Shelter for Urban Homeless (SUH)",
        "url": "https://sulm.delhi.gov.in/sulm/shelter-urban-homeless-suh",
    },
    {
        "claim": "SUH operational guidelines: permanent community shelters for a minimum of one hundred persons for "
        "every one lakh urban population.",
        "source": "Ministry of Housing and Urban Poverty Alleviation: Scheme of Shelters for Urban Homeless, "
        "Operational Guidelines",
        "url": "https://nulm.gov.in/PDF/NULM_Mission/NULM-SUH-Guidelines.pdf",
    },
    {
        "claim": "The Government of India discontinued DAY-NULM on 30 September 2024 and launched "
        "Deendayal Jan Aajeevika Yojana - Shehari (DJAY-S) as a pilot.",
        "source": "Meghalaya Urban Development Agency, Shillong: DAY-NULM",
        "url": "https://mudashillong.gov.in/DAY-NULM.html",
    },
    {
        "claim": "In PUCL v. Union of India, W.P.(C) 196/2001, the Supreme Court in 2010 directed at least one shelter "
        "per one lakh population in every major urban area, functional 24x7 throughout the year.",
        "source": "iPleaders: Government scheme of shelters for homeless",
        "url": "https://blog.ipleaders.in/homeless-india-schemes/",
    },
    {
        "claim": "The Supreme Court's orders in PUCL v. Union of India bound all state governments to provide fully "
        "equipped shelters for the homeless at a ratio of at least one per one lakh urban population.",
        "source": "Housing and Land Rights Network: Shelters for the Urban Homeless, A Handbook for Administrators "
        "and Policymakers",
        "url": "https://hlrn.org.in/documents/Shelters_Urban_Homeless_Handbook.pdf",
    },
    {
        "claim": "In E.R. Kumar v. Union of India, W.P.(C) 55/2003, the Supreme Court in February 2025 asked the "
        "Attorney General to take instructions on whether the Union would continue NULM until its new Urban Poverty "
        "Alleviation Mission is implemented.",
        "source": "LiveLaw, 12 February 2025: Shelters For Urban Homeless: Supreme Court Seeks Details Of Centre's "
        "New Urban Poverty Alleviation Mission",
        "url": "https://www.livelaw.in/top-stories/supreme-court-shelter-for-homeless-pan-india-issue-union-asked-to-"
        "verify-statistics-submit-data-on-urban-poverty-alleviation-mission-283718",
    },
]


def _date_en(d: datetime) -> str:
    return f"{d.day} {d:%B %Y}"


def _date_hi(d: datetime) -> str:
    return f"{d.day} {_MONTHS_HI[d.month - 1]} {d.year}"


def _sources() -> str:
    return "\n".join(f"[{i}] {c['source']}: {c['url']}" for i, c in enumerate(CITATIONS, 1))


def _body_en(city: str, authority: str, s: dict, today: str) -> str:
    nights = "1 night" if s["nights"] == 1 else f"{s['nights']} nights"
    cold = (
        f" The coldest night in this period reached a minimum of {s['coldest_min_c']:.1f} °C."
        if s["coldest_min_c"] is not None
        else ""
    )
    return f"""To
The Municipal Commissioner
{authority}

Date: {today}

Subject: Request for shelter for homeless people sleeping outside in {city} this winter

Sir/Madam,

I live in [ward / locality], {city}. Sangram is a community app on which residents report people sleeping \
outside on cold nights. Over {nights} up to {today}, residents of {city} made {s["reports"]} reports on it. They \
point to {s["hotspots"]} places where people were sleeping outside, {s["recurring_hotspots"]} of them on two or more \
nights, and an estimated {s["people_estimate"]} people in all (the reporters' own counts, which may include the same \
person more than once).{cold}

Sangram has no information on shelters or rescue vans in {city}, so it could not direct these people to a bed. \
I am therefore writing to ask for your help.

Background
- The Scheme of Shelter for Urban Homeless (SUH) was a component of the Deendayal Antyodaya Yojana - National \
Urban Livelihoods Mission (DAY-NULM). The Ministry of Housing and Urban Affairs administered it through the \
States/UTs to provide permanent, all-weather shelters with basic facilities [1]. Its norm is permanent shelter for \
at least 100 persons for every one lakh urban population, open 24x7, with water, sanitation, electricity and a \
kitchen [2][3].
- DAY-NULM ended on 30 September 2024 [1][4], and Deendayal Jan Aajeevika Yojana - Shehari (DJAY-S) was launched as \
a pilot in its place [4]. The Ministry has stated that the primary responsibility for rehabilitating homeless \
persons lies with the States/UTs [1].
- In PUCL v. Union of India, W.P.(C) 196/2001, the Supreme Court in 2010 directed that every major urban area have \
at least one shelter per one lakh population, open 24 hours a day throughout the year [5][6]. In E.R. Kumar v. \
Union of India, W.P.(C) 55/2003, the Court in February 2025 asked the Union whether NULM would continue until its \
new urban poverty mission is implemented [7].

I request you to:
1. Publish the list of shelters for homeless people in {city}, with each shelter's location, capacity, beds \
occupied each night and a caretaker's phone number.
2. Check whether shelter capacity in {city} meets the norm above and, where it falls short, open temporary \
shelters for this winter.
3. Keep shelters open 24 hours a day, throughout the year, with the basic facilities.
4. Publish a phone number residents can call at night to get a person sleeping out in the cold to a shelter.

Sangram's figures are anonymised counts. They contain no names, photos or exact locations.

Yours faithfully,
[Your name]
[Ward / locality]
[Address]
[Phone or email]

Sources
{_sources()}
"""


SUBJECT_HI = "इस सर्दी शहर में खुले में सो रहे बेघर लोगों के लिए आश्रय का अनुरोध"


def _body_hi(authority: str, s: dict, today: str) -> str:
    nights = "1 रात" if s["nights"] == 1 else f"{s['nights']} रातों"
    cold = (
        f" इस दौरान सबसे ठंडी रात का न्यूनतम तापमान {s['coldest_min_c']:.1f} °C रहा।"
        if s["coldest_min_c"] is not None
        else ""
    )
    return f"""सेवा में,
नगर आयुक्त,
{authority}

दिनांक: {today}

विषय: {SUBJECT_HI}

महोदय/महोदया,

मेरा निवास [वार्ड / मोहल्ला] में है। Sangram एक सामुदायिक ऐप है, जिस पर लोग ठंडी रातों में खुले में सोते लोगों की \
सूचना देते हैं। {today} तक की {nights} में शहर के लोगों ने इस पर {s["reports"]} सूचनाएँ दर्ज कीं। ये सूचनाएँ \
{s["hotspots"]} जगहों की हैं जहाँ लोग खुले में सोते मिले; इनमें से {s["recurring_hotspots"]} जगहों पर लोग दो या उससे \
ज़्यादा रातों में दिखे। सूचना देने वालों की अपनी गिनती के अनुसार कुल लगभग {s["people_estimate"]} लोग थे (हो सकता है \
कि एक ही व्यक्ति एक से ज़्यादा बार गिना गया हो)।{cold}

Sangram के पास इस शहर के रैन बसेरों या रेस्क्यू वैन की कोई जानकारी नहीं है, इसलिए वह इन लोगों को किसी बिस्तर तक \
नहीं पहुँचा सका। इसलिए आपसे मदद का निवेदन है।

पृष्ठभूमि
- शहरी बेघरों के लिए आश्रय योजना (Shelter for Urban Homeless, SUH) दीनदयाल अंत्योदय योजना - राष्ट्रीय शहरी \
आजीविका मिशन (DAY-NULM) का हिस्सा थी। आवास और शहरी कार्य मंत्रालय इसे राज्यों/केंद्र शासित प्रदेशों के ज़रिए चलाता \
था, ताकि बेघर लोगों को बुनियादी सुविधाओं वाले स्थायी और हर मौसम में काम आने वाले आश्रय मिलें [1]। इसके मानक के \
अनुसार हर एक लाख शहरी आबादी पर कम से कम 100 लोगों के लिए स्थायी आश्रय होना चाहिए, जो चौबीसों घंटे खुला रहे और \
जहाँ पानी, शौचालय, बिजली और रसोई की सुविधा हो [2][3]।
- DAY-NULM 30 सितंबर 2024 को समाप्त हो गया [1][4] और उसकी जगह दीनदयाल जन आजीविका योजना - शहरी (DJAY-S) पायलट \
के रूप में शुरू की गई [4]। मंत्रालय के अनुसार बेघर लोगों के पुनर्वास की मुख्य ज़िम्मेदारी राज्यों/केंद्र शासित \
प्रदेशों की है [1]।
- PUCL बनाम भारत संघ (रिट याचिका (सिविल) 196/2001) में सर्वोच्च न्यायालय ने 2010 में निर्देश दिया था कि हर बड़े \
शहरी क्षेत्र में प्रति एक लाख आबादी पर कम से कम एक आश्रय हो, जो साल भर चौबीसों घंटे खुला रहे [5][6]। \
ई.आर. कुमार बनाम भारत संघ (रिट याचिका (सिविल) 55/2003) में फ़रवरी 2025 में न्यायालय ने केंद्र सरकार से पूछा कि \
क्या उसकी नई शहरी ग़रीबी उन्मूलन योजना लागू होने तक NULM जारी रहेगा [7]।

आपसे अनुरोध है कि:
1. शहर के सभी रैन बसेरों की सूची सार्वजनिक करें, जिसमें हर रैन बसेरे की जगह, क्षमता, हर रात भरे बिस्तरों की \
संख्या और केयरटेकर का फ़ोन नंबर हो।
2. जाँच करें कि शहर में आश्रय की क्षमता ऊपर बताए मानक के अनुसार है या नहीं, और जहाँ कमी हो वहाँ इस सर्दी के लिए \
अस्थायी आश्रय खोलें।
3. रैन बसेरों को बुनियादी सुविधाओं के साथ साल भर चौबीसों घंटे खुला रखें।
4. एक फ़ोन नंबर जारी करें, जिस पर लोग रात में फ़ोन करके ठंड में बाहर सो रहे किसी व्यक्ति को रैन बसेरे तक पहुँचाने \
में मदद ले सकें।

Sangram के आँकड़े केवल गिनती हैं। इनमें किसी का नाम, फ़ोटो या सटीक जगह नहीं है।

भवदीय,
[आपका नाम]
[वार्ड / मोहल्ला]
[पता]
[फ़ोन या ईमेल]

स्रोत
{_sources()}
"""


def build(city: dict, stats: dict, now: datetime) -> dict:
    authority = city["fallback_authority"]
    s = {k: int(stats[k]) for k in ("hotspots", "recurring_hotspots", "reports", "people_estimate", "nights")}
    s["coldest_min_c"] = stats.get("coldest_min_c")
    return {
        "addressee": authority["name"],
        "subject": f"Request for shelter for homeless people sleeping outside in {city['name']} this winter",
        "body_en": _body_en(city["name"], authority["name"], s, _date_en(now)),
        "body_hi": _body_hi(authority.get("name_hi", authority["name"]), s, _date_hi(now)),
        "citations": [dict(c) for c in CITATIONS],
    }
