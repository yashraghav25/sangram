import json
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
                "timeline": [],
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
        item["timeline"].append(event)
        return True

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


def test_delhi_has_vans_so_no_gap_letter():
    store = FakeCaseStore()
    planned(store)
    chain.unanswered({"case_id": "h1-1"}, store, CITY, NIGHT, {"hotspots": 1})
    assert [m["kind"] for m in store.sent] == ["unanswered"]
