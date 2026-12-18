import base64
import json
from datetime import datetime
from zoneinfo import ZoneInfo

import pytest

from common import city as cities
from common import email_alerts, volunteers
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
VERIFIED = {
    "sub": "user-1",
    "phone_number": "+919800000001",
    "phone_number_verified": "true",
    "email": "seva@example.org",
    "email_verified": "true",
}
UNVERIFIED = {"sub": "user-2", "phone_number": "+919800000002", "phone_number_verified": "false"}


class FakeStore:
    def __init__(self):
        self.city_id = "delhi"
        self.items: dict[str, dict] = {}
        self.kept: dict[str, dict] = {}

    def get(self, sub):
        return dict(self.items[sub]) if sub in self.items else None

    def put(self, item):
        self.items[item["id"]] = item

    def delete(self, sub):
        self.items.pop(sub, None)

    def all_items(self):
        return list(self.items.values())

    def active_volunteers(self, alerts=None):
        return app.Store.active_volunteers(self, alerts)

    def set_block(self, sub, by, reason, now):
        if sub not in self.items:
            return False
        self.items[sub] |= {"blocked_by": by, "blocked_at": now.isoformat(), "block_reason": reason}
        return True

    def clear_block(self, sub):
        for k in ("blocked_by", "blocked_at", "block_reason"):
            self.items.get(sub, {}).pop(k, None)
        self.kept.pop(sub, None)

    def keep_block(self, item):
        self.kept[item["id"]] = {k: item[k] for k in app.BLOCK_FIELDS if k in item}

    def kept_block(self, sub):
        return self.kept.get(sub)

    def set_email_state(self, sub, state):
        if state == "off":
            for k in app.EMAIL_FIELDS:
                self.items[sub].pop(k, None)
        else:
            self.items[sub]["email_alerts"] = state

    def count_case(self, sub):
        if sub in self.items:
            self.items[sub]["cases_taken"] = self.items[sub].get("cases_taken", 0) + 1


class FakeSns:
    class exceptions:
        class NotFoundException(Exception):
            pass

    def __init__(self):
        self.subs: dict[str, dict] = {}

    def subscribe(self, TopicArn, Protocol, Endpoint, Attributes, ReturnSubscriptionArn):
        arn = f"{TopicArn}:sub-{len(self.subs) + 1}"
        self.subs[arn] = {"endpoint": Endpoint, "filter": json.loads(Attributes["FilterPolicy"]), "pending": "true"}
        return {"SubscriptionArn": arn}

    def unsubscribe(self, SubscriptionArn):
        if SubscriptionArn not in self.subs:
            raise self.exceptions.NotFoundException()
        del self.subs[SubscriptionArn]

    def get_subscription_attributes(self, SubscriptionArn):
        if SubscriptionArn not in self.subs:
            raise self.exceptions.NotFoundException()
        return {"Attributes": {"PendingConfirmation": self.subs[SubscriptionArn]["pending"]}}

    def confirm(self, arn):
        self.subs[arn]["pending"] = "false"


def alerts(sns=None):
    return email_alerts.Alerts("arn:aws:sns:ap-southeast-2:1:offers", sns or FakeSns())


def event(route, claims, body=None):
    e = {"routeKey": route, "requestContext": {"authorizer": {"jwt": {"claims": claims}}}}
    if body is not None:
        e["body"] = json.dumps(body)
    return e


def put(store, body, claims=VERIFIED, now=NIGHT, alerts_=None):
    return app.put_profile(event("PUT /volunteers/me", claims, body), claims, store, CITY, now, alerts_ or alerts())


def volunteer(id, lat, lon, radius_m, start="00:00", end="00:00"):
    return Responder(
        id=id, tier="volunteer", name=id, lat=lat, lon=lon, radius_m=radius_m, hours_start=start, hours_end=end
    )


def test_put_then_get_then_delete():
    store = FakeStore()
    created = put(store, PROFILE)
    assert created["statusCode"] == 200
    got = json.loads(app.get_profile(VERIFIED, store, alerts())["body"])
    assert got["name"] == PROFILE["name"]
    assert got["can_offer"] == ["blankets", "food"]
    assert store.items["user-1"]["sk"] == "VOLUNTEER#user-1"

    assert app.delete_profile(VERIFIED, store, alerts())["statusCode"] == 204
    assert app.get_profile(VERIFIED, store, alerts())["statusCode"] == 404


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
    assert app.put_profile(e, VERIFIED, FakeStore(), CITY, NIGHT, alerts())["statusCode"] == 200


