from __future__ import annotations

import base64
import json
import os
from datetime import UTC, datetime
from decimal import Decimal
from zoneinfo import ZoneInfo

from common import city as cities
from common import volunteers
from common.responders import Responder

MAX_PARTNER = 100
APPROVAL_FIELDS = ("approved_by", "approved_via", "approved_at")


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
        channel=item["channel"],
        source=item.get("source", volunteers.SOURCE),
    )


def is_approved(item: dict) -> bool:
    return bool(item.get("approved_by"))


def profile_view(item: dict) -> dict:
    return item_to_profile(item).to_dict() | {
        "sms_alerts": item["channel"] == "sms",
        "phone": item.get("phone"),
        "updated_at": item["updated_at"],
        "approved": is_approved(item),
        "approved_by": item.get("approved_by"),
    }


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

    def approved_volunteers(self) -> list[Responder]:
        return [item_to_responder(i) for i in self.all_items() if is_approved(i)]

    def set_approval(self, sub: str, partner: str, via: str, now: datetime) -> bool:
        from botocore.exceptions import ClientError

        try:
            self.table.update_item(
                Key=self._key(sub),
                UpdateExpression="SET approved_by = :p, approved_via = :v, approved_at = :t",
                ConditionExpression="attribute_exists(sk)",
                ExpressionAttributeValues={":p": partner, ":v": via, ":t": now.isoformat()},
            )
            return True
        except ClientError as e:
            if e.response["Error"]["Code"] == "ConditionalCheckFailedException":
                return False
            raise

    def clear_approval(self, sub: str) -> None:
        self.table.update_item(Key=self._key(sub), UpdateExpression="REMOVE approved_by, approved_via, approved_at")


def _response(status: int, body: dict | None = None) -> dict:
    if body is None:
        return {"statusCode": status}
    return {
        "statusCode": status,
        "headers": {"content-type": "application/json; charset=utf-8"},
        "body": json.dumps(body, ensure_ascii=False),
    }


def claims_of(event: dict) -> dict | None:
    claims = event.get("requestContext", {}).get("authorizer", {}).get("jwt", {}).get("claims", {})
    return claims if claims.get("sub") else None


def put_profile(event: dict, claims: dict, store: Store, city: dict, now: datetime) -> dict:
    try:
        raw = event.get("body") or "{}"
        if event.get("isBase64Encoded"):
            raw = base64.b64decode(raw).decode("utf-8")
        body = json.loads(raw)
        if not isinstance(body, dict):
            raise volunteers.InvalidProfile("body must be a JSON object")
        profile = volunteers.parse_profile(body, city)
    except volunteers.InvalidProfile as e:
        return _response(400, {"error": str(e)})
    except ValueError:
        return _response(400, {"error": "body must be a JSON object"})

    item = to_item(store.city_id, profile, volunteers.to_responder(profile, claims), now)
    existing = store.get(claims["sub"])
    if existing:
        item |= {k: existing[k] for k in APPROVAL_FIELDS if k in existing}
    store.put(item)
    return _response(200, profile_view(item))


def get_profile(claims: dict, store: Store) -> dict:
    item = store.get(claims["sub"])
    if item is None:
        return _response(404, {"error": "no volunteer profile yet"})
    return _response(200, profile_view(item))


def delete_profile(claims: dict, store: Store) -> dict:
    store.delete(claims["sub"])
    return _response(204)


def _caller(event: dict) -> str:
    return event.get("requestContext", {}).get("authorizer", {}).get("iam", {}).get("userArn") or "unknown"


def approve(event: dict, store: Store, now: datetime) -> dict:
    sub = event["pathParameters"]["volunteer_id"]
    try:
        raw = event.get("body") or "{}"
        if event.get("isBase64Encoded"):
            raw = base64.b64decode(raw).decode("utf-8")
        partner = json.loads(raw).get("partner")
    except (ValueError, AttributeError):
        return _response(400, {"error": "body must be JSON with partner"})
    if not isinstance(partner, str) or not partner.strip() or len(partner) > MAX_PARTNER:
        return _response(
            400, {"error": f"partner must be the vouching organisation's name, up to {MAX_PARTNER} characters"}
        )
    if not store.set_approval(sub, " ".join(partner.split()), _caller(event), now):
        return _response(404, {"error": "no volunteer profile with that id"})
    return _response(200, profile_view(store.get(sub)) | {"id": sub})


def revoke(event: dict, store: Store) -> dict:
    store.clear_approval(event["pathParameters"]["volunteer_id"])
    return _response(204)


def list_volunteers(store: Store) -> dict:
    views = [profile_view(i) | {"id": i["id"]} for i in store.all_items()]
    views.sort(key=lambda v: (v["approved"], v["updated_at"]))
    return _response(200, {"volunteers": views})


# Operator routes sit behind the AWS_IAM authorizer in template.yaml; API Gateway
# rejects unsigned calls before they reach this function.
OPERATOR_ROUTES = {
    "GET /volunteers": lambda e, s, now: list_volunteers(s),
    "POST /volunteers/{volunteer_id}/approval": approve,
    "DELETE /volunteers/{volunteer_id}/approval": lambda e, s, now: revoke(e, s),
}


def handler(event, context):
    route = event.get("routeKey")
    claims = claims_of(event)
    if route not in OPERATOR_ROUTES and claims is None:
        return _response(401, {"error": "sign in required"})
    city_id = os.environ["CITY_ID"]
    city = cities.load(city_id)
    now = datetime.now(UTC).astimezone(ZoneInfo(city["timezone"]))
    store = Store(city_id)
    if route in OPERATOR_ROUTES:
        return OPERATOR_ROUTES[route](event, store, now)
    if route == "PUT /volunteers/me":
        return put_profile(event, claims, store, city, now)
    if route == "GET /volunteers/me":
        return get_profile(claims, store)
    if route == "DELETE /volunteers/me":
        return delete_profile(claims, store)
    return _response(404, {"error": f"no route {route}"})
