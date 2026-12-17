from pathlib import Path

import pytest

from common import city
from ingest_occupancy import app, dusib

FIXTURE = Path(__file__).parent / "fixtures" / "dusib_occupancy_2026-12-17.html"


@pytest.fixture(scope="module")
def report():
    return dusib.parse(FIXTURE.read_text(encoding="utf-8"))


def test_matches_dusib_grand_total(report):
    assert len(report.shelters) == 382
    assert sum(s.capacity for s in report.shelters) == 20940
    assert sum(s.nights[-1].night or 0 for s in report.shelters) == 6165


def test_header(report):
    assert report.updated_at == "2026-12-17T17:40:21"
    assert report.dates[0] == "2026-12-10"
    assert report.dates[-1] == "2026-12-16"


def test_shelter_row(report):
    s = next(s for s in report.shelters if s.ns_code == "003")
    assert s.name == "Kabool Nagar Shahdra"
    assert s.category == "RCC BUILDING"
    assert s.capacity == 60
    assert s.group == "Cluster-10"
    assert [c.role for c in s.contacts] == ["HRC", "Agency", "Division"]
    assert s.nights[-1] == dusib.Night("2026-12-16", 10, 15, "2026-12-17T07:53:36")


def test_unreported_shelter_has_no_latest_night(report):
    s = next(s for s in report.shelters if s.ns_code == "832")
    assert s.latest_night() is None


def test_shelter_items(report):
    items = app.shelter_items(report, "delhi", "2026-12-17T18:00:00+05:30")
    by_code = {i["ns_code"]: i for i in items}
    assert by_code["003"]["free_beds_last_night"] == 45
    assert by_code["003"]["pk"] == "CITY#delhi"
    assert "free_beds_last_night" not in by_code["832"]


def test_city_config():
    assert city.load("delhi")["occupancy_source"]["type"] == "dusib"
    with pytest.raises(KeyError):
        city.load("atlantis")