@pytest.mark.parametrize("raw", ["name=x", "[]"])
def test_rejects_non_object_body(raw):
    e = event("PUT /volunteers/me", VERIFIED) | {"body": raw}
    assert app.put_profile(e, VERIFIED, FakeStore(), CITY, NIGHT, alerts())["statusCode"] == 400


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
    found = volunteers.covering(store.active_volunteers(), *OLD_DELHI_STATION, NIGHT)
    assert [(r.id, r.tier, r.phone) for r in found] == [("user-1", "volunteer", "+919800000001")]


OPERATOR = {"sub": "op-1", "email": "operator@example.org", "cognito:groups": "[operators]"}


def operator(route, volunteer_id, body=None, claims=OPERATOR):
    e = event(route, claims) | {"pathParameters": {"volunteer_id": volunteer_id}}
    if body is not None:
        e["body"] = json.dumps(body)
    return e


def block(store, volunteer_id="user-1", body=None, claims=OPERATOR):
    body = {"reason": "Turned up drunk at Kashmere Gate"} if body is None else body
    return app.block(operator("POST /volunteers/{volunteer_id}/block", volunteer_id, body, claims), store, NIGHT)


def test_new_volunteer_is_active_without_anyone_approving():
    store = FakeStore()
    body = json.loads(put(store, PROFILE)["body"])
    assert body["blocked"] is False and body["cases_taken"] == 0 and body["email_alerts"] == "off"
    assert [r.id for r in store.active_volunteers()] == ["user-1"]


def test_operator_block_then_unblock():
    store = FakeStore()
    put(store, PROFILE)
    resp = block(store, body={"reason": "  Turned up   drunk "})
    assert resp["statusCode"] == 200
    body = json.loads(resp["body"])
    assert body["blocked"] is True and body["id"] == "user-1"
    assert body["block_reason"] == "Turned up drunk" and body["blocked_by"] == "operator@example.org"
    assert store.items["user-1"]["blocked_by"] == "operator@example.org"
    assert store.items["user-1"]["block_reason"] == "Turned up drunk"
    assert store.items["user-1"]["blocked_at"] == NIGHT.isoformat()
    assert store.active_volunteers() == []

    unblocked = app.unblock(operator("DELETE /volunteers/{volunteer_id}/block", "user-1"), store)
    assert unblocked["statusCode"] == 204
    assert [r.id for r in store.active_volunteers()] == ["user-1"]


def test_block_without_email_claim_records_operator_sub():
    store = FakeStore()
    put(store, PROFILE)
    block(store, claims={"sub": "op-2", "cognito:groups": "[operators]"})
    assert store.items["user-1"]["blocked_by"] == "op-2"


@pytest.mark.parametrize("body", [{}, {"reason": ""}, {"reason": "   "}, {"reason": "x" * 201}, {"reason": 5}])
def test_block_needs_a_reason(body):
    store = FakeStore()
    put(store, PROFILE)
    assert block(store, body=body)["statusCode"] == 400
    assert "blocked_by" not in store.items["user-1"]


def test_block_reason_of_200_characters_is_accepted():
    store = FakeStore()
    put(store, PROFILE)
    assert block(store, body={"reason": "x" * 200})["statusCode"] == 200


def test_blocking_unknown_volunteer_is_404():
    assert block(FakeStore(), "nobody")["statusCode"] == 404


@pytest.mark.parametrize("field", ["blocked", "blocked_by", "cases_taken"])
def test_volunteer_cannot_set_block_or_count(field):
    assert put(FakeStore(), {**PROFILE, field: 0})["statusCode"] == 400


def test_editing_own_profile_keeps_block_and_count():
    store = FakeStore()
    put(store, PROFILE)
    block(store)
    store.count_case("user-1")
    body = json.loads(put(store, {**PROFILE, "name": "Night seva"})["body"])
    assert body["blocked"] is True and body["cases_taken"] == 1
    assert store.items["user-1"]["block_reason"] == "Turned up drunk at Kashmere Gate"


