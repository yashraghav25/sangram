from __future__ import annotations

import json
from functools import cache
from pathlib import Path

from common.geo import distance_m
from common.responders import Responder

_CITIES = Path(__file__).resolve().parent.parent / "cities"

CARETAKER_ROLES = ("Agency", "HRC")
CARETAKER_SOURCE = "DUSIB occupancy report (shelter contacts)"


@cache
def _load(city_id: str) -> tuple[Responder, ...]:
    path = _CITIES / f"{city_id}_rescue_teams.json"
    if not path.is_file():
        return ()
    return tuple(Responder.from_dict(d) for d in json.loads(path.read_text(encoding="utf-8")))


def load(city_id: str) -> list[Responder]:
    return list(_load(city_id))


def nearest_teams(teams: list[Responder], lat: float, lon: float, limit: int = 2) -> list[Responder]:
    def key(t: Responder) -> tuple[bool, float]:
        if t.lat is None or t.lon is None:
            return (True, 0.0)
        return (False, distance_m(lat, lon, t.lat, t.lon))

    return sorted(teams, key=key)[:limit]


def caretakers(shelter_item: dict) -> list[Responder]:
    ns_code = shelter_item["ns_code"]
    by_role = {c["role"]: c for c in shelter_item.get("contacts", [])}
    out = []
    for role in CARETAKER_ROLES:
        c = by_role.get(role)
        if c is None or not c.get("phone"):
            continue
        out.append(
            Responder(
                id=f"caretaker#{ns_code}#{role}",
                tier="caretaker",
                name=c.get("person") or c.get("organisation") or role,
                phone=c["phone"],
                org=c.get("organisation", ""),
                area=shelter_item.get("name", ""),
                source=CARETAKER_SOURCE,
            )
        )
    return out
