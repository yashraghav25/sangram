import json
from dataclasses import replace
from datetime import datetime, timedelta
from decimal import Decimal
from zoneinfo import ZoneInfo

from cases import app as cases_api
from chain import app as chain
from common import cases
from common import city as cities
from common.responders import Responder

IST = ZoneInfo("Asia/Kolkata")
NIGHT = datetime(2026, 12, 17, 23, 30, tzinfo=IST)
CITY = cities.load("delhi")
CASE = {
    "case_id": "h1-1",
    "hotspot_id": "h1",
    "lat": 28.6608,
    "lon": 77.2269,
    "people": 2,
    "flags": ["no_blanket"],
    "landmark": "Old Delhi station gate 1",
    "reported_at": NIGHT.isoformat(),
}
SHELTER = {
    "ns_code": "011",
    "name": "Fatehpuri Old Delhi Railway Station",
    "free_beds_last_night": Decimal(20),
    "contacts": [{"role": "Agency", "organisation": "SPYM", "person": "Sh. A", "phone": "9000000001"}],
}
VOLUNTEER = Responder(
    id="volunteer#v1",
    tier="volunteer",
    name="Gurudwara seva",
    phone="9000000002",
    lat=28.661,
    lon=77.227,
    radius_m=2000,
    hours_start="20:00",
    hours_end="06:00",
)


class FakeCaseStore(cases.CaseStore):
    def __init__(self):
        self.city_id = "delhi"
        self.items: dict[str, dict] = {}
        self.sent: list[dict] = []
        self.resumed: list[tuple] = []
        self.live_tokens: set[str] = set()

    def get(self, case_id):
        return json.loads(json.dumps(self.items.get(case_id), default=str)) if case_id in self.items else None

    def create(self, case, tiers, now):
        self.items.setdefault(
            case["case_id"],
            case
            | {
                "status": "open",
                "offers": {},
                "timeline": [{"at": now.isoformat(), "event": "opened"}],
                "tiers": [
                    {
                        "name": t["name"],
                        "wait_seconds": t["wait_seconds"],
                        "responders": [r.to_dict() for r in t["responders"]],
                    }
                    for t in tiers
                ],
            },
        )

    def record_offer(self, case_id, tier_index, token, now):
        item = self.items[case_id]
        codes = {r["id"]: f"code-{r['id']}" for r in item["tiers"][tier_index]["responders"]}
        for rid, code in codes.items():
            item["offers"][rid] = {"code_hash": cases.code_hash(code), "tier": tier_index}
        item["offer_token"] = token
        item["current_tier"] = tier_index
        item["timeline"].append({"at": now.isoformat(), "event": f"offered to {item['tiers'][tier_index]['name']}"})
        self.live_tokens.add(token)
        return codes

    def set_outcome_token(self, case_id, token):
        self.items[case_id]["outcome_token"] = token
        self.live_tokens.add(token)

    def transition(self, case_id, from_status, to_status, now, event, **fields):
        item = self.items[case_id]
        if item["status"] != from_status:
            return False
        item.update(fields, status=to_status)
        item["timeline"].append({"at": now.isoformat(), "event": event})
        return True

    def mark_rechecked(self, case_id, now):
        item = self.items[case_id]
        if item["status"] != "open":
            return False
        item["recheck_due"] = True
        item["timeline"].append({"at": now.isoformat(), "event": cases.RECHECK_EVENT})
        return True

    def all_cases(self):
        return [self.get(case_id) for case_id in self.items]

    def outbox(self, case_id, to, kind, en, hi, now, **extra):
        to = to.to_dict() if isinstance(to, Responder) else to
        self.sent.append({"case_id": case_id, "to": to, "kind": kind, "en": en, "hi": hi} | extra)

    def recent_outbox(self, limit=50):
        return self.sent[-limit:]

    def resume(self, token, output):
        if token not in self.live_tokens:
            return False
        self.live_tokens.discard(token)
        self.resumed.append((token, output))
        return True


def planned(store, volunteers=(VOLUNTEER,)):
    return chain.plan({"case": CASE}, store, CITY, NIGHT, [SHELTER], list(volunteers))


def claim(store, rid, code):
    event = {"pathParameters": {"case_id": "h1-1"}, "body": json.dumps({"responder_id": rid, "code": code})}
    return cases_api.claim(event, store, [SHELTER], CITY, NIGHT)


