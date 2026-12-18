"""Shared shape for everyone the responder chain can contact.

Contact details from public lists (DUSIB caretakers, rescue teams) are never
messaged automatically: their channel is "outbox", which records what would be
sent so a control-room operator can call. Only volunteers who registered
themselves may get "sms" (a verified number) or "email" (a confirmed address).
"""

from __future__ import annotations

from dataclasses import asdict, dataclass
from datetime import time

TIERS = ("caretaker", "volunteer", "rescue_team", "control_room", "municipal")
CHANNELS = ("outbox", "sms", "email")


@dataclass(frozen=True)
class Responder:
    id: str
    tier: str
    name: str
    phone: str | None = None
    org: str = ""
    area: str = ""
    lat: float | None = None
    lon: float | None = None
    radius_m: int | None = None
    hours_start: str | None = None
    hours_end: str | None = None
    channel: str = "outbox"
    source: str = ""

    def __post_init__(self):
        if self.tier not in TIERS:
            raise ValueError(f"unknown tier {self.tier!r}")
        if self.channel not in CHANNELS:
            raise ValueError(f"unknown channel {self.channel!r}")

    def to_dict(self) -> dict:
        return {k: v for k, v in asdict(self).items() if v not in (None, "")}

    @classmethod
    def from_dict(cls, d: dict) -> Responder:
        fields = cls.__dataclass_fields__
        return cls(**{k: v for k, v in d.items() if k in fields})


def in_window(now: time, start: str | None, end: str | None) -> bool:
    if start is None or end is None:
        return True
    s, e = time.fromisoformat(start), time.fromisoformat(end)
    if s == e:
        return True
    return s <= now or now < e if s > e else s <= now < e
