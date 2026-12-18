from datetime import datetime
from zoneinfo import ZoneInfo

import pytest

from common import city as cities
from common import ladder
from common.responders import Responder

IST = ZoneInfo("Asia/Kolkata")
NIGHT = datetime(2026, 12, 17, 23, 30, tzinfo=IST)
EVENING = datetime(2026, 12, 17, 20, 0, tzinfo=IST)
CITY = cities.load("delhi")

CARETAKER = Responder(id="caretaker#011#Agency", tier="caretaker", name="Fatehpuri caretaker", phone="9000000001")
VOLUNTEER = Responder(id="volunteer#a", tier="volunteer", name="Gurudwara seva", phone="9000000002", channel="sms")
TEAM = Responder(id="team#c1", tier="rescue_team", name="Cluster 1 van", phone="9000000003")
CONTROL = Responder(id="control#delhi", tier="control_room", name="DUSIB control room", phone="14461")


def tiers(flags=frozenset(), now=NIGHT, **kw):
    args = {"caretakers": [CARETAKER], "volunteers": [VOLUNTEER], "teams": [TEAM], "control_room": [CONTROL]} | kw
    return ladder.build(frozenset(flags), CITY, now, **args)


def ids(tier):
    return [r.id for r in tier["responders"]]


def test_order_is_caretaker_volunteer_then_vans():
    t = tiers()
    assert [x["name"] for x in t] == ["caretaker", "volunteer", "rescue_team"]
    assert ids(t[2]) == ["team#c1", "control#delhi"]
    assert [x["wait_seconds"] for x in t] == [480, 600, 900]


def test_outside_van_hours_only_control_room_in_last_tier():
    assert ids(tiers(now=EVENING)[-1]) == ["control#delhi"]


def test_urgent_case_tells_control_room_first_and_waits_less():
    t = tiers({"unresponsive"})
    assert ids(t[0]) == ["caretaker#011#Agency", "control#delhi"]
    assert [x["wait_seconds"] for x in t] == [240, 300, 420]


def test_empty_tiers_are_skipped():
    t = tiers(caretakers=[], volunteers=[], teams=[], control_room=[])
    assert t == []
    assert [x["name"] for x in tiers(volunteers=[])] == ["caretaker", "rescue_team"]


def test_vans_window_crosses_midnight():
    assert ladder.vans_out(CITY, datetime(2026, 12, 18, 3, 59, tzinfo=IST))
    assert not ladder.vans_out(CITY, datetime(2026, 12, 18, 4, 0, tzinfo=IST))
    assert not ladder.vans_out({"name": "x"}, NIGHT)


@pytest.mark.parametrize("flag", ["woman", "children"])
def test_woman_or_children_never_get_a_volunteer_tier(flag):
    for flags in ({flag}, {flag, "unresponsive"}, {flag, "no_blanket", "elderly"}):
        t = tiers(flags)
        assert "volunteer" not in [x["name"] for x in t]
        assert all(r.tier != "volunteer" for x in t for r in x["responders"])
    assert [x["name"] for x in tiers({flag})] == ["caretaker", "rescue_team"]


def test_woman_case_without_caretakers_still_reaches_vans_and_control_room():
    t = tiers({"woman"}, caretakers=[])
    assert [x["name"] for x in t] == ["rescue_team"]
    assert ids(t[0]) == ["team#c1", "control#delhi"]