def test_plan_orders_caretaker_volunteer_then_vans():
    store = FakeCaseStore()
    out = planned(store)
    assert [t["name"] for t in out["tiers"]] == ["caretaker", "volunteer", "rescue_team"]
    assert out["recheck_seconds"] == 20 * 60
    first = store.items["h1-1"]["tiers"][0]["responders"]
    assert first[0]["id"] == "caretaker#011#Agency"


def test_offer_writes_outbox_with_claim_code_and_nothing_is_sent():
    store = FakeCaseStore()
    planned(store)
    chain.offer({"case_id": "h1-1", "tier_index": 0, "token": "t0"}, store, NIGHT)
    assert len(store.sent) == 1
    msg = store.sent[0]
    assert msg["kind"] == "offer"
    assert msg["to"]["channel"] == "outbox"
    assert msg["claim"]["code"] in msg["en"]
    assert "Old Delhi station gate 1" in msg["en"] and "संग्राम" in msg["hi"]


def test_claim_with_right_code_resumes_workflow_once():
    store = FakeCaseStore()
    planned(store)
    chain.offer({"case_id": "h1-1", "tier_index": 0, "token": "t0"}, store, NIGHT)
    rid = "caretaker#011#Agency"
    resp = claim(store, rid, f"code-{rid}")
    assert resp["statusCode"] == 200
    body = json.loads(resp["body"])
    assert body["status"] == "claimed" and body["shelters"][0]["ns_code"] == "011"
    assert store.resumed == [("t0", {"claimed_by": rid})]


def test_wrong_code_or_second_claimer_is_refused():
    store = FakeCaseStore()
    planned(store)
    chain.offer({"case_id": "h1-1", "tier_index": 0, "token": "t0"}, store, NIGHT)
    chain.offer({"case_id": "h1-1", "tier_index": 1, "token": "t1"}, store, NIGHT)
    assert claim(store, "volunteer#v1", "guess")["statusCode"] == 403
    assert claim(store, "volunteer#v1", "code-volunteer#v1")["statusCode"] == 200
    assert claim(store, "caretaker#011#Agency", "code-caretaker#011#Agency")["statusCode"] == 409


def test_late_offer_step_resumes_itself_when_already_claimed():
    store = FakeCaseStore()
    planned(store)
    chain.offer({"case_id": "h1-1", "tier_index": 0, "token": "t0"}, store, NIGHT)
    claim(store, "caretaker#011#Agency", "code-caretaker#011#Agency")
    store.live_tokens.add("t1")
    out = chain.offer({"case_id": "h1-1", "tier_index": 1, "token": "t1"}, store, NIGHT)
    assert out == {"skipped": "claimed"}
    assert store.resumed[-1][0] == "t1"


def test_outcome_only_from_claimer_and_closes_case():
    store = FakeCaseStore()
    planned(store)
    chain.offer({"case_id": "h1-1", "tier_index": 0, "token": "t0"}, store, NIGHT)
    rid = "caretaker#011#Agency"
    claim(store, rid, f"code-{rid}")
    chain.await_outcome({"case_id": "h1-1", "token": "t-out"}, store)

    def post(body):
        event = {"pathParameters": {"case_id": "h1-1"}, "body": json.dumps(body)}
        return cases_api.outcome(event, store, NIGHT + timedelta(minutes=30))

    assert post({"responder_id": rid, "code": f"code-{rid}", "outcome": "teleported"})["statusCode"] == 400
    assert post({"responder_id": rid, "code": "nope", "outcome": "taken_to_shelter"})["statusCode"] == 403
    assert post({"responder_id": rid, "code": f"code-{rid}", "outcome": "taken_to_shelter"})["statusCode"] == 200
    assert store.items["h1-1"]["status"] == "closed"
    assert store.resumed[-1] == ("t-out", {"outcome": "taken_to_shelter"})


def test_recheck_only_while_open_and_unanswered_goes_to_municipal_outbox():
    store = FakeCaseStore()
    planned(store)
    chain.recheck({"case_id": "h1-1"}, store, NIGHT)
    assert store.sent[-1]["kind"] == "recheck"
    chain.unanswered({"case_id": "h1-1"}, store, CITY, NIGHT)
    assert store.items["h1-1"]["status"] == "unanswered"
    assert store.sent[-1]["to"]["tier"] == "municipal"
    assert chain.recheck({"case_id": "h1-1"}, store, NIGHT) == {"skipped": "unanswered"}


