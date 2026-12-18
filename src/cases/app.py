from __future__ import annotations

import base64
import json
import os
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from zoneinfo import ZoneInfo

from common import auth, cases, photos, shelters
from common import city as cities

RECENT_HOURS = 48

PUBLIC_OFFERED = {
    "caretaker": "Asked the nearest shelters to help",
    "volunteer": "Asked registered volunteers nearby to help",
    "rescue_team": "Asked rescue teams and the shelter control room to help",
}
PUBLIC_CLAIMED = {
    "caretaker": "A shelter caretaker is on the way",
    "volunteer": "A volunteer is on the way",
    "rescue_team": "A rescue team is on the way",
    "control_room": "The shelter control room has taken the case",
}
PUBLIC_CLOSED = {
    "taken_to_shelter": "They were taken to a shelter",
    "helped_on_spot": "They were helped where they were",
    "refused_help": "They did not want help",
    "not_found": "The responder could not find them",
    "ambulance": "An ambulance was called",
}
PUBLIC_FIXED = {
    "opened": "Report received",
    cases.RECHECK_EVENT: "Asked the reporter whether they are still there",
    "no responder claimed it": "No one could take it in time, so it was passed to the municipal body",
}


def _json_default(o):
    if isinstance(o, Decimal):
        return int(o) if o == o.to_integral_value() else float(o)
    raise TypeError(type(o).__name__)


def _response(status: int, body: dict) -> dict:
    return {
        "statusCode": status,
        "headers": {"content-type": "application/json; charset=utf-8"},
        "body": json.dumps(body, ensure_ascii=False, default=_json_default),
    }


def _body(event: dict) -> dict:
    raw = event.get("body") or "{}"
    if event.get("isBase64Encoded"):
        raw = base64.b64decode(raw).decode("utf-8")
    body = json.loads(raw)
    if not isinstance(body, dict):
        raise ValueError("body must be a JSON object")  # noqa: TRY004 - callers map ValueError to a 400
    return body


def _authorised(case: dict | None, body: dict) -> str | None:
    """Returns the responder id when the claim code matches what that responder was offered."""
    if case is None:
        return None
    rid, code = body.get("responder_id"), body.get("code")
    offer = case.get("offers", {}).get(rid) if isinstance(rid, str) else None
    if not offer or not isinstance(code, str) or not cases.code_matches(code, offer["code_hash"]):
        return None
    return rid


def _responder(case: dict, rid: str | None) -> dict | None:
    return next((r for t in case.get("tiers", []) for r in t["responders"] if r["id"] == rid), None)


def _tier_name(case: dict) -> str | None:
    index = case.get("current_tier")
    tiers = case.get("tiers", [])
    return tiers[int(index)]["name"] if index is not None and int(index) < len(tiers) else None


def _outcome(case: dict) -> str | None:
    # The workflow records "no_update" when a claimer never reports back; that is not an outcome.
    return case.get("outcome") if case.get("outcome") in cases.OUTCOMES else None


def public_event(case: dict, event: str) -> str | None:
    """What the public may read about a timeline event: never who, only which kind of responder."""
    if event in PUBLIC_FIXED:
        return PUBLIC_FIXED[event]
    if event.startswith("offered to "):
        return PUBLIC_OFFERED.get(event.removeprefix("offered to "))
    if event.startswith("claimed by "):
        r = _responder(case, event.removeprefix("claimed by "))
        return PUBLIC_CLAIMED.get(r["tier"] if r else "", "A responder is on the way")
    if event.startswith("closed: "):
        return PUBLIC_CLOSED.get(event.removeprefix("closed: "), "The case was closed")
    return None


def status_view(case: dict) -> dict:
    timeline = case.get("timeline", [])
    public = [{"at": e["at"], "event": text} for e in timeline if (text := public_event(case, e["event"]))]
    return {
        "case_id": case["case_id"],
        "status": case["status"],
        "current_tier": _tier_name(case),
        "outcome": _outcome(case),
        "recheck_due": bool(case.get("recheck_due")),
        "updated_at": timeline[-1]["at"] if timeline else case["reported_at"],
        "timeline": public,
    }


def summary(case: dict) -> dict:
    claimer = _responder(case, case.get("claimed_by"))
    return {
        "case_id": case["case_id"],
        "hotspot_id": case["hotspot_id"],
        "status": case["status"],
        "current_tier": _tier_name(case),
        "lat": float(case["lat"]),
        "lon": float(case["lon"]),
        "landmark": case.get("landmark", ""),
        "people": int(case.get("people", 1)),
        "flags": sorted(case.get("flags", [])),
        "reported_at": case["reported_at"],
        "claimed_by": case.get("claimed_by"),
        "claimed_by_name": claimer["name"] if claimer else None,
        "outcome": _outcome(case),
        "timeline": case.get("timeline", []),
    }


