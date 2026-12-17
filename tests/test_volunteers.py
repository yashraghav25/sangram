import base64
import json
from datetime import datetime
from zoneinfo import ZoneInfo

import pytest

from common import city as cities
from common import volunteers
from common.responders import Responder
from volunteers import app

IST = ZoneInfo("Asia/Kolkata")
NIGHT = datetime(2026, 12, 17, 23, 30, tzinfo=IST)
DAY = datetime(2026, 12, 17, 15, 0, tzinfo=IST)
CITY = cities.load("delhi")
OLD_DELHI_STATION = (28.6608, 77.2269)

PROFILE = {
    "name": "Gurudwara Sis Ganj Sahib seva",
    "org_type": "gurudwara",
    "org": "Gurudwara Sis Ganj Sahib",
    "area": {"lat": 28.6562, "lon": 77.2321, "radius_m": 2000},
    "hours": {"start": "21:00", "end": "05:00"},
    "can_offer": ["food", "blankets"],
    "languages": ["pa", "hi"],
}
VERIFIED = {"sub": "user-1", "phone_number": "+919800000001", "phone_number_verified": "true"}
UNVERIFIED = {"sub": "user-2", "phone_number": "+919800000002", "phone_number_verified": "false"}


class FakeStore:
    def __init__(self):
        self.city_id = "delhi"
        self.items: dict[str, dict] = {}

    def get(self, sub):
        return self.items.get(sub)

    def put(self, item):
        self.items[item["id"]] = item

    def delete(self, sub):
        self.items.pop(sub, None)

    def all_items(self):
        return list(self.items.values())

    def approved_volunteers(self):
        return [app.item_to_responder(i) for i in self.items.values() if app.is_approved(i)]

    def set_approval(self, sub, partner, via, now):
        if sub not in self.items:
            return False
        self.items[sub] |= {"approved_by": partner, "approved_via": via, "approved_at": now.isoformat()}
        return True

    def clear_approval(self, sub):
        for k in app.APPROVAL_FIELDS:
            self.items.get(sub, {}).pop(k, None)


def event(route, claims, body=None):
    e = {"routeKey": route, "requestContext": {"authorizer": {"jwt": {"claims": claims}}}}
    if body is not None:
        e["body"] = json.dumps(body)
    return e


def put(store, body, claims=VERIFIED, now=NIGHT):
    return app.put_profile(event("PUT /volunteers/me", claims, body), claims, store, CITY, now)


def volunteer(id, lat, lon, radius_m, start="00:00", end="00:00"):
    return Responder(
        id=id, tier="volunteer", name=id, lat=lat, lon=lon, radius_m=radius_m, hours_start=start, hours_end=end
    )


def test_put_then_get_then_delete():
    store = FakeStore()
    created = put(store, PROFILE)
    assert created["statusCode"] == 200
    got = json.loads(app.get_profile(VERIFIED, store)["body"])
    assert got["name"] == PROFILE["name"]
    assert got["can_offer"] == ["blankets", "food"]
    assert store.items["user-1"]["sk"] == "VOLUNTEER#user-1"

    assert app.delete_profile(VERIFIED, store)["statusCode"] == 204
    assert app.get_profile(VERIFIED, store)["statusCode"] == 404


def test_put_again_replaces_own_profile_only():
    store = FakeStore()
    put(store, PROFILE)
    put(store, PROFILE, UNVERIFIED)
    put(store, {**PROFILE, "name": "Night seva"})
    assert len(store.items) == 2
    assert store.items["user-1"]["name"] == "Night seva"
    assert store.items["user-2"]["name"] == PROFILE["name"]


def test_verified_phone_gets_sms():
    store = FakeStore()
    body = json.loads(put(store, PROFILE)["body"])
    assert body["sms_alerts"] is True
    assert body["phone"] == "+919800000001"
    assert app.item_to_responder(store.items["user-1"]).channel == "sms"


@pytest.mark.parametrize("claims", [UNVERIFIED, {"sub": "user-3", "phone_number": "+919800000003"}])
def test_unverified_phone_goes_to_outbox(claims):
    responder = volunteers.to_responder(volunteers.parse_profile(PROFILE, CITY), claims)
    assert responder.channel == "outbox"
    assert responder.phone is None