def test_close_without_update_marks_no_update():
    store = FakeCaseStore()
    planned(store)
    store.items["h1-1"]["status"] = "claimed"
    chain.close({"case_id": "h1-1", "outcome": {"outcome": "no_update"}}, store, NIGHT)
    assert store.items["h1-1"]["outcome"] == "no_update"


def test_city_without_vans_gets_gap_letter_for_reporter():
    store = FakeCaseStore()
    lucknow = cities.load("lucknow")
    store.create(CASE | {"lat": 26.85, "lon": 80.95}, [], NIGHT)
    stats = {
        "hotspots": 3,
        "recurring_hotspots": 1,
        "reports": 7,
        "people_estimate": 5,
        "nights": 2,
        "coldest_min_c": None,
    }
    chain.unanswered({"case_id": "h1-1"}, store, lucknow, NIGHT, stats)
    kinds = [m["kind"] for m in store.sent]
    assert kinds == ["unanswered", "gap_letter"]
    assert store.sent[-1]["letter"]["addressee"] == "Lucknow Municipal Corporation"
    assert store.sent[-1]["hi"] == "इस सर्दी शहर में खुले में सो रहे बेघर लोगों के लिए आश्रय का अनुरोध"
    assert f"विषय: {store.sent[-1]['hi']}" in store.sent[-1]["letter"]["body_hi"]


def test_delhi_has_vans_so_no_gap_letter():
    store = FakeCaseStore()
    planned(store)
    chain.unanswered({"case_id": "h1-1"}, store, CITY, NIGHT, {"hotspots": 1})
    assert [m["kind"] for m in store.sent] == ["unanswered"]


def status(store, case_id="h1-1"):
    resp = cases_api.case_status({"pathParameters": {"case_id": case_id}}, store)
    return resp["statusCode"], json.loads(resp["body"])


def view(store, rid, code):
    event = {"pathParameters": {"case_id": "h1-1"}, "body": json.dumps({"responder_id": rid, "code": code})}
    return cases_api.view_case(event, store, [SHELTER], CITY)


def test_public_status_says_which_kind_of_responder_but_not_who():
    store = FakeCaseStore()
    planned(store)
    chain.offer({"case_id": "h1-1", "tier_index": 0, "token": "t0"}, store, NIGHT)
    claim(store, "caretaker#011#Agency", "code-caretaker#011#Agency")
    code, body = status(store)
    assert code == 200
    assert body["status"] == "claimed" and body["current_tier"] == "caretaker"
    assert [e["event"] for e in body["timeline"]] == [
        "Report received",
        "Asked the nearest shelters to help",
        "A shelter caretaker is on the way",
    ]
    assert body["updated_at"] == body["timeline"][-1]["at"]
    raw = json.dumps(body)
    for secret in ("caretaker#011", "Sh. A", "9000000001", "28.66", "77.22", "Old Delhi station", "code-"):
        assert secret not in raw


def test_public_status_for_volunteer_claim_and_outcome():
    store = FakeCaseStore()
    planned(store)
    chain.offer({"case_id": "h1-1", "tier_index": 1, "token": "t1"}, store, NIGHT)
    claim(store, "volunteer#v1", "code-volunteer#v1")
    event = {
        "pathParameters": {"case_id": "h1-1"},
        "body": json.dumps(
            {"responder_id": "volunteer#v1", "code": "code-volunteer#v1", "outcome": "taken_to_shelter"}
        ),
    }
    cases_api.outcome(event, store, NIGHT + timedelta(minutes=30))
    _, body = status(store)
    assert body["outcome"] == "taken_to_shelter"
    assert body["timeline"][-2:] == [
        {"at": NIGHT.isoformat(), "event": "A volunteer is on the way"},
        {"at": (NIGHT + timedelta(minutes=30)).isoformat(), "event": "They were taken to a shelter"},
    ]


