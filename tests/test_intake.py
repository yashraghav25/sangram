import base64
import json
from datetime import datetime, timedelta
from decimal import Decimal
from zoneinfo import ZoneInfo

import pytest

from common import city as cities
from common import photos, shelters
from intake import app

IST = ZoneInfo("Asia/Kolkata")
NIGHT = datetime(2026, 12, 17, 23, 30, tzinfo=IST)
DAY = datetime(2026, 12, 17, 15, 0, tzinfo=IST)
CITY = cities.load("delhi")
OLD_DELHI_STATION = {"lat": 28.6608, "lon": 77.2269}


class FakeStore:
    def __init__(self, shelter_items=(), conflicts=0):
        self.city_id = "delhi"
        self.items: dict[str, dict] = {}
        self.reports: list = []
        self.cases: list = []
        self._shelters = list(shelter_items)
        self.conflicts = conflicts

    def hotspots(self):
        return [app.item_to_hotspot(i) for i in self.items.values()]

    def shelter_items(self):
        return self._shelters

    def start_case(self, case):
        self.cases.append(case)

    def save_report(self, r, hotspot_id):
        self.reports.append((r, hotspot_id))

    def put_hotspot(self, h, expected_version):
        if self.conflicts:
            self.conflicts -= 1
            return False
        current = self.items.get(h.id)
        if expected_version is None and current is not None:
            return False
        if expected_version is not None and (current is None or current["version"] != expected_version):
            return False
        self.items[h.id] = app.hotspot_to_item("delhi", h)
        return True


def shelter_item(code, name, free):
    return {
        "ns_code": code,
        "name": name,
        "free_beds_last_night": Decimal(free),
        "last_night_date": "2026-12-16",
        "last_reported_at": "2026-12-17T07:53:36",
        "contacts": [{"role": "Agency", "organisation": "X", "person": "Y", "phone": "9000000000"}],
    }


def post(store, body, now=NIGHT):
    return app.post_report({"routeKey": "POST /reports", "body": json.dumps(body)}, store, CITY, now)


def test_rejects_location_outside_city():
    resp = post(FakeStore(), {"lat": 19.07, "lon": 72.87})
    assert resp["statusCode"] == 400
    assert "outside Delhi" in json.loads(resp["body"])["error"]


@pytest.mark.parametrize(
    "body",
    [
        {"lon": 77.2},
        {**OLD_DELHI_STATION, "people": 0},
        {**OLD_DELHI_STATION, "people": True},
        {**OLD_DELHI_STATION, "flags": ["drunk"]},
    ],
)
def test_rejects_bad_input(body):
    assert post(FakeStore(), body)["statusCode"] == 400


def test_second_nearby_report_joins_first_hotspot():
    store = FakeStore()
    first = json.loads(post(store, OLD_DELHI_STATION)["body"])
    second = json.loads(post(store, {"lat": 28.6612, "lon": 77.2271}, NIGHT + timedelta(minutes=10))["body"])
    assert second["hotspot"]["id"] == first["hotspot"]["id"]
    assert second["hotspot"]["merged_with_earlier_reports"]
    assert second["hotspot"]["reports"] == 2
    assert len(store.items) == 1


def test_concurrent_update_is_retried():
    store = FakeStore(conflicts=2)
    resp = post(store, OLD_DELHI_STATION)
    assert resp["statusCode"] == 201
    assert len(store.items) == 1


def test_unresponsive_person_gets_112_first():
    body = json.loads(post(FakeStore(), {**OLD_DELHI_STATION, "flags": ["unresponsive"]})["body"])
    assert body["instructions"][0]["id"] == "call_emergency"
    assert "112" in body["instructions"][0]["en"]


def test_rescue_van_step_only_during_van_hours():
    night = [s["id"] for s in json.loads(post(FakeStore(), OLD_DELHI_STATION)["body"])["instructions"]]
    day = [s["id"] for s in json.loads(post(FakeStore(), OLD_DELHI_STATION, DAY)["body"])["instructions"]]
    assert "rescue_van" in night
    assert "rescue_van" not in day and "helpline" in day