def test_boolean_verified_claim_is_accepted():
    claims = {**VERIFIED, "phone_number_verified": True}
    assert volunteers.to_responder(volunteers.parse_profile(PROFILE, CITY), claims).channel == "sms"


@pytest.mark.parametrize("field", ["phone", "id", "sub"])
def test_identity_fields_in_body_are_rejected(field):
    resp = put(FakeStore(), {**PROFILE, field: "+919999999999"})
    assert resp["statusCode"] == 400
    assert field in json.loads(resp["body"])["error"]


def test_rejects_area_outside_city():
    resp = put(FakeStore(), {**PROFILE, "area": {"lat": 19.07, "lon": 72.87, "radius_m": 1000}})
    assert resp["statusCode"] == 400
    assert "outside Delhi" in json.loads(resp["body"])["error"]


@pytest.mark.parametrize(
    "change",
    [
        {"name": "  "},
        {"name": "x" * 101},
        {"org_type": "company"},
        {"org": 5},
        {"area": {"lat": 28.65, "lon": 77.23}},
        {"area": {"lat": "28.65", "lon": 77.23, "radius_m": 500}},
        {"area": {"lat": float("nan"), "lon": 77.23, "radius_m": 500}},
        {"area": {"lat": 28.65, "lon": 77.23, "radius_m": 99}},
        {"area": {"lat": 28.65, "lon": 77.23, "radius_m": 5001}},
        {"area": {"lat": 28.65, "lon": 77.23, "radius_m": 500.5}},
        {"area": {"lat": 28.65, "lon": 77.23, "radius_m": True}},
        {"hours": {"start": "21:00"}},
        {"hours": {"start": "9:00", "end": "17:00"}},
        {"hours": {"start": "21:00", "end": "24:00"}},
        {"can_offer": ["money"]},
        {"can_offer": "blankets"},
        {"languages": ["fr"]},
    ],
)
def test_rejects_bad_profile(change):
    with pytest.raises(volunteers.InvalidProfile):
        volunteers.parse_profile({**PROFILE, **change}, CITY)


def test_org_and_lists_are_optional():
    body = {k: v for k, v in PROFILE.items() if k not in ("org", "can_offer", "languages")}
    profile = volunteers.parse_profile(body, CITY)
    assert (profile.org, profile.can_offer, profile.languages) == ("", (), ())


def test_accepts_base64_body_from_api_gateway():
    e = event("PUT /volunteers/me", VERIFIED)
    e |= {"body": base64.b64encode(json.dumps(PROFILE).encode()).decode(), "isBase64Encoded": True}
    assert app.put_profile(e, VERIFIED, FakeStore(), CITY, NIGHT)["statusCode"] == 200


@pytest.mark.parametrize("raw", ["name=x", "[]"])
def test_rejects_non_object_body(raw):
    e = event("PUT /volunteers/me", VERIFIED) | {"body": raw}
    assert app.put_profile(e, VERIFIED, FakeStore(), CITY, NIGHT)["statusCode"] == 400


def test_handler_needs_signed_in_user():
    assert app.handler({"routeKey": "GET /volunteers/me"}, None)["statusCode"] == 401


def test_claims_come_from_jwt_authorizer():
    assert app.claims_of(event("GET /volunteers/me", VERIFIED)) == VERIFIED
    assert app.claims_of(event("GET /volunteers/me", {})) is None


def test_covering_orders_nearest_first_and_skips_out_of_range():
    lat, lon = OLD_DELHI_STATION
    near = volunteer("near", 28.6610, 77.2270, 500)
    far = volunteer("far", 28.6700, 77.2269, 2000)
    out_of_range = volunteer("out", 28.6800, 77.2269, 1000)
    caretaker = Responder(id="c", tier="caretaker", name="c", lat=lat, lon=lon, radius_m=5000)
    found = volunteers.covering([far, out_of_range, caretaker, near], lat, lon, NIGHT)
    assert [r.id for r in found] == ["near", "far"]