def test_public_status_hides_no_update_outcome_and_reports_handover():
    store = FakeCaseStore()
    planned(store)
    store.items["h1-1"]["status"] = "claimed"
    chain.close({"case_id": "h1-1", "outcome": {"outcome": "no_update"}}, store, NIGHT)
    _, body = status(store)
    assert body["outcome"] is None
    assert body["timeline"][-1]["event"] == "The case was closed"

    other = FakeCaseStore()
    planned(other)
    chain.unanswered({"case_id": "h1-1"}, other, CITY, NIGHT)
    _, body = status(other)
    assert body["status"] == "unanswered"
    assert "municipal body" in body["timeline"][-1]["event"]


def test_recheck_marks_open_case_recheck_due():
    store = FakeCaseStore()
    planned(store)
    assert status(store)[1]["recheck_due"] is False
    chain.recheck({"case_id": "h1-1"}, store, NIGHT + timedelta(minutes=20))
    _, body = status(store)
    assert body["recheck_due"] is True
    assert body["timeline"][-1]["event"] == "Asked the reporter whether they are still there"


def test_recheck_after_claim_leaves_recheck_due_unset():
    store = FakeCaseStore()
    planned(store)
    chain.offer({"case_id": "h1-1", "tier_index": 0, "token": "t0"}, store, NIGHT)
    claim(store, "caretaker#011#Agency", "code-caretaker#011#Agency")
    assert chain.recheck({"case_id": "h1-1"}, store, NIGHT) == {"skipped": "claimed"}
    assert status(store)[1]["recheck_due"] is False


def test_status_of_unknown_case_is_404():
    assert status(FakeCaseStore(), "nope")[0] == 404


def test_view_needs_the_offered_code_and_changes_nothing():
    store = FakeCaseStore()
    planned(store)
    chain.offer({"case_id": "h1-1", "tier_index": 0, "token": "t0"}, store, NIGHT)
    rid = "caretaker#011#Agency"
    assert view(store, rid, "guess")["statusCode"] == 403
    assert view(store, "volunteer#v1", "code-volunteer#v1")["statusCode"] == 403
    resp = view(store, rid, f"code-{rid}")
    assert resp["statusCode"] == 200
    body = json.loads(resp["body"])
    assert body["status"] == "open" and body["claimed_by"] is None and body["you_claimed"] is False
    assert body["landmark"] == "Old Delhi station gate 1" and body["shelters"][0]["ns_code"] == "011"
    assert store.items["h1-1"]["status"] == "open" and store.resumed == []


def test_claim_and_view_say_whether_you_claimed():
    store = FakeCaseStore()
    planned(store)
    chain.offer({"case_id": "h1-1", "tier_index": 0, "token": "t0"}, store, NIGHT)
    chain.offer({"case_id": "h1-1", "tier_index": 1, "token": "t1"}, store, NIGHT)
    assert json.loads(claim(store, "volunteer#v1", "code-volunteer#v1")["body"])["you_claimed"] is True
    assert json.loads(view(store, "volunteer#v1", "code-volunteer#v1")["body"])["you_claimed"] is True
    other = json.loads(view(store, "caretaker#011#Agency", "code-caretaker#011#Agency")["body"])
    assert other["claimed_by"] == "volunteer#v1" and other["you_claimed"] is False


def test_operator_case_list_is_recent_newest_first_with_claimer_name():
    store = FakeCaseStore()
    planned(store)
    chain.offer({"case_id": "h1-1", "tier_index": 1, "token": "t1"}, store, NIGHT)
    claim(store, "volunteer#v1", "code-volunteer#v1")
    newer = CASE | {"case_id": "h2-2", "hotspot_id": "h2", "reported_at": (NIGHT + timedelta(hours=1)).isoformat()}
    old = CASE | {"case_id": "h3-3", "hotspot_id": "h3", "reported_at": (NIGHT - timedelta(hours=49)).isoformat()}
    chain.plan({"case": newer}, store, CITY, NIGHT, [SHELTER], [VOLUNTEER])
    chain.plan({"case": old}, store, CITY, NIGHT, [SHELTER], [VOLUNTEER])

    resp = cases_api.list_cases(store, NIGHT + timedelta(hours=2))
    listed = json.loads(resp["body"])["cases"]
    assert [c["case_id"] for c in listed] == ["h2-2", "h1-1"]
    first, claimed = listed
    assert first["claimed_by"] is None and first["claimed_by_name"] is None and first["current_tier"] is None
    assert claimed["claimed_by"] == "volunteer#v1" and claimed["claimed_by_name"] == "Gurudwara seva"
    assert claimed["current_tier"] == "volunteer" and claimed["lat"] == 28.6608 and claimed["people"] == 2
    assert "offers" not in claimed and "tiers" not in claimed


