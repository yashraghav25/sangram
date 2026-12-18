"""Steps of the responder-chain state machine (statemachine/responder_chain.asl.json)."""

from __future__ import annotations

import os
from datetime import UTC, datetime
from urllib.parse import quote
from zoneinfo import ZoneInfo

from common import cases, email_alerts, gap_letter, ladder, rescue_teams, shelters
from common import city as cities
from common import volunteers as volunteer_logic
from common.responders import Responder

CARETAKER_SHELTERS = 2
DEFAULT_WEB_URL = "https://preview-wj5n--sangram.amplify.app"


def _now(city: dict) -> datetime:
    return datetime.now(UTC).astimezone(ZoneInfo(city["timezone"]))


def _volunteers(city_id: str) -> list[Responder]:
    from volunteers.app import Store as VolunteerStore

    return VolunteerStore(city_id).active_volunteers(email_alerts.from_env())


def claim_link(case_id: str, responder_id: str, code: str) -> str:
    base = os.environ.get("WEB_URL", DEFAULT_WEB_URL).rstrip("/")
    return f"{base}/case/{quote(case_id, safe='')}#r={quote(responder_id, safe='')}&c={quote(code, safe='')}"


def offer_email(case_id: str, what_en: str, what_hi: str, link: str) -> str:
    return (
        f"Sangram: {what_en}.\n"
        "Can you check on them? Open this link to see the spot and take the case. "
        "Only one person can take it, and the link is yours alone, so please do not forward it.\n"
        f"{link}\n\n"
        f"संग्राम: {what_hi}।\n"
        "क्या आप देख सकते हैं? जगह देखने और केस लेने के लिए यह लिंक खोलें। "
        "केस सिर्फ़ एक व्यक्ति ले सकता है, और यह लिंक सिर्फ़ आपके लिए है, इसे आगे न भेजें।\n"
        f"{link}\n\n"
        f"Case {case_id}\n"
    )


def responders_for(case: dict, city: dict, now: datetime, shelter_items: list[dict], volunteers: list[Responder]):
    lat, lon, flags = float(case["lat"]), float(case["lon"]), frozenset(case.get("flags", []))
    by_code = {i["ns_code"]: i for i in shelter_items}
    nearby = shelters.nearest(shelter_items, shelters.locations(city["id"]), lat, lon, flags, limit=CARETAKER_SHELTERS)
    caretakers = [r for s in nearby for r in rescue_teams.caretakers(by_code[s["ns_code"]])]

    teams = rescue_teams.load(city["id"])
    vans = rescue_teams.nearest_teams([t for t in teams if t.tier == "rescue_team"], lat, lon)
    control = [t for t in teams if t.tier == "control_room"]
    covering = volunteer_logic.covering(volunteers, lat, lon, now)
    return ladder.build(flags, city, now, caretakers, covering, vans, control)


def plan(event: dict, store: cases.CaseStore, city: dict, now: datetime, shelter_items, volunteers) -> dict:
    case = event["case"]
    tiers = responders_for(case, city, now, shelter_items, volunteers)
    store.create(case, tiers, now)
    return {
        "case_id": case["case_id"],
        "tiers": [{"name": t["name"], "wait_seconds": t["wait_seconds"], "count": len(t["responders"])} for t in tiers],
        "recheck_seconds": city["reporter_recheck_minutes"] * 60,
    }


def offer(event: dict, store: cases.CaseStore, now: datetime, alerts: email_alerts.Alerts | None = None) -> dict:
    case_id, index, token = event["case_id"], int(event["tier_index"]), event["token"]
    case = store.get(case_id)
    if case["status"] != "open":
        store.resume(token, {"claimed_by": case.get("claimed_by"), "late": True})
        return {"skipped": case["status"]}

    codes = store.record_offer(case_id, index, token, now)
    what_en, what_hi = cases.describe(case)
    for r in case["tiers"][index]["responders"]:
        code = codes[r["id"]]
        sent = {}
        # Public contact lists (caretakers, rescue teams, control room) are never
        # messaged by a machine; only volunteers who confirmed their own address are.
        if r["tier"] == "volunteer" and r.get("channel") == "email" and alerts is not None:
            link = claim_link(case_id, r["id"], code)
            ok = alerts.publish(r["id"], offer_email(case_id, what_en, what_hi, link))
            sent = {"status": "sent" if ok else "failed"}
        store.outbox(
            case_id,
            r,
            "offer",
            f"Sangram: {what_en}. Can you check on them? Claim case {case_id} with code {code}.",
            f"संग्राम: {what_hi}। क्या आप देख सकते हैं? केस {case_id} कोड {code} से लें।",
            now,
            claim={"path": f"/cases/{case_id}/claim", "responder_id": r["id"], "code": code},
            **sent,
        )
    return {"offered": len(codes)}