def test_operator_list_puts_blocked_last_and_newest_first():
    store = FakeStore()
    put(store, PROFILE, VERIFIED, NIGHT)
    put(store, PROFILE, UNVERIFIED, NIGHT.replace(minute=45))
    put(store, PROFILE, {"sub": "user-3"}, NIGHT.replace(minute=50))
    block(store, "user-3")
    listed = json.loads(app.list_volunteers(store)["body"])["volunteers"]
    assert [(v["id"], v["blocked"]) for v in listed] == [("user-2", False), ("user-1", False), ("user-3", True)]
    assert set(listed[0]) >= {"email_alerts", "blocked", "cases_taken", "sms_alerts", "phone", "updated_at"}
    assert "approved" not in listed[0] and "block_reason" not in listed[0] and "blocked_by" not in listed[0]
    assert listed[2]["blocked_by"] == "operator@example.org"
    assert listed[2]["block_reason"] == "Turned up drunk at Kashmere Gate"


def test_volunteer_does_not_see_who_blocked_them_or_why():
    store = FakeStore()
    put(store, PROFILE)
    block(store)
    mine = json.loads(app.get_profile(VERIFIED, store, alerts())["body"])
    assert mine["blocked"] is True and "blocked_by" not in mine and "block_reason" not in mine


@pytest.mark.parametrize(
    "route",
    ["GET /volunteers", "POST /volunteers/{volunteer_id}/block", "DELETE /volunteers/{volunteer_id}/block"],
)
def test_operator_routes_refuse_volunteers(route):
    assert app.handler(operator(route, "user-1", claims=VERIFIED), None)["statusCode"] == 403
    assert app.handler(operator(route, "user-1", claims={}), None)["statusCode"] == 401


def test_old_approval_routes_are_gone():
    route = "POST /volunteers/{volunteer_id}/approval"
    assert route not in app.OPERATOR_ROUTES


def test_email_alerts_subscribe_verified_address_filtered_to_this_volunteer():
    store, sns = FakeStore(), FakeSns()
    body = json.loads(put(store, {**PROFILE, "email_alerts": True}, alerts_=alerts(sns))["body"])
    assert body["email_alerts"] == "pending_confirmation"
    [(arn, sub)] = sns.subs.items()
    assert sub["endpoint"] == "seva@example.org" and sub["filter"] == {"volunteer_id": ["user-1"]}
    assert store.items["user-1"]["email_sub_arn"] == arn

    sns.confirm(arn)
    assert json.loads(app.get_profile(VERIFIED, store, alerts(sns))["body"])["email_alerts"] == "on"
    assert store.items["user-1"]["email_alerts"] == "on"
    assert store.active_volunteers()[0].channel == "email"


@pytest.mark.parametrize(
    "claims",
    [
        VERIFIED | {"email_verified": "false"},
        {k: v for k, v in VERIFIED.items() if k != "email_verified"},
        {k: v for k, v in VERIFIED.items() if k != "email"},
    ],
)
def test_email_alerts_need_a_verified_email(claims):
    store, sns = FakeStore(), FakeSns()
    resp = put(store, {**PROFILE, "email_alerts": True}, claims, alerts_=alerts(sns))
    assert resp["statusCode"] == 400
    assert "email" in json.loads(resp["body"])["error"]
    assert sns.subs == {} and store.items == {}


def test_email_alerts_must_be_boolean():
    assert put(FakeStore(), {**PROFILE, "email_alerts": "on"})["statusCode"] == 400


def test_turning_email_alerts_off_unsubscribes():
    store, sns = FakeStore(), FakeSns()
    put(store, {**PROFILE, "email_alerts": True}, alerts_=alerts(sns))
    body = json.loads(put(store, {**PROFILE, "email_alerts": False}, alerts_=alerts(sns))["body"])
    assert body["email_alerts"] == "off" and sns.subs == {}
    assert "email_sub_arn" not in store.items["user-1"]


def test_saving_profile_without_email_alerts_keeps_subscription():
    store, sns = FakeStore(), FakeSns()
    put(store, {**PROFILE, "email_alerts": True}, alerts_=alerts(sns))
    sns.confirm(next(iter(sns.subs)))
    body = json.loads(put(store, {**PROFILE, "name": "Night seva"}, alerts_=alerts(sns))["body"])
    assert body["email_alerts"] == "on" and len(sns.subs) == 1