def test_responders_with_coordinates_are_stored_without_floats():
    team = Responder(id="rescue_team#cluster-3", tier="rescue_team", name="Van", lat=28.66, lon=77.22, radius_m=2500)
    stored = cases.to_dynamo({"responders": [team.to_dict()], "nested": {"x": 1.5}})

    def floats(v):
        if isinstance(v, float):
            return True
        if isinstance(v, dict):
            return any(floats(x) for x in v.values())
        if isinstance(v, list):
            return any(floats(x) for x in v)
        return False

    assert not floats(stored)
    assert stored["responders"][0]["lat"] == Decimal("28.66")


class FakeAlerts:
    def __init__(self, ok=True):
        self.ok = ok
        self.published: list[tuple[str, str]] = []

    def publish(self, volunteer_id, message):
        self.published.append((volunteer_id, message))
        return self.ok


EMAIL_VOLUNTEER = replace(VOLUNTEER, id="sub-1/b+c", channel="email")


def test_woman_or_children_case_is_never_offered_to_volunteers():
    for flag in ("woman", "children"):
        store = FakeCaseStore()
        out = chain.plan({"case": CASE | {"flags": [flag]}}, store, CITY, NIGHT, [SHELTER], [VOLUNTEER])
        assert [t["name"] for t in out["tiers"]] == ["rescue_team"]
        assert "volunteer#v1" not in json.dumps(store.items["h1-1"]["tiers"])


def test_offer_emails_volunteers_with_email_on_and_records_it_as_sent(monkeypatch):
    monkeypatch.setenv("WEB_URL", "https://sangram.example/")
    store, alerts = FakeCaseStore(), FakeAlerts()
    planned(store, [EMAIL_VOLUNTEER])
    chain.offer({"case_id": "h1-1", "tier_index": 1, "token": "t1"}, store, NIGHT, alerts)
    [(volunteer_id, message)] = alerts.published
    assert volunteer_id == "sub-1/b+c"
    assert "https://sangram.example/case/h1-1#r=sub-1%2Fb%2Bc&c=code-sub-1%2Fb%2Bc" in message
    assert "Old Delhi station gate 1" in message and "संग्राम" in message
    assert store.sent[-1]["status"] == "sent" and store.sent[-1]["to"]["channel"] == "email"


def test_failed_email_is_recorded_as_failed():
    store = FakeCaseStore()
    planned(store, [EMAIL_VOLUNTEER])
    chain.offer({"case_id": "h1-1", "tier_index": 1, "token": "t1"}, store, NIGHT, FakeAlerts(ok=False))
    assert store.sent[-1]["status"] == "failed"


def test_public_contacts_and_sms_volunteers_are_never_emailed():
    store, alerts = FakeCaseStore(), FakeAlerts()
    planned(store, [VOLUNTEER])
    for i in range(3):
        chain.offer({"case_id": "h1-1", "tier_index": i, "token": f"t{i}"}, store, NIGHT, alerts)
    assert alerts.published == []
    assert all("status" not in m for m in store.sent)


def test_outbox_status_defaults_and_email_override():
    class Table:
        def put_item(self, Item):
            self.item = Item

    store = cases.CaseStore.__new__(cases.CaseStore)
    store.pk, store.table = "CITY#delhi", Table()
    store.outbox("h1-1", {"id": "c", "tier": "caretaker", "name": "c", "channel": "outbox"}, "offer", "en", "hi", NIGHT)
    assert store.table.item["status"] == "not_sent"
    store.outbox("h1-1", EMAIL_VOLUNTEER, "offer", "en", "hi", NIGHT, status="sent")
    assert store.table.item["status"] == "sent"


class FakeVolunteers:
    def __init__(self):
        self.counted: list[str] = []

    def count_case(self, sub):
        self.counted.append(sub)


