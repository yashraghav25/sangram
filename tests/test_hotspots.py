from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from common import hotspots
from common.hotspots import Report

IST = ZoneInfo("Asia/Kolkata")
T0 = datetime(2026, 12, 17, 23, 0, tzinfo=IST)
HOT = 45


def report(minutes=0, lat=28.6608, lon=77.2269, **kw):
    return Report(id=f"r{minutes}", lat=lat, lon=lon, at=T0 + timedelta(minutes=minutes), **kw)


def test_night_of_counts_small_hours_as_previous_night():
    assert hotspots.night_of(datetime(2026, 12, 18, 2, 0, tzinfo=IST)) == "2026-12-17"
    assert hotspots.night_of(datetime(2026, 12, 17, 21, 0, tzinfo=IST)) == "2026-12-17"


def test_nearby_report_merges_and_far_one_does_not():
    h = hotspots.start(report(), "h1")
    assert hotspots.nearest_within([h], 28.6615, 77.2270) is h
    assert hotspots.nearest_within([h], 28.6700, 77.2269) is None


def test_merge_within_hot_window_keeps_flags_and_max_people():
    h = hotspots.start(report(people=2, flags=frozenset({"elderly"})), "h1")
    h = hotspots.merge(h, report(20, people=1, flags=frozenset({"no_blanket"})), HOT)
    assert h.reports == 2
    assert h.people == 2
    assert h.flags == {"elderly", "no_blanket"}


def test_merge_after_hot_window_replaces_flags():
    h = hotspots.start(report(flags=frozenset({"injured"})), "h1")
    h = hotspots.merge(h, report(300, flags=frozenset({"no_blanket"})), HOT)
    assert h.flags == {"no_blanket"}


def test_second_night_makes_hotspot_recurring():
    h = hotspots.start(report(), "h1")
    assert not h.recurring
    h = hotspots.merge(h, report(24 * 60), HOT)
    assert h.recurring


def test_status_decays_after_hot_window():
    h = hotspots.start(report(), "h1")
    assert hotspots.status(h, T0 + timedelta(minutes=30), HOT).state == "hot"
    fading = hotspots.status(h, T0 + timedelta(minutes=HOT + hotspots.HALF_LIFE_MINUTES), HOT)
    assert fading.state == "fading"
    assert fading.confidence == 0.5
    assert hotspots.status(h, T0 + timedelta(hours=8), HOT).state == "quiet"
