"""What the bystander should do right now, in English and Hindi.

Fixed templates, not model output: this text can decide whether someone
calls 112, so it is reviewed once and never generated.
"""

from __future__ import annotations

from datetime import datetime, time


def _in_window(now: time, start: str, end: str) -> bool:
    s, e = time.fromisoformat(start), time.fromisoformat(end)
    return s <= now or now < e if s > e else s <= now < e


def _km(m: int) -> str:
    return f"{m / 1000:.1f} km"


def build(flags: frozenset[str], shelters: list[dict], city: dict, now: datetime) -> list[dict]:
    steps = []
    emergency = city["emergency_number"]
    if flags & {"unresponsive", "injured"}:
        steps.append(
            {
                "id": "call_emergency",
                "en": f"Call {emergency} now. If they do not respond, are confused, or are shivering badly, "
                "it may be hypothermia. Stay with them until help comes.",
                "hi": f"अभी {emergency} पर फ़ोन करें। अगर वे जवाब नहीं दे रहे, उलझे हुए हैं या बहुत काँप रहे हैं, "
                "तो यह हाइपोथर्मिया हो सकता है। मदद आने तक उनके पास रहें।",
            }
        )
    steps.append(
        {
            "id": "warmth",
            "en": "Ask before you help. Offer a blanket or something warm to drink, and help them off the bare ground.",
            "hi": "मदद से पहले पूछ लें। कंबल या कुछ गरम पीने को दें, और उन्हें नंगी ज़मीन से हटने में मदद करें।",
        }
    )
    if shelters:
        s = shelters[0]
        approx_en = ", approximate location" if s["location_approximate"] else ""
        approx_hi = " (अनुमानित जगह)" if s["location_approximate"] else ""
        phone_en = f" Caretaker: {s['caretaker_phone']}." if s["caretaker_phone"] else ""
        phone_hi = f" केयरटेकर: {s['caretaker_phone']}।" if s["caretaker_phone"] else ""
        steps.append(
            {
                "id": "nearest_shelter",
                "en": f"Nearest suitable shelter: {s['name']}, {_km(s['distance_m'])} away{approx_en}. "
                f"It had {s['free_beds_last_night']} free beds last night.{phone_en}",
                "hi": f"सबसे पास का रैन बसेरा: {s['name']}, {_km(s['distance_m'])} दूर{approx_hi}। "
                f"कल रात वहाँ {s['free_beds_last_night']} बिस्तर ख़ाली थे।{phone_hi}",
            }
        )
    helpline = city.get("shelter_helpline")
    vans = city.get("rescue_vans")
    if helpline and vans and _in_window(now.time(), vans["hours"]["start"], vans["hours"]["end"]):
        steps.append(
            {
                "id": "rescue_van",
                "en": f"Rescue vans are out now. Call {helpline['name']} on {helpline['phone']} with this location.",
                "hi": f"रेस्क्यू वैन अभी चल रही हैं। इस जगह के साथ {helpline['phone']} पर फ़ोन करें।",
            }
        )
    elif helpline:
        steps.append(
            {
                "id": "helpline",
                "en": f"Call {helpline['name']} on {helpline['phone']} with this location.",
                "hi": f"इस जगह के साथ {helpline['phone']} पर फ़ोन करें।",
            }
        )
    return steps