def test_claim_counts_cases_taken_for_volunteers_only_once():
    store, volunteers = FakeCaseStore(), FakeVolunteers()
    planned(store)
    chain.offer({"case_id": "h1-1", "tier_index": 0, "token": "t0"}, store, NIGHT)
    chain.offer({"case_id": "h1-1", "tier_index": 1, "token": "t1"}, store, NIGHT)
    event = {
        "pathParameters": {"case_id": "h1-1"},
        "body": json.dumps({"responder_id": "volunteer#v1", "code": "code-volunteer#v1"}),
    }
    assert cases_api.claim(event, store, [SHELTER], CITY, NIGHT, volunteers=volunteers)["statusCode"] == 200
    assert cases_api.claim(event, store, [SHELTER], CITY, NIGHT, volunteers=volunteers)["statusCode"] == 200
    assert volunteers.counted == ["volunteer#v1"]


def test_caretaker_claim_is_not_counted():
    store, volunteers = FakeCaseStore(), FakeVolunteers()
    planned(store)
    chain.offer({"case_id": "h1-1", "tier_index": 0, "token": "t0"}, store, NIGHT)
    rid = "caretaker#011#Agency"
    event = {"pathParameters": {"case_id": "h1-1"}, "body": json.dumps({"responder_id": rid, "code": f"code-{rid}"})}
    cases_api.claim(event, store, [SHELTER], CITY, NIGHT, volunteers=volunteers)
    assert volunteers.counted == []


class FakePhotos:
    def __init__(self, blurred=()):
        self.blurred = set(blurred)

    def blurred_url(self, photo_id):
        return f"https://photos.example/{photo_id}?signed" if photo_id in self.blurred else None


PHOTO_ID = "0123456789abcdef0123456789abcdef"


def photo_case(store):
    chain.plan({"case": CASE | {"photo_id": PHOTO_ID}}, store, CITY, NIGHT, [SHELTER], [VOLUNTEER])
    chain.offer({"case_id": "h1-1", "tier_index": 0, "token": "t0"}, store, NIGHT)
    chain.offer({"case_id": "h1-1", "tier_index": 1, "token": "t1"}, store, NIGHT)


def creds(rid):
    return {"pathParameters": {"case_id": "h1-1"}, "body": json.dumps({"responder_id": rid, "code": f"code-{rid}"})}


def test_only_the_responder_who_claimed_gets_the_photo():
    store, blurred = FakeCaseStore(), FakePhotos({PHOTO_ID})
    photo_case(store)
    caretaker, volunteer = "caretaker#011#Agency", "volunteer#v1"
    before = json.loads(cases_api.view_case(creds(caretaker), store, [SHELTER], CITY, blurred)["body"])
    assert before["photo_url"] is None

    claimed = json.loads(cases_api.claim(creds(caretaker), store, [SHELTER], CITY, NIGHT, blurred)["body"])
    assert claimed["photo_url"] == f"https://photos.example/{PHOTO_ID}?signed"
    mine = json.loads(cases_api.view_case(creds(caretaker), store, [SHELTER], CITY, blurred)["body"])
    assert mine["you_claimed"] is True and mine["photo_url"] == claimed["photo_url"]

    other = json.loads(cases_api.view_case(creds(volunteer), store, [SHELTER], CITY, blurred)["body"])
    assert other["you_claimed"] is False and other["photo_url"] is None
    refused = cases_api.claim(creds(volunteer), store, [SHELTER], CITY, NIGHT, blurred)
    assert refused["statusCode"] == 409 and "photo" not in refused["body"]

    public = json.dumps(status(store)[1])
    listed = cases_api.list_cases(store, NIGHT)["body"]
    for text in (public, listed, json.dumps(store.sent, ensure_ascii=False)):
        assert PHOTO_ID not in text and "photo" not in text


def test_photo_still_being_blurred_or_absent_is_null():
    store = FakeCaseStore()
    photo_case(store)
    rid = "caretaker#011#Agency"
    assert (
        json.loads(cases_api.claim(creds(rid), store, [SHELTER], CITY, NIGHT, FakePhotos())["body"])["photo_url"]
        is None
    )
    assert json.loads(view(store, rid, f"code-{rid}")["body"])["photo_url"] is None


def test_hindi_description_translates_flags():
    en, hi = cases.describe(CASE | {"flags": ["unresponsive", "woman", "children", "elderly", "injured", "no_blanket"]})
    assert "(unresponsive, woman, children, elderly, injured, no_blanket)" in en
    assert "(जवाब नहीं दे रहे, महिला, साथ में बच्चे, बुज़ुर्ग, चोट लगी है, कंबल नहीं है)" in hi
    assert not any(code in hi for code in ("unresponsive", "woman", "no_blanket"))