def await_outcome(event: dict, store: cases.CaseStore) -> dict:
    case_id, token = event["case_id"], event["token"]
    store.set_outcome_token(case_id, token)
    case = store.get(case_id)
    if case["status"] == "closed":
        store.resume(token, {"outcome": case.get("outcome")})
    return {"waiting": case["status"] != "closed"}


def recheck(event: dict, store: cases.CaseStore, now: datetime) -> dict:
    case_id = event["case_id"]
    if not store.mark_rechecked(case_id, now):
        return {"skipped": store.get(case_id)["status"]}
    store.outbox(
        case_id,
        {"id": f"reporter#{case_id}", "tier": "reporter", "name": "Reporter", "channel": "outbox"},
        "recheck",
        "Sangram: no one has reached them yet. Are they still there? Report again from the same spot to keep the alert hot.",
        "संग्राम: अभी तक कोई नहीं पहुँचा। क्या वे अब भी वहीं हैं? उसी जगह से दोबारा रिपोर्ट करें।",
        now,
    )
    return {"rechecked": True}


def city_stats(hotspots: list) -> dict:
    return {
        "hotspots": len(hotspots),
        "recurring_hotspots": sum(1 for h in hotspots if h.recurring),
        "reports": sum(h.reports for h in hotspots),
        "people_estimate": sum(h.people for h in hotspots),
        "nights": len({n for h in hotspots for n in h.nights}),
        "coldest_min_c": None,
    }


def unanswered(event: dict, store: cases.CaseStore, city: dict, now: datetime, stats: dict | None = None) -> dict:
    case_id = event["case_id"]
    if not store.transition(case_id, "open", "unanswered", now, "no responder claimed it"):
        return {"skipped": True}
    authority = city["fallback_authority"]
    what_en, what_hi = cases.describe(store.get(case_id))
    store.outbox(
        case_id,
        {"id": f"municipal#{city['id']}", "tier": "municipal", "name": authority["name"], "channel": "outbox"},
        "unanswered",
        f"Sangram: {what_en}. No shelter caretaker, volunteer or rescue team took this case.",
        f"संग्राम: {what_hi}। किसी केयरटेकर, स्वयंसेवक या रेस्क्यू टीम ने यह केस नहीं लिया।",
        now,
    )
    if stats is not None and not (city.get("occupancy_source") and city.get("rescue_vans")):
        letter = gap_letter.build(city, stats, now)
        store.outbox(
            case_id,
            {"id": f"reporter#{case_id}", "tier": "reporter", "name": "Reporter", "channel": "outbox"},
            "gap_letter",
            letter["subject"],
            gap_letter.SUBJECT_HI,
            now,
            letter=letter,
        )
    return {"unanswered": True}


def close(event: dict, store: cases.CaseStore, now: datetime) -> dict:
    outcome = (event.get("outcome") or {}).get("outcome") or "no_update"
    store.transition(event["case_id"], "claimed", "closed", now, f"closed: {outcome}", outcome=outcome)
    return {"closed": outcome}


def handler(event, context):
    city = cities.load(os.environ["CITY_ID"])
    now = _now(city)
    store = cases.CaseStore(city["id"])
    action = event["action"]
    if action == "plan":
        from intake.app import Store as IntakeStore

        return plan(event, store, city, now, IntakeStore(city["id"]).shelter_items(), _volunteers(city["id"]))
    if action == "offer":
        return offer(event, store, now, email_alerts.from_env())
    if action == "await_outcome":
        return await_outcome(event, store)
    if action == "recheck":
        return recheck(event, store, now)
    if action == "unanswered":
        from intake.app import Store as IntakeStore

        return unanswered(event, store, city, now, city_stats(IntakeStore(city["id"]).hotspots()))
    if action == "close":
        return close(event, store, now)
    raise ValueError(f"unknown action {action!r}")
