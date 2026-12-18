"""Reports are leads, not pickup addresses.

A report stays hot for the city's `report_hot_minutes`, then its confidence
halves every HALF_LIFE_MINUTES. Reports within MERGE_RADIUS_M of a known
hotspot join it, because people return to the same spots night after night.
"""

from __future__ import annotations

from dataclasses import dataclass, replace
from datetime import datetime, timedelta

from common.geo import distance_m

MERGE_RADIUS_M = 150
HALF_LIFE_MINUTES = 60
QUIET_BELOW = 0.1
CENTROID_MAX_WEIGHT = 10
FLAGS = ("woman", "children", "elderly", "injured", "unresponsive", "no_blanket")


@dataclass(frozen=True)
class Report:
    id: str
    lat: float
    lon: float
    at: datetime
    people: int = 1
    flags: frozenset[str] = frozenset()
    landmark: str = ""
    photo_id: str | None = None


@dataclass(frozen=True)
class Hotspot:
    id: str
    lat: float
    lon: float
    first_seen: datetime
    last_seen: datetime
    reports: int = 1
    people: int = 1
    flags: frozenset[str] = frozenset()
    nights: tuple[str, ...] = ()
    landmark: str = ""
    version: int = 0

    @property
    def recurring(self) -> bool:
        return len(self.nights) >= 2


@dataclass(frozen=True)
class Status:
    state: str
    confidence: float
    minutes_since_seen: int


def night_of(at: datetime) -> str:
    """A report at 2 AM on the 18th belongs to the night of the 17th."""
    return (at - timedelta(hours=12)).date().isoformat()


def nearest_within(hotspots: list[Hotspot], lat: float, lon: float, radius_m: float = MERGE_RADIUS_M):
    best, best_d = None, radius_m
    for h in hotspots:
        d = distance_m(lat, lon, h.lat, h.lon)
        if d <= best_d:
            best, best_d = h, d
    return best


def start(report: Report, hotspot_id: str) -> Hotspot:
    return Hotspot(
        id=hotspot_id,
        lat=report.lat,
        lon=report.lon,
        first_seen=report.at,
        last_seen=report.at,
        people=report.people,
        flags=report.flags,
        nights=(night_of(report.at),),
        landmark=report.landmark,
    )


def merge(h: Hotspot, report: Report, hot_minutes: int) -> Hotspot:
    w = min(h.reports, CENTROID_MAX_WEIGHT)
    still_hot = report.at - h.last_seen <= timedelta(minutes=hot_minutes)
    night = night_of(report.at)
    return replace(
        h,
        lat=(h.lat * w + report.lat) / (w + 1),
        lon=(h.lon * w + report.lon) / (w + 1),
        last_seen=max(h.last_seen, report.at),
        reports=h.reports + 1,
        people=max(h.people, report.people) if still_hot else report.people,
        flags=h.flags | report.flags if still_hot else report.flags,
        nights=h.nights if night in h.nights else h.nights + (night,),
        landmark=report.landmark or h.landmark,
    )


def status(h: Hotspot, now: datetime, hot_minutes: int) -> Status:
    minutes = max(int((now - h.last_seen).total_seconds() // 60), 0)
    if minutes <= hot_minutes:
        return Status("hot", 1.0, minutes)
    confidence = 0.5 ** ((minutes - hot_minutes) / HALF_LIFE_MINUTES)
    if confidence >= QUIET_BELOW:
        return Status("fading", round(confidence, 2), minutes)
    return Status("quiet", 0.0, minutes)
