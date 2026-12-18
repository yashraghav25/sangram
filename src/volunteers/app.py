from __future__ import annotations

import base64
import json
import os
from datetime import UTC, datetime
from decimal import Decimal
from zoneinfo import ZoneInfo

from common import auth, email_alerts, volunteers
from common import city as cities
from common.responders import Responder

MAX_REASON = 200
KEPT_FIELDS = (
    "blocked_by",
    "blocked_at",
    "block_reason",
    "cases_taken",
    "email_sub_arn",
    "email_endpoint",
    "email_alerts",
)
EMAIL_FIELDS = ("email_sub_arn", "email_endpoint", "email_alerts")
BLOCK_FIELDS = ("blocked_by", "blocked_at", "block_reason", "cases_taken")


def _dec(x: float) -> Decimal:
    return Decimal(str(round(x, 6)))


def to_item(city_id: str, profile: volunteers.Profile, responder: Responder, now: datetime) -> dict:
    item = {
        "pk": f"CITY#{city_id}",
        "sk": f"VOLUNTEER#{responder.id}",
        "id": responder.id,
        "name": profile.name,
        "org_type": profile.org_type,
        "org": profile.org,
        "lat": _dec(profile.lat),
        "lon": _dec(profile.lon),
        "radius_m": profile.radius_m,
        "hours_start": profile.hours_start,
        "hours_end": profile.hours_end,
        "can_offer": list(profile.can_offer),
        "languages": list(profile.languages),
        "channel": responder.channel,
        "source": responder.source,
        "updated_at": now.isoformat(),
    }
    if responder.phone:
        item["phone"] = responder.phone
    return item


def item_to_profile(item: dict) -> volunteers.Profile:
    return volunteers.Profile(
        name=item["name"],
        org_type=item["org_type"],
        org=item.get("org", ""),
        lat=float(item["lat"]),
        lon=float(item["lon"]),
        radius_m=int(item["radius_m"]),
        hours_start=item["hours_start"],
        hours_end=item["hours_end"],
        can_offer=tuple(item.get("can_offer", [])),
        languages=tuple(item.get("languages", [])),
    )


def item_to_responder(item: dict) -> Responder:
    return Responder(
        id=item["id"],
        tier="volunteer",
        name=item["name"],
        phone=item.get("phone"),
        org=item.get("org", ""),
        lat=float(item["lat"]),
        lon=float(item["lon"]),
        radius_m=int(item["radius_m"]),
        hours_start=item["hours_start"],
        hours_end=item["hours_end"],
        channel="email" if email_state(item) == email_alerts.ON else item["channel"],
        source=item.get("source", volunteers.SOURCE),
    )


def is_blocked(item: dict) -> bool:
    return bool(item.get("blocked_by"))


def email_state(item: dict) -> str:
    return item.get("email_alerts", email_alerts.OFF) if item.get("email_sub_arn") else email_alerts.OFF


def profile_view(item: dict) -> dict:
    return item_to_profile(item).to_dict() | {
        "sms_alerts": item["channel"] == "sms",
        "phone": item.get("phone"),
        "updated_at": item["updated_at"],
        "email_alerts": email_state(item),
        "blocked": is_blocked(item),
        "cases_taken": int(item.get("cases_taken", 0)),
    }


def refresh_email(item: dict, alerts: email_alerts.Alerts | None) -> bool:
    """Updates the item from SNS; True if the stored state was stale."""
    if alerts is None or not item.get("email_sub_arn"):
        return False
    state = alerts.state(item["email_sub_arn"])
    if state == email_state(item):
        return False
    if state == email_alerts.OFF:
        for k in EMAIL_FIELDS:
            item.pop(k, None)
    else:
        item["email_alerts"] = state
    return True