def test_covering_respects_hours_including_overnight():
    lat, lon = OLD_DELHI_STATION
    evening = volunteer("evening", lat, lon, 500, "18:00", "22:00")
    overnight = volunteer("overnight", lat, lon, 500, "22:00", "02:00")
    late = NIGHT.replace(hour=1, minute=15)
    assert [r.id for r in volunteers.covering([evening, overnight], lat, lon, NIGHT)] == ["overnight"]
    assert [r.id for r in volunteers.covering([evening, overnight], lat, lon, late)] == ["overnight"]
    assert volunteers.covering([evening, overnight], lat, lon, DAY) == []


def test_stored_volunteers_feed_covering():
    store = FakeStore()
    put(store, PROFILE)
    put(store, {**PROFILE, "hours": {"start": "06:00", "end": "10:00"}}, UNVERIFIED)
    store.set_approval("user-1", "Partner NGO", "op", NIGHT)
    store.set_approval("user-2", "Partner NGO", "op", NIGHT)
    found = volunteers.covering(store.approved_volunteers(), *OLD_DELHI_STATION, NIGHT)
    assert [(r.id, r.tier, r.phone) for r in found] == [("user-1", "volunteer", "+919800000001")]


OPERATOR = {"sub": "op-1", "email": "operator@example.org", "cognito:groups": "[operators]"}


def operator(route, volunteer_id, body=None, claims=OPERATOR):
    e = event(route, claims) | {"pathParameters": {"volunteer_id": volunteer_id}}
    if body is not None:
        e["body"] = json.dumps(body)
    return e


def test_unapproved_volunteer_is_never_offered_a_case():
    store = FakeStore()
    put(store, PROFILE)
    assert store.approved_volunteers() == []
    assert json.loads(app.get_profile(VERIFIED, store)["body"])["approved"] is False


def test_volunteer_cannot_approve_themselves():
    for field in ("approved_by", "approved_at"):
        assert put(FakeStore(), {**PROFILE, field: "Me"})["statusCode"] == 400


def test_operator_approval_then_revoke():
    store = FakeStore()
    put(store, PROFILE)
    resp = app.approve(
        operator("POST /volunteers/{volunteer_id}/approval", "user-1", {"partner": "  Partner  NGO "}), store, NIGHT
    )
    assert resp["statusCode"] == 200
    assert json.loads(resp["body"])["approved_by"] == "Partner NGO"
    assert store.items["user-1"]["approved_via"] == "operator@example.org"
    assert [r.id for r in store.approved_volunteers()] == ["user-1"]
    assert app.revoke(operator("DELETE /volunteers/{volunteer_id}/approval", "user-1"), store)["statusCode"] == 204
    assert store.approved_volunteers() == []


def test_editing_own_profile_keeps_approval():
    store = FakeStore()
    put(store, PROFILE)
    store.set_approval("user-1", "Partner NGO", "op", NIGHT)
    put(store, {**PROFILE, "name": "Night seva"})
    assert store.items["user-1"]["approved_by"] == "Partner NGO"


@pytest.mark.parametrize("body", [{}, {"partner": ""}, {"partner": "x" * 101}, {"partner": 5}])
def test_approval_needs_a_partner_name(body):
    store = FakeStore()
    put(store, PROFILE)
    assert (
        app.approve(operator("POST /volunteers/{volunteer_id}/approval", "user-1", body), store, NIGHT)["statusCode"]
        == 400
    )


def test_approving_unknown_volunteer_is_404():
    event = operator("POST /volunteers/{volunteer_id}/approval", "nobody", {"partner": "Partner NGO"})
    assert app.approve(event, FakeStore(), NIGHT)["statusCode"] == 404


def test_approval_without_email_claim_records_operator_sub():
    store = FakeStore()
    put(store, PROFILE)
    claims = {"sub": "op-2", "cognito:groups": "[operators]"}
    app.approve(
        operator("POST /volunteers/{volunteer_id}/approval", "user-1", {"partner": "NGO"}, claims), store, NIGHT
    )
    assert store.items["user-1"]["approved_via"] == "op-2"


@pytest.mark.parametrize(
    "route",
    ["GET /volunteers", "POST /volunteers/{volunteer_id}/approval", "DELETE /volunteers/{volunteer_id}/approval"],
)
def test_operator_routes_refuse_volunteers(route):
    assert app.handler(operator(route, "user-1", claims=VERIFIED), None)["statusCode"] == 403
    assert app.handler(operator(route, "user-1", claims={}), None)["statusCode"] == 401