def test_nearest_shelter_matches_who_needs_it():
    items = [
        shelter_item("011", "Fatehpuri Old Delhi Railway Station", 5),
        shelter_item("191", "Kabir Basti near Subzi Mandi Police Station (Women)", 3),
        shelter_item("001", "Delhi Gate (GF)-Handicapped, (FF & SF)-Children Drug Rehabilitation Centre", 40),
    ]
    store = FakeStore(items)
    man = json.loads(post(store, OLD_DELHI_STATION)["body"])["shelters"]
    woman = json.loads(post(store, {**OLD_DELHI_STATION, "flags": ["woman"]})["body"])["shelters"]
    assert [s["ns_code"] for s in man] == ["011"]
    assert [s["ns_code"] for s in woman] == ["191"]
    assert woman[0]["caretaker_phone"] == "9000000000"


def test_full_shelters_are_skipped():
    store = FakeStore([shelter_item("011", "Fatehpuri Old Delhi Railway Station", 0)])
    body = json.loads(post(store, OLD_DELHI_STATION)["body"])
    assert body["shelters"] == []
    assert "nearest_shelter" not in [s["id"] for s in body["instructions"]]


def test_hotspot_list_orders_hot_before_fading():
    store = FakeStore()
    post(store, OLD_DELHI_STATION, NIGHT - timedelta(hours=2))
    post(store, {"lat": 28.6400, "lon": 77.2100}, NIGHT)
    listed = json.loads(app.get_hotspots(store, CITY, NIGHT + timedelta(minutes=5))["body"])["hotspots"]
    assert [h["state"] for h in listed] == ["hot", "fading"]


@pytest.mark.parametrize(
    "name,kind",
    [
        ("Anand Vihar -2 (Female)", "women"),
        ("Munirka (Family)", "family"),
        ("Bangla Sahib for Male", "men"),
        ("IHBAS Mental Hospital-1 near GTB Hospital", "special"),
        ("Old Hanuman Mandir-1", "general"),
    ],
)
def test_shelter_kind(name, kind):
    assert shelters.kind(name) == kind


def test_children_need_family_shelter():
    assert shelters.needs(frozenset({"children", "woman"})) == {"family"}


def test_accepts_base64_body_from_api_gateway():
    raw = base64.b64encode(json.dumps(OLD_DELHI_STATION).encode()).decode()
    event = {"routeKey": "POST /reports", "body": raw, "isBase64Encoded": True}
    assert app.post_report(event, FakeStore(), CITY, NIGHT)["statusCode"] == 201


def test_rejects_nan_coordinates():
    event = {"routeKey": "POST /reports", "body": '{"lat": NaN, "lon": 77.2}'}
    assert app.post_report(event, FakeStore(), CITY, NIGHT)["statusCode"] == 400


def test_rejects_non_json_body():
    event = {"routeKey": "POST /reports", "body": "lat=1"}
    assert app.post_report(event, FakeStore(), CITY, NIGHT)["statusCode"] == 400


def test_new_hotspot_starts_case_and_hot_merge_does_not():
    store = FakeStore()
    first = json.loads(post(store, OLD_DELHI_STATION)["body"])
    second = json.loads(post(store, OLD_DELHI_STATION, NIGHT + timedelta(minutes=10))["body"])
    assert first["case_id"] and second["case_id"] is None
    assert [c["case_id"] for c in store.cases] == [first["case_id"]]


def test_report_after_hotspot_cools_starts_new_case():
    store = FakeStore()
    post(store, OLD_DELHI_STATION)
    later = json.loads(post(store, {**OLD_DELHI_STATION, "flags": ["injured"]}, NIGHT + timedelta(hours=2))["body"])
    assert later["case_id"]
    assert store.cases[-1]["flags"] == ["injured"]


def test_shelter_list_is_located_shelters_without_contacts():
    geo = {
        "011": {"lat": 28.66, "lon": 77.22, "precision": "street", "needs_review": False},
        "003": {"lat": 28.67, "lon": 77.29, "precision": "area", "needs_review": False},
        "191": {"lat": 28.66, "lon": 77.21, "precision": "street", "needs_review": True},
    }
    full = shelter_item("003", "Kabool Nagar Shahdra", 0) | {"capacity": Decimal(50), "category": "Porta Cabin"}
    unreported = {"ns_code": "191", "name": "Kabir Basti (Women)", "contacts": []}
    unlocated = shelter_item("999", "Nowhere", 5)
    listed = shelters.summaries([shelter_item("011", "Fatehpuri", 5), full, unreported, unlocated], geo)

    assert [s["ns_code"] for s in listed] == ["003", "011", "191"]
    kabool, _, kabir = listed
    assert kabool["capacity"] == 50 and kabool["free_beds_last_night"] == 0 and kabool["category"] == "Porta Cabin"
    assert kabool["location_approximate"] and kabir["location_approximate"]
    assert kabir["kind"] == "women" and kabir["free_beds_last_night"] is None and kabir["capacity"] is None
    assert "9000000000" not in json.dumps(listed) and all("contacts" not in s for s in listed)


