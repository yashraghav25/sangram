from __future__ import annotations

import math
import re
from dataclasses import dataclass
from datetime import datetime

from common.geo import distance_m
from common.responders import Responder, in_window

ORG_TYPES = ("ngo", "gurudwara", "student_group", "individual", "other")
OFFERS = ("blankets", "transport", "food", "first_aid")
LANGUAGES = ("en", "hi", "pa", "ur")
MIN_RADIUS_M = 100
MAX_RADIUS_M = 5000
MAX_TEXT = 100
FIELDS = ("name", "org_type", "org", "area", "hours", "can_offer", "languages")
SOURCE = "self_registered"

_HHMM = re.compile(r"([01]\d|2[0-3]):[0-5]\d")


class InvalidProfile(ValueError):
    pass


@dataclass(frozen=True)
class Profile:
    name: str
    org_type: str
    org: str
    lat: float
    lon: float
    radius_m: int
    hours_start: str
    hours_end: str
    can_offer: tuple[str, ...] = ()
    languages: tuple[str, ...] = ()

    def to_dict(self) -> dict:
        return {
            "name": self.name,
            "org_type": self.org_type,
            "org": self.org,
            "area": {"lat": self.lat, "lon": self.lon, "radius_m": self.radius_m},
            "hours": {"start": self.hours_start, "end": self.hours_end},
            "can_offer": list(self.can_offer),
            "languages": list(self.languages),
        }


def _text(body: dict, key: str, required: bool) -> str:
    value = body.get(key, "")
    if not isinstance(value, str):
        raise InvalidProfile(f"{key} must be text")
    value = " ".join(value.split())
    if required and not value:
        raise InvalidProfile(f"{key} is required")
    if len(value) > MAX_TEXT:
        raise InvalidProfile(f"{key} must be at most {MAX_TEXT} characters")
    return value


def _number(area: dict, key: str) -> float:
    value = area.get(key)
    if isinstance(value, bool) or not isinstance(value, int | float) or not math.isfinite(value):
        raise InvalidProfile(f"area.{key} must be a number")
    return float(value)


def _choices(body: dict, key: str, allowed: tuple[str, ...]) -> tuple[str, ...]:
    value = body.get(key, [])
    if not isinstance(value, list) or not all(isinstance(v, str) for v in value) or not set(value) <= set(allowed):
        raise InvalidProfile(f"{key} must be a list drawn from {', '.join(allowed)}")
    return tuple(v for v in allowed if v in value)


def parse_profile(body: dict, city: dict) -> Profile:
    unknown = sorted(set(body) - set(FIELDS))
    if unknown:
        raise InvalidProfile(f"unknown fields {', '.join(unknown)}; allowed: {', '.join(FIELDS)}")

    name = _text(body, "name", required=True)
    org_type = body.get("org_type")
    if org_type not in ORG_TYPES:
        raise InvalidProfile(f"org_type must be one of {', '.join(ORG_TYPES)}")
    org = _text(body, "org", required=False)

    area = body.get("area")
    if not isinstance(area, dict):
        raise InvalidProfile("area must be an object with lat, lon and radius_m")
    lat, lon = _number(area, "lat"), _number(area, "lon")
    centre = city["centre"]
    if distance_m(lat, lon, centre["lat"], centre["lon"]) > city["radius_km"] * 1000:
        raise InvalidProfile(f"area is outside {city['name']}")
    radius = area.get("radius_m")
    if not isinstance(radius, int) or isinstance(radius, bool) or not MIN_RADIUS_M <= radius <= MAX_RADIUS_M:
        raise InvalidProfile(f"area.radius_m must be a whole number from {MIN_RADIUS_M} to {MAX_RADIUS_M}")

    hours = body.get("hours")
    if not isinstance(hours, dict):
        raise InvalidProfile('hours must be an object with start and end as "HH:MM"')
    for key in ("start", "end"):
        if not isinstance(hours.get(key), str) or not _HHMM.fullmatch(hours[key]):
            raise InvalidProfile(f'hours.{key} must be 24-hour "HH:MM"')

    return Profile(
        name=name,
        org_type=org_type,
        org=org,
        lat=round(lat, 6),
        lon=round(lon, 6),
        radius_m=radius,
        hours_start=hours["start"],
        hours_end=hours["end"],
        can_offer=_choices(body, "can_offer", OFFERS),
        languages=_choices(body, "languages", LANGUAGES),
    )


def _verified(claims: dict) -> bool:
    # HTTP API's JWT authorizer hands claims to Lambda as strings, so true arrives as "true".
    return str(claims.get("phone_number_verified", "")).lower() == "true"


def to_responder(profile: Profile, claims: dict) -> Responder:
    phone = claims.get("phone_number") if _verified(claims) else None
    return Responder(
        id=claims["sub"],
        tier="volunteer",
        name=profile.name,
        phone=phone,
        org=profile.org,
        lat=profile.lat,
        lon=profile.lon,
        radius_m=profile.radius_m,
        hours_start=profile.hours_start,
        hours_end=profile.hours_end,
        channel="sms" if phone else "outbox",
        source=SOURCE,
    )


def covering(responders: list[Responder], lat: float, lon: float, now: datetime) -> list[Responder]:
    """Volunteers whose area contains (lat, lon) and whose hours include `now` (city local time), nearest first."""
    clock = now.time()
    found = []
    for r in responders:
        if r.tier != "volunteer" or r.lat is None or r.lon is None or r.radius_m is None:
            continue
        d = distance_m(lat, lon, r.lat, r.lon)
        if d <= r.radius_m and in_window(clock, r.hours_start, r.hours_end):
            found.append((d, r))
    found.sort(key=lambda pair: pair[0])
    return [r for _, r in found]
