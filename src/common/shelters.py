from __future__ import annotations

import json
import re
from functools import cache
from pathlib import Path

from common.geo import distance_m

_CITIES = Path(__file__).resolve().parent.parent / "cities"

_SPECIAL = re.compile(r"handicap|drug|de-?addiction|rehab|mental|ihbas|\btb\b|hiv", re.IGNORECASE)
_WOMEN = re.compile(r"\b(?:women|ladies|female|mahila)\b", re.IGNORECASE)
_FAMILY = re.compile(r"\bfamily\b", re.IGNORECASE)
_MEN = re.compile(r"\b(?:men|male)\b", re.IGNORECASE)


@cache
def locations(city_id: str) -> dict:
    path = _CITIES / f"{city_id}_shelters_geo.json"
    return json.loads(path.read_text(encoding="utf-8")) if path.is_file() else {}


def kind(name: str) -> str:
    """DUSIB lists who a shelter is for only inside its name, when at all."""
    if _SPECIAL.search(name):
        return "special"
    if _WOMEN.search(name):
        return "women"
    if _FAMILY.search(name):
        return "family"
    if _MEN.search(name):
        return "men"
    return "general"


def needs(flags: frozenset[str]) -> set[str]:
    if "children" in flags:
        return {"family"}
    if "woman" in flags:
        return {"women", "family"}
    return {"men", "general"}


def _approximate(where: dict) -> bool:
    return where["precision"] != "street" or where["needs_review"]


def nearest(items: list[dict], geo: dict, lat: float, lon: float, flags: frozenset[str], limit: int = 3) -> list[dict]:
    wanted = needs(flags)
    out = []
    for item in items:
        where = geo.get(item["ns_code"])
        free = item.get("free_beds_last_night")
        if where is None or not free or kind(item["name"]) not in wanted:
            continue
        agency = next((c for c in item.get("contacts", []) if c["role"] == "Agency"), None)
        out.append(
            {
                "ns_code": item["ns_code"],
                "name": item["name"],
                "kind": kind(item["name"]),
                "distance_m": round(distance_m(lat, lon, where["lat"], where["lon"])),
                "lat": where["lat"],
                "lon": where["lon"],
                "location_approximate": _approximate(where),
                "free_beds_last_night": int(free),
                "occupancy_night": item.get("last_night_date"),
                "reported_at": item.get("last_reported_at"),
                "caretaker_phone": agency["phone"] if agency else None,
            }
        )
    out.sort(key=lambda s: s["distance_m"])
    return out[:limit]


def summaries(items: list[dict], geo: dict) -> list[dict]:
    """Every located shelter, for the public map: no caretaker contacts."""
    out = []
    for item in items:
        where = geo.get(item["ns_code"])
        if where is None:
            continue
        free, capacity = item.get("free_beds_last_night"), item.get("capacity")
        out.append(
            {
                "ns_code": item["ns_code"],
                "name": item["name"],
                "kind": kind(item["name"]),
                "category": item.get("category", ""),
                "lat": where["lat"],
                "lon": where["lon"],
                "location_approximate": _approximate(where),
                "capacity": None if capacity is None else int(capacity),
                "free_beds_last_night": None if free is None else int(free),
                "occupancy_night": item.get("last_night_date"),
                "reported_at": item.get("last_reported_at"),
            }
        )
    out.sort(key=lambda s: s["ns_code"])
    return out