class Store:
    def __init__(self, city_id: str):
        import boto3

        self.city_id = city_id
        self.pk = f"CITY#{city_id}"
        self.table = boto3.resource("dynamodb").Table(os.environ["VOLUNTEERS_TABLE"])

    def _key(self, sub: str) -> dict:
        return {"pk": self.pk, "sk": f"VOLUNTEER#{sub}"}

    def get(self, sub: str) -> dict | None:
        return self.table.get_item(Key=self._key(sub), ConsistentRead=True).get("Item")

    def put(self, item: dict) -> None:
        self.table.put_item(Item=item)

    def delete(self, sub: str) -> None:
        self.table.delete_item(Key=self._key(sub))

    # A blocked volunteer could otherwise clear the block by deleting their
    # profile and saving a new one, so the block outlives the profile.
    def _block_key(self, sub: str) -> dict:
        return {"pk": self.pk, "sk": f"BLOCKED#{sub}"}

    def keep_block(self, item: dict) -> None:
        self.table.put_item(Item=self._block_key(item["id"]) | {k: item[k] for k in BLOCK_FIELDS if k in item})

    def kept_block(self, sub: str) -> dict | None:
        return self.table.get_item(Key=self._block_key(sub), ConsistentRead=True).get("Item")

    def all_items(self) -> list[dict]:
        from boto3.dynamodb.conditions import Key

        kwargs = {"KeyConditionExpression": Key("pk").eq(self.pk) & Key("sk").begins_with("VOLUNTEER#")}
        items = []
        while True:
            page = self.table.query(**kwargs)
            items.extend(page["Items"])
            if "LastEvaluatedKey" not in page:
                return items
            kwargs["ExclusiveStartKey"] = page["LastEvaluatedKey"]

    def active_volunteers(self, alerts: email_alerts.Alerts | None = None) -> list[Responder]:
        items = [i for i in self.all_items() if not is_blocked(i)]
        if alerts:
            for i in items:
                if refresh_email(i, alerts):
                    self.set_email_state(i["id"], email_state(i))
        return [item_to_responder(i) for i in items]

    def _update_existing(self, sub: str, expression: str, values: dict | None = None) -> bool:
        from botocore.exceptions import ClientError

        kwargs = {"ExpressionAttributeValues": values} if values else {}
        try:
            self.table.update_item(
                Key=self._key(sub), UpdateExpression=expression, ConditionExpression="attribute_exists(sk)", **kwargs
            )
            return True
        except ClientError as e:
            if e.response["Error"]["Code"] == "ConditionalCheckFailedException":
                return False
            raise

    def set_block(self, sub: str, by: str, reason: str, now: datetime) -> bool:
        return self._update_existing(
            sub,
            "SET blocked_by = :b, blocked_at = :t, block_reason = :r",
            {":b": by, ":t": now.isoformat(), ":r": reason},
        )

    def clear_block(self, sub: str) -> None:
        self._update_existing(sub, "REMOVE blocked_by, blocked_at, block_reason")
        self.table.delete_item(Key=self._block_key(sub))

    def set_email_state(self, sub: str, state: str) -> None:
        if state == email_alerts.OFF:
            self._update_existing(sub, "REMOVE " + ", ".join(EMAIL_FIELDS))
        else:
            self._update_existing(sub, "SET email_alerts = :s", {":s": state})

    def count_case(self, sub: str) -> None:
        self._update_existing(sub, "ADD cases_taken :one", {":one": 1})


def _response(status: int, body: dict | None = None) -> dict:
    if body is None:
        return {"statusCode": status}
    return {
        "statusCode": status,
        "headers": {"content-type": "application/json; charset=utf-8"},
        "body": json.dumps(body, ensure_ascii=False),
    }


def claims_of(event: dict) -> dict | None:
    claims = auth.claims(event)
    return claims if claims.get("sub") else None


def _json_body(event: dict):
    raw = event.get("body") or "{}"
    if event.get("isBase64Encoded"):
        raw = base64.b64decode(raw).decode("utf-8")
    return json.loads(raw)


def _email_verified(claims: dict) -> bool:
    # HTTP API's JWT authorizer hands claims to Lambda as strings, so true arrives as "true".
    return bool(claims.get("email")) and str(claims.get("email_verified", "")).lower() == "true"


def set_email_alerts(item: dict, want: bool | None, claims: dict, alerts: email_alerts.Alerts | None) -> str | None:
    """Subscribes or unsubscribes the account's email; returns an error message if it cannot."""
    arn = item.get("email_sub_arn")
    if want is None:
        refresh_email(item, alerts)
        return None
    if not want:
        if arn and alerts:
            alerts.unsubscribe(arn)
        for k in EMAIL_FIELDS:
            item.pop(k, None)
        return None
    if alerts is None:
        return email_alerts.UNAVAILABLE
    if not _email_verified(claims):
        return "Your email isn't verified yet, so email alerts can't be turned on. Verify your email address first."
    if arn and item.get("email_endpoint") == claims["email"]:
        refresh_email(item, alerts)
        return None
    if arn:
        alerts.unsubscribe(arn)
    arn = alerts.subscribe(claims["email"], claims["sub"])
    item |= {"email_sub_arn": arn, "email_endpoint": claims["email"], "email_alerts": alerts.state(arn)}
    return None


