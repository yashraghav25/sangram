from __future__ import annotations

from datetime import datetime

from common.responders import Responder, in_window

URGENT = frozenset({"unresponsive", "injured"})
# Volunteers are self-registered and unvetted, so they are never sent alone to
# a woman or children sleeping out; shelter staff and rescue teams are.
NO_VOLUNTEERS = frozenset({"woman", "children"})
DEFAULT_WAIT_MINUTES = {"caretaker": 8, "volunteer": 10, "rescue_team": 15}
MIN_WAIT_MINUTES = 3


def _wait_seconds(tier: str, city: dict, urgent: bool) -> int:
    minutes = city.get("tier_wait_minutes", {}).get(tier, DEFAULT_WAIT_MINUTES[tier])
    if urgent:
        minutes = max(minutes // 2, MIN_WAIT_MINUTES)
    return minutes * 60


def _dedupe(responders: list[Responder]) -> list[Responder]:
    seen, out = set(), []
    for r in responders:
        if r.id not in seen:
            seen.add(r.id)
            out.append(r)
    return out


def vans_out(city: dict, now: datetime) -> bool:
    vans = city.get("rescue_vans")
    return bool(vans) and in_window(now.time(), vans["hours"]["start"], vans["hours"]["end"])


def build(
    flags: frozenset[str],
    city: dict,
    now: datetime,
    caretakers: list[Responder],
    volunteers: list[Responder],
    teams: list[Responder],
    control_room: list[Responder],
) -> list[dict]:
    urgent = bool(flags & URGENT)
    tiers = []

    first = list(caretakers)
    # Someone unresponsive cannot wait out a caretaker's timeout before the
    # control room hears about it.
    if urgent:
        first += control_room
    if first:
        tiers.append(
            {
                "name": "caretaker",
                "responders": _dedupe(first),
                "wait_seconds": _wait_seconds("caretaker", city, urgent),
            }
        )

    if volunteers and not flags & NO_VOLUNTEERS:
        tiers.append(
            {
                "name": "volunteer",
                "responders": _dedupe(volunteers),
                "wait_seconds": _wait_seconds("volunteer", city, urgent),
            }
        )

    last = (list(teams) if vans_out(city, now) else []) + control_room
    if last:
        tiers.append(
            {
                "name": "rescue_team",
                "responders": _dedupe(last),
                "wait_seconds": _wait_seconds("rescue_team", city, urgent),
            }
        )
    return tiers