def claim(
    event,
    store: cases.CaseStore,
    shelter_items: list[dict],
    city: dict,
    now: datetime,
    photo_store: photos.Photos | None = None,
    volunteers=None,
) -> dict:
    case_id = event["pathParameters"]["case_id"]
    try:
        body = _body(event)
    except ValueError:
        return _response(400, {"error": "body must be JSON with responder_id and code"})
    case = store.get(case_id)
    rid = _authorised(case, body)
    if rid is None:
        return _response(403, {"error": "unknown case or wrong code"})

    if not store.transition(
        case_id, "open", "claimed", now, f"claimed by {rid}", claimed_by=rid, claimed_at=now.isoformat()
    ):
        current = store.get(case_id)
        if current.get("claimed_by") == rid:
            return _response(200, view(current, shelter_items, city, rid, photo_store))
        return _response(409, {"error": "already taken", "status": current["status"]})
    # The workflow may already be offering the next tier; whichever step is
    # waiting now is the one to resume, and a late offer step resumes itself.
    store.resume(store.get(case_id).get("offer_token"), {"claimed_by": rid})
    if volunteers is not None and (_responder(case, rid) or {}).get("tier") == "volunteer":
        volunteers.count_case(rid)
    return _response(200, view(store.get(case_id), shelter_items, city, rid, photo_store))


def view_case(
    event, store: cases.CaseStore, shelter_items: list[dict], city: dict, photo_store: photos.Photos | None = None
) -> dict:
    try:
        body = _body(event)
    except ValueError:
        return _response(400, {"error": "body must be JSON with responder_id and code"})
    case = store.get(event["pathParameters"]["case_id"])
    rid = _authorised(case, body)
    if rid is None:
        return _response(403, {"error": "unknown case or wrong code"})
    return _response(200, view(case, shelter_items, city, rid, photo_store))


def case_status(event, store: cases.CaseStore) -> dict:
    case = store.get(event["pathParameters"]["case_id"])
    if case is None:
        return _response(404, {"error": "no such case"})
    return _response(200, status_view(case))


def list_cases(store: cases.CaseStore, now: datetime) -> dict:
    since = now - timedelta(hours=RECENT_HOURS)
    recent = [c for c in store.all_cases() if datetime.fromisoformat(c["reported_at"]) >= since]
    recent.sort(key=lambda c: datetime.fromisoformat(c["reported_at"]), reverse=True)
    return _response(200, {"cases": [summary(c) for c in recent]})


def outcome(event, store: cases.CaseStore, now: datetime) -> dict:
    case_id = event["pathParameters"]["case_id"]
    try:
        body = _body(event)
    except ValueError:
        return _response(400, {"error": "body must be JSON with responder_id, code and outcome"})
    case = store.get(case_id)
    rid = _authorised(case, body)
    if rid is None or case.get("claimed_by") != rid:
        return _response(403, {"error": "only the responder who took the case can close it"})
    result = body.get("outcome")
    if result not in cases.OUTCOMES:
        return _response(400, {"error": f"outcome must be one of {', '.join(cases.OUTCOMES)}"})
    note = " ".join(str(body.get("note", "")).split())[: cases.MAX_NOTE]
    if not store.transition(case_id, "claimed", "closed", now, f"closed: {result}", outcome=result, note=note):
        return _response(409, {"error": "case is not open for an outcome", "status": store.get(case_id)["status"]})
    store.resume(store.get(case_id).get("outcome_token"), {"outcome": result})
    return _response(200, {"case_id": case_id, "status": "closed", "outcome": result})


def view(case: dict, shelter_items: list[dict], city: dict, rid: str, photo_store: photos.Photos | None = None) -> dict:
    lat, lon = float(case["lat"]), float(case["lon"])
    flags = frozenset(case.get("flags", []))
    you_claimed = case.get("claimed_by") == rid
    return {
        "case_id": case["case_id"],
        "status": case["status"],
        "claimed_by": case.get("claimed_by"),
        "you_claimed": you_claimed,
        # Only the one responder on their way sees the spot's photo, never everyone offered the case.
        "photo_url": photo_store.blurred_url(case.get("photo_id")) if photo_store and you_claimed else None,
        "lat": lat,
        "lon": lon,
        "landmark": case.get("landmark", ""),
        "people": case.get("people"),
        "flags": sorted(flags),
        "reported_at": case["reported_at"],
        "shelters": shelters.nearest(shelter_items, shelters.locations(city["id"]), lat, lon, flags),
        "timeline": case.get("timeline", []),
    }


def outbox(store: cases.CaseStore) -> dict:
    return _response(200, {"outbox": store.recent_outbox()})


OPERATOR_ROUTES = ("GET /outbox", "GET /cases")


def handler(event, context):
    from intake.app import Store as IntakeStore

    route = event.get("routeKey")
    if route in OPERATOR_ROUTES and (refused := auth.operator_refusal(event)):
        return _response(refused[0], {"error": refused[1]})
    city = cities.load(os.environ["CITY_ID"])
    now = datetime.now(UTC).astimezone(ZoneInfo(city["timezone"]))
    store = cases.CaseStore(city["id"])
    if route == "GET /cases/{case_id}/status":
        return case_status(event, store)
    if route == "POST /cases/{case_id}/view":
        return view_case(event, store, IntakeStore(city["id"]).shelter_items(), city, photos.from_env())
    if route == "POST /cases/{case_id}/claim":
        from volunteers.app import Store as VolunteerStore

        shelter_items = IntakeStore(city["id"]).shelter_items()
        return claim(event, store, shelter_items, city, now, photos.from_env(), VolunteerStore(city["id"]))
    if route == "POST /cases/{case_id}/outcome":
        return outcome(event, store, now)
    if route == "GET /outbox":
        return outbox(store)
    if route == "GET /cases":
        return list_cases(store, now)
    return _response(404, {"error": f"no route {route}"})