def test_turning_on_again_with_same_email_does_not_resubscribe():
    store, sns = FakeStore(), FakeSns()
    put(store, {**PROFILE, "email_alerts": True}, alerts_=alerts(sns))
    put(store, {**PROFILE, "email_alerts": True}, alerts_=alerts(sns))
    assert len(sns.subs) == 1


def test_changed_email_moves_the_subscription():
    store, sns = FakeStore(), FakeSns()
    put(store, {**PROFILE, "email_alerts": True}, alerts_=alerts(sns))
    put(store, {**PROFILE, "email_alerts": True}, VERIFIED | {"email": "new@example.org"}, alerts_=alerts(sns))
    assert [s["endpoint"] for s in sns.subs.values()] == ["new@example.org"]


def test_unsubscribed_or_expired_subscription_reads_as_off():
    store, sns = FakeStore(), FakeSns()
    put(store, {**PROFILE, "email_alerts": True}, alerts_=alerts(sns))
    sns.subs.clear()
    assert json.loads(app.get_profile(VERIFIED, store, alerts(sns))["body"])["email_alerts"] == "off"
    assert "email_sub_arn" not in store.items["user-1"]


def test_chain_sees_confirmation_without_the_volunteer_reopening_their_profile():
    store, sns = FakeStore(), FakeSns()
    put(store, {**PROFILE, "email_alerts": True}, alerts_=alerts(sns))
    assert store.active_volunteers()[0].channel == "sms"
    sns.confirm(next(iter(sns.subs)))
    assert store.active_volunteers(alerts(sns))[0].channel == "email"
    assert store.items["user-1"]["email_alerts"] == "on"


def test_deleting_profile_unsubscribes():
    store, sns = FakeStore(), FakeSns()
    put(store, {**PROFILE, "email_alerts": True}, alerts_=alerts(sns))
    app.delete_profile(VERIFIED, store, alerts(sns))
    assert sns.subs == {} and store.items == {}


def test_deleting_and_recreating_profile_does_not_clear_a_block():
    store = FakeStore()
    put(store, PROFILE)
    store.count_case("user-1")
    block(store)
    app.delete_profile(VERIFIED, store, alerts())
    assert store.items == {}
    body = json.loads(put(store, {**PROFILE, "name": "Fresh start"})["body"])
    assert body["blocked"] is True and body["cases_taken"] == 1
    assert store.items["user-1"]["block_reason"] == "Turned up drunk at Kashmere Gate"
    assert store.active_volunteers() == []


def test_unblock_after_delete_lets_a_new_profile_start_active():
    store = FakeStore()
    put(store, PROFILE)
    block(store)
    app.delete_profile(VERIFIED, store, alerts())
    app.unblock(operator("DELETE /volunteers/{volunteer_id}/block", "user-1"), store)
    assert json.loads(put(store, PROFILE)["body"])["blocked"] is False


def test_deleting_unblocked_profile_leaves_nothing_behind():
    store = FakeStore()
    put(store, PROFILE)
    app.delete_profile(VERIFIED, store, alerts())
    assert store.kept == {} and store.items == {}


def test_without_the_offers_topic_email_alerts_cannot_be_turned_on():
    store = FakeStore()
    resp = app.put_profile(
        event("PUT /volunteers/me", VERIFIED, {**PROFILE, "email_alerts": True}), VERIFIED, store, CITY, NIGHT, None
    )
    assert resp["statusCode"] == 400 and "email" in json.loads(resp["body"])["error"]
    off = app.put_profile(
        event("PUT /volunteers/me", VERIFIED, {**PROFILE, "email_alerts": False}), VERIFIED, store, CITY, NIGHT, None
    )
    assert json.loads(off["body"])["email_alerts"] == "off"
    assert json.loads(app.get_profile(VERIFIED, store, None)["body"])["email_alerts"] == "off"
    assert app.delete_profile(VERIFIED, store, None)["statusCode"] == 204


def test_offers_topic_comes_from_environment(monkeypatch):
    monkeypatch.delenv("VOLUNTEER_OFFERS_TOPIC", raising=False)
    assert email_alerts.from_env() is None