def test_get_shelters_uses_geocoded_city_file():
    resp = app.get_shelters(FakeStore([shelter_item("011", "Fatehpuri Old Delhi Railway Station", 5)]))
    [listed] = json.loads(resp["body"])["shelters"]
    assert listed["ns_code"] == "011" and listed["location_approximate"] is False
    assert listed["occupancy_night"] == "2026-12-16" and "caretaker_phone" not in listed


PHOTO_ID = "0123456789abcdef0123456789abcdef"


def test_report_photo_is_kept_on_report_and_passed_to_case():
    store = FakeStore()
    body = json.loads(post(store, {**OLD_DELHI_STATION, "photo_id": PHOTO_ID})["body"])
    assert body["case_id"]
    assert store.reports[0][0].photo_id == PHOTO_ID
    assert store.cases[0]["photo_id"] == PHOTO_ID
    assert PHOTO_ID not in json.dumps(body)


def test_report_without_photo_has_no_photo_in_case():
    store = FakeStore()
    post(store, OLD_DELHI_STATION)
    assert "photo_id" not in store.cases[0]


@pytest.mark.parametrize(
    "photo_id",
    [PHOTO_ID.upper(), PHOTO_ID[:-1], PHOTO_ID + "0", "../blurred/x", f"{PHOTO_ID}.jpg", 5, ""],
)
def test_rejects_photo_id_not_from_post_photos(photo_id):
    resp = post(FakeStore(), {**OLD_DELHI_STATION, "photo_id": photo_id})
    assert resp["statusCode"] == 400
    assert "photo_id" in json.loads(resp["body"])["error"]


class FakeS3:
    class exceptions:
        class ClientError(Exception):
            pass

    def __init__(self, keys=()):
        self.keys = set(keys)
        self.post_args = None

    def generate_presigned_post(self, **kw):
        self.post_args = kw
        return {"url": "https://bucket.s3.ap-southeast-2.amazonaws.com/", "fields": {"key": kw["Key"], **kw["Fields"]}}

    def head_object(self, Bucket, Key):
        if Key not in self.keys:
            raise self.exceptions.ClientError("403")
        return {}

    def generate_presigned_url(self, op, Params, ExpiresIn):
        return f"https://signed/{Params['Key']}?expires={ExpiresIn}"


def test_post_photos_returns_presigned_jpeg_upload_into_incoming():
    s3 = FakeS3()
    resp = app.post_photo(photos.Photos("bucket", s3))
    assert resp["statusCode"] == 201
    body = json.loads(resp["body"])
    assert photos.valid_id(body["photo_id"])
    assert body["upload"]["fields"]["key"] == f"incoming/{body['photo_id']}.jpg"
    assert body["upload"]["url"].startswith("https://")
    assert s3.post_args["ExpiresIn"] == 300
    assert {"Content-Type": "image/jpeg"} in s3.post_args["Conditions"]
    assert ["content-length-range", 1, 5 * 1024 * 1024] in s3.post_args["Conditions"]


def test_each_upload_gets_a_new_id():
    store = photos.Photos("bucket", FakeS3())
    assert store.new_upload()["photo_id"] != store.new_upload()["photo_id"]


def test_blurred_url_only_for_blurred_copy():
    s3 = FakeS3({f"blurred/{PHOTO_ID}.jpg", f"incoming/{'f' * 32}.jpg"})
    store = photos.Photos("bucket", s3)
    assert store.blurred_url(PHOTO_ID) == f"https://signed/blurred/{PHOTO_ID}.jpg?expires=600"
    assert store.blurred_url("f" * 32) is None
    assert store.blurred_url(None) is None
    assert store.blurred_url("../incoming/x") is None


def test_post_photos_without_the_photo_bucket_says_so(monkeypatch):
    monkeypatch.delenv("PHOTOS_BUCKET", raising=False)
    assert photos.from_env() is None
    resp = app.post_photo(None)
    assert resp["statusCode"] == 503 and "Photos" in json.loads(resp["body"])["error"]
