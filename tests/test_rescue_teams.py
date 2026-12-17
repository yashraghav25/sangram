import csv
import importlib.util
import json
from pathlib import Path

import pytest

from common import rescue_teams
from common.geo import distance_m
from common.responders import Responder

ROOT = Path(__file__).resolve().parent.parent
TEAMS_JSON = ROOT / "src" / "cities" / "delhi_rescue_teams.json"


@pytest.fixture(scope="module")
def build():
    spec = importlib.util.spec_from_file_location("build_rescue_teams", ROOT / "scripts" / "build_rescue_teams.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


@pytest.fixture(scope="module")
def teams():
    return rescue_teams.load("delhi")


def test_json_is_rebuilt_from_transcription(build):
    assert build.render(build.build()) == TEAMS_JSON.read_text(encoding="utf-8")


def test_one_team_per_transcribed_row_plus_control_room(build, teams):
    with build.CSV_PATH.open(encoding="utf-8", newline="") as f:
        rows = list(csv.DictReader(f))
    assert [t.area for t in teams if t.tier == "rescue_team"] == [f"Cluster-{r['cluster_no']}" for r in rows]
    control = [t for t in teams if t.tier == "control_room"]
    assert [(t.phone, t.lat) for t in control] == [("14461", None)]
    assert len({t.id for t in teams}) == len(teams)
    assert all(t.channel == "outbox" for t in teams)


def test_team_fields(teams):
    t = next(t for t in teams if t.id == "rescue_team#cluster-16")
    assert t.name == "Sh. Harshit (coordinator, rescue van DL-3CCB-3428)"
    assert t.phone == "7678471686"
    assert t.org == "Maa Astha Samajik Vikas Sewa Sansthan"
    assert t.source.startswith("DUSIB Rescue-Teams-2026-27.pdf")
    assert next(t for t in teams if t.id == "rescue_team#cluster-15").phone == "8084847031"


def test_team_radius_covers_its_cluster_shelters(build, teams):
    geo = json.loads((ROOT / "src" / "cities" / "delhi_shelters_geo.json").read_text(encoding="utf-8"))
    points = build.cluster_points(build.OCCUPANCY_HTML, geo)
    for t in teams:
        if t.tier != "rescue_team":
            continue
        assert t.lat is not None, t.id
        for lat, lon in points[t.area]:
            assert distance_m(t.lat, t.lon, lat, lon) <= t.radius_m, t.id


@pytest.mark.parametrize(
    "text, expected",
    [
        ("Sh. Harshit - 76784 71686", ("Sh. Harshit", "7678471686")),
        ("Sh. Sonu Mandal - (8084847031)", ("Sh. Sonu Mandal", "8084847031")),
        ("Sh. Anil Kumar Verma– 9599845457", ("Sh. Anil Kumar Verma", "9599845457")),
        ("Sh. Nobody", ("Sh. Nobody", None)),
    ],
)
def test_split_contact(build, text, expected):
    assert build.split_contact(text) == expected


def test_uncertain_coordinator_number_is_dropped(build):
    row = {
        "cluster_no": "99",
        "shelter_management_agency": "M/S X",
        "vehicle_no": "DL-1",
        "coordinator": "Sh. Y - 9000000000",
        "uncertain": "vehicle_no;coordinator",
    }
    t = build.team(row, {})
    assert t.phone is None
    assert t.org == "X"
    assert t.lat is None


def test_load_missing_city_is_empty():
    assert rescue_teams.load("atlantis") == []


def test_nearest_teams_puts_teams_without_coordinates_last():
    far = Responder(id="far", tier="rescue_team", name="far", lat=28.70, lon=77.10)
    near = Responder(id="near", tier="rescue_team", name="near", lat=28.66, lon=77.22)
    nowhere = Responder(id="nowhere", tier="control_room", name="nowhere")
    teams = [nowhere, far, near]
    assert [t.id for t in rescue_teams.nearest_teams(teams, 28.6608, 77.2269)] == ["near", "far"]
    assert [t.id for t in rescue_teams.nearest_teams(teams, 28.6608, 77.2269, limit=5)] == ["near", "far", "nowhere"]


def test_caretakers_prefer_agency_then_hrc():
    item = {
        "ns_code": "003",
        "name": "Kabool Nagar Shahdra",
        "contacts": [
            {"role": "HRC", "organisation": "SPYM", "person": "Sh. A", "phone": "7000000001"},
            {"role": "Agency", "organisation": "SPYM", "person": "Sh. B", "phone": "7000000002"},
            {"role": "Division", "organisation": "C07", "person": "Sh. C", "phone": "7000000003"},
        ],
    }
    out = rescue_teams.caretakers(item)
    assert [(r.id, r.phone) for r in out] == [
        ("caretaker#003#Agency", "7000000002"),
        ("caretaker#003#HRC", "7000000001"),
    ]
    assert all(r.tier == "caretaker" and r.channel == "outbox" for r in out)
    assert out[0].name == "Sh. B"
    assert out[0].org == "SPYM"
    assert out[0].area == "Kabool Nagar Shahdra"


def test_caretakers_skip_contacts_without_phone():
    item = {"ns_code": "004", "contacts": [{"role": "Agency", "organisation": "X", "person": "Y", "phone": ""}]}
    assert rescue_teams.caretakers(item) == []
    assert rescue_teams.caretakers({"ns_code": "005"}) == []
