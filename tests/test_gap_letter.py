import json
import re
from datetime import datetime
from zoneinfo import ZoneInfo

from common import city as cities
from common import gap_letter

IST = ZoneInfo("Asia/Kolkata")
NOW = datetime(2026, 12, 17, 23, 30, tzinfo=IST)
CITY = cities.load("lucknow")
STATS = {
    "hotspots": 17,
    "recurring_hotspots": 6,
    "reports": 143,
    "people_estimate": 58,
    "nights": 9,
    "coldest_min_c": 4.2,
}


def test_demo_city_has_no_shelter_or_van_data():
    assert CITY["id"] == "lucknow"
    assert CITY["emergency_number"] == "112"
    assert CITY["timezone"] == "Asia/Kolkata"
    assert not {"occupancy_source", "rescue_vans", "shelter_helpline"} & CITY.keys()
    assert CITY["fallback_authority"]["name"] == "Lucknow Municipal Corporation"


def test_structure():
    letter = gap_letter.build(CITY, STATS, NOW)
    assert set(letter) == {"addressee", "subject", "body_en", "body_hi", "citations"}
    assert letter["addressee"] == "Lucknow Municipal Corporation"
    assert "Lucknow" in letter["subject"]
    assert "लखनऊ नगर निगम" in letter["body_hi"]
    assert "17 December 2026" in letter["body_en"]
    assert "17 दिसंबर 2026" in letter["body_hi"]
    assert letter["citations"]
    for c in letter["citations"]:
        assert set(c) == {"claim", "source", "url"}
        assert c["claim"] and c["source"]
        assert c["url"].startswith("https://")


def test_every_citation_is_used_and_every_marker_resolves():
    letter = gap_letter.build(CITY, STATS, NOW)
    n = len(letter["citations"])
    for body, heading in ((letter["body_en"], "\nSources\n"), (letter["body_hi"], "\nस्रोत\n")):
        text, _, sources = body.partition(heading)
        assert {int(m) for m in re.findall(r"\[(\d+)\]", text)} == set(range(1, n + 1))
        for c in letter["citations"]:
            assert c["url"] in sources


def test_both_languages_include_counts():
    letter = gap_letter.build(CITY, STATS, NOW)
    for phrase in ("143 reports", "17 places", "6 of them", "estimated 58 people", "9 nights", "4.2 °C"):
        assert phrase in letter["body_en"]
    for phrase in ("143 सूचनाएँ", "17 जगहों", "6 जगहों", "लगभग 58 लोग", "9 रातों", "4.2 °C"):
        assert phrase in letter["body_hi"]


def test_missing_temperature_is_left_out():
    letter = gap_letter.build(CITY, {**STATS, "coldest_min_c": None}, NOW)
    assert "°C" not in letter["body_en"]
    assert "°C" not in letter["body_hi"]


def test_sender_fills_in_name_and_ward():
    letter = gap_letter.build(CITY, STATS, NOW)
    assert "[Your name]" in letter["body_en"] and "[ward / locality]" in letter["body_en"]
    assert "[आपका नाम]" in letter["body_hi"] and "[वार्ड / मोहल्ला]" in letter["body_hi"]


def test_personal_fields_do_not_leak():
    stats = {
        **STATS,
        "names": ["Ramesh Yadav"],
        "photo_url": "https://example.com/photo.jpg",
        "lat": 26.83127,
        "lon": 80.91793,
        "landmark": "Charbagh station gate 2",
        "reporter_phone": "9876543210",
    }
    out = json.dumps(gap_letter.build(CITY, stats, NOW), ensure_ascii=False)
    for leaked in ("Ramesh", "photo.jpg", "26.83127", "80.91793", "Charbagh", "9876543210"):
        assert leaked not in out


def test_does_not_claim_the_city_has_no_shelters():
    letter = gap_letter.build(CITY, STATS, NOW)
    assert "Sangram has no information on shelters" in letter["body_en"]
    assert "no shelters" not in letter["body_en"].lower()


def test_works_for_city_with_only_english_authority_name():
    letter = gap_letter.build(cities.load("delhi"), STATS, NOW)
    assert "Municipal Corporation of Delhi" in letter["body_hi"]