def put_profile(event: dict, claims: dict, store: Store, city: dict, now: datetime, alerts) -> dict:
    try:
        body = _json_body(event)
        if not isinstance(body, dict):
            raise volunteers.InvalidProfile("body must be a JSON object")
        want_email = body.pop("email_alerts", None)
        if want_email is not None and not isinstance(want_email, bool):
            raise volunteers.InvalidProfile("email_alerts must be true or false")
        profile = volunteers.parse_profile(body, city)
    except volunteers.InvalidProfile as e:
        return _response(400, {"error": str(e)})
    except ValueError:
        return _response(400, {"error": "body must be a JSON object"})

    item = to_item(store.city_id, profile, volunteers.to_responder(profile, claims), now)
    existing = store.get(claims["sub"]) or store.kept_block(claims["sub"])
    if existing:
        item |= {k: existing[k] for k in KEPT_FIELDS if k in existing}
    if error := set_email_alerts(item, want_email, claims, alerts):
        return _response(400, {"error": error})
    store.put(item)
    return _response(200, profile_view(item))


def get_profile(claims: dict, store: Store, alerts) -> dict:
    item = store.get(claims["sub"])
    if item is None:
        return _response(404, {"error": "no volunteer profile yet"})
    if refresh_email(item, alerts):
        store.set_email_state(claims["sub"], email_state(item))
    return _response(200, profile_view(item))


def delete_profile(claims: dict, store: Store, alerts) -> dict:
    item = store.get(claims["sub"])
    if item and item.get("email_sub_arn") and alerts:
        alerts.unsubscribe(item["email_sub_arn"])
    if item and is_blocked(item):
        store.keep_block(item)
    store.delete(claims["sub"])
    return _response(204)


def block(event: dict, store: Store, now: datetime) -> dict:
    sub = event["pathParameters"]["volunteer_id"]
    try:
        reason = _json_body(event).get("reason")
    except (ValueError, AttributeError):
        return _response(400, {"error": "body must be JSON with reason"})
    reason = " ".join(reason.split()) if isinstance(reason, str) else ""
    if not 1 <= len(reason) <= MAX_REASON:
        return _response(400, {"error": f"reason must say why, in 1 to {MAX_REASON} characters"})
    if not store.set_block(sub, auth.operator_name(auth.claims(event)), reason, now):
        return _response(404, {"error": "no volunteer profile with that id"})
    return _response(200, operator_view(store.get(sub)))


def unblock(event: dict, store: Store) -> dict:
    store.clear_block(event["pathParameters"]["volunteer_id"])
    return _response(204)


def operator_view(item: dict) -> dict:
    view = profile_view(item) | {"id": item["id"]}
    if is_blocked(item):
        view |= {"blocked_by": item["blocked_by"], "block_reason": item.get("block_reason", "")}
    return view


def list_volunteers(store: Store) -> dict:
    views = [operator_view(i) for i in store.all_items()]
    views.sort(key=lambda v: v["updated_at"], reverse=True)
    views.sort(key=lambda v: v["blocked"])
    return _response(200, {"volunteers": views})


OPERATOR_ROUTES = {
    "GET /volunteers": lambda e, s, now: list_volunteers(s),
    "POST /volunteers/{volunteer_id}/block": block,
    "DELETE /volunteers/{volunteer_id}/block": lambda e, s, now: unblock(e, s),
}


def handler(event, context):
    route = event.get("routeKey")
    claims = claims_of(event)
    if route in OPERATOR_ROUTES and (refused := auth.operator_refusal(event)):
        return _response(refused[0], {"error": refused[1]})
    if claims is None:
        return _response(401, {"error": "sign in required"})
    city_id = os.environ["CITY_ID"]
    city = cities.load(city_id)
    now = datetime.now(UTC).astimezone(ZoneInfo(city["timezone"]))
    store = Store(city_id)
    if route in OPERATOR_ROUTES:
        return OPERATOR_ROUTES[route](event, store, now)
    if route == "PUT /volunteers/me":
        return put_profile(event, claims, store, city, now, email_alerts.from_env())
    if route == "GET /volunteers/me":
        return get_profile(claims, store, email_alerts.from_env())
    if route == "DELETE /volunteers/me":
        return delete_profile(claims, store, email_alerts.from_env())
    return _response(404, {"error": f"no route {route}"})
