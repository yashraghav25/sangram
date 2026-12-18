from __future__ import annotations

import base64
import json
import math
import os
import time
import uuid
from dataclasses import replace
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from zoneinfo import ZoneInfo

from common import auth, hotspots, instructions, photos, shelters
from common import city as cities
from common.geo import distance_m

REPORT_TTL_DAYS = 7
SHELTER_CACHE_SECONDS = 600
MAX_LANDMARK = 200
MAX_PEOPLE = 50
UPDATE_ATTEMPTS = 4

_shelter_cache: dict[str, tuple[float, list[dict]]] = {}


class BadRequest(ValueError):
    pass


def parse_report(body: dict, city: dict, now: datetime) -> hotspots.Report:
    try:
        lat, lon = float(body["lat"]), float(body["lon"])
    except (KeyError, TypeError, ValueError):
        raise BadRequest("lat and lon are required numbers") from None
    if not (math.isfinite(lat) and math.isfinite(lon)):
        raise BadRequest("lat and lon are required numbers")
    centre = city["centre"]
    if distance_m(lat, lon, centre["lat"], centre["lon"]) > city["radius_km"] * 1000:
        raise BadRequest(f"location is outside {city['name']}")

    people = body.get("people", 1)
    if not isinstance(people, int) or isinstance(people, bool) or not 1 <= people <= MAX_PEOPLE:
        raise BadRequest(f"people must be a whole number from 1 to {MAX_PEOPLE}")

    flags = body.get("flags", [])
    if not isinstance(flags, list) or not set(flags) <= set(hotspots.FLAGS):
        raise BadRequest(f"flags must be a list drawn from {', '.join(hotspots.FLAGS)}")

    landmark = body.get("landmark", "")
    if not isinstance(landmark, str):
        raise BadRequest("landmark must be text")

    photo_id = body.get("photo_id")
    if photo_id is not None and not photos.valid_id(photo_id):
        raise BadRequest("photo_id must be the id returned by POST /photos")

    return hotspots.Report(
        id=uuid.uuid4().hex,
        lat=round(lat, 6),
        lon=round(lon, 6),
        at=now,
        people=people,
        flags=frozenset(flags),
        landmark=" ".join(landmark.split())[:MAX_LANDMARK],
        photo_id=photo_id,
    )


def _dec(x: float) -> Decimal:
    return Decimal(str(round(x, 6)))


def hotspot_to_item(city_id: str, h: hotspots.Hotspot) -> dict:
    return {
        "pk": f"CITY#{city_id}",
        "sk": f"HOTSPOT#{h.id}",
        "id": h.id,
        "lat": _dec(h.lat),
        "lon": _dec(h.lon),
        "first_seen": h.first_seen.isoformat(),
        "last_seen": h.last_seen.isoformat(),
        "reports": h.reports,
        "people": h.people,
        "flags": sorted(h.flags),
        "nights": list(h.nights),
        "landmark": h.landmark,
        "version": h.version,
    }


def item_to_hotspot(item: dict) -> hotspots.Hotspot:
    return hotspots.Hotspot(
        id=item["id"],
        lat=float(item["lat"]),
        lon=float(item["lon"]),
        first_seen=datetime.fromisoformat(item["first_seen"]),
        last_seen=datetime.fromisoformat(item["last_seen"]),
        reports=int(item["reports"]),
        people=int(item["people"]),
        flags=frozenset(item.get("flags", [])),
        nights=tuple(item.get("nights", [])),
        landmark=item.get("landmark", ""),
        version=int(item["version"]),
    )


def hotspot_view(h: hotspots.Hotspot, now: datetime, hot_minutes: int) -> dict:
    st = hotspots.status(h, now, hot_minutes)
    return {
        "id": h.id,
        "lat": round(h.lat, 5),
        "lon": round(h.lon, 5),
        "state": st.state,
        "confidence": st.confidence,
        "minutes_since_seen": st.minutes_since_seen,
        "last_seen": h.last_seen.isoformat(),
        "reports": h.reports,
        "people": h.people,
        "flags": sorted(h.flags),
        "recurring": h.recurring,
        "nights_seen": len(h.nights),
        "landmark": h.landmark,
    }


_STATE_ORDER = {"hot": 0, "fading": 1, "quiet": 2}


def sort_views(views: list[dict]) -> list[dict]:
    return sorted(views, key=lambda v: (_STATE_ORDER[v["state"]], -v["confidence"], -v["reports"]))


class Store:
    def __init__(self, city_id: str):
        import boto3

        self.city_id = city_id
        self.pk = f"CITY#{city_id}"
        ddb = boto3.resource("dynamodb")
        self.reports = ddb.Table(os.environ["REPORTS_TABLE"])
        self.shelters = ddb.Table(os.environ["SHELTERS_TABLE"])

    def _query_all(self, table, prefix: str) -> list[dict]:
        from boto3.dynamodb.conditions import Key

        kwargs = {"KeyConditionExpression": Key("pk").eq(self.pk) & Key("sk").begins_with(prefix)}
        items = []
        while True:
            page = table.query(**kwargs)
            items.extend(page["Items"])
            if "LastEvaluatedKey" not in page:
                return items
            kwargs["ExclusiveStartKey"] = page["LastEvaluatedKey"]

    def hotspots(self) -> list[hotspots.Hotspot]:
        return [item_to_hotspot(i) for i in self._query_all(self.reports, "HOTSPOT#")]

    def shelter_items(self) -> list[dict]:
        cached = _shelter_cache.get(self.city_id)
        if cached and time.monotonic() - cached[0] < SHELTER_CACHE_SECONDS:
            return cached[1]
        items = self._query_all(self.shelters, "SHELTER#")
        _shelter_cache[self.city_id] = (time.monotonic(), items)
        return items

    def start_case(self, case: dict) -> None:
        import boto3

        sfn = boto3.client("stepfunctions")
        try:
            sfn.start_execution(
                stateMachineArn=os.environ["RESPONDER_CHAIN_ARN"], name=case["case_id"], input=json.dumps(case)
            )
        except sfn.exceptions.ExecutionAlreadyExists:
            pass

    def save_report(self, r: hotspots.Report, hotspot_id: str) -> None:
        photo = {"photo_id": r.photo_id} if r.photo_id else {}
        self.reports.put_item(
            Item=photo
            | {
                "pk": self.pk,
                "sk": f"REPORT#{r.at.isoformat()}#{r.id}",
                "id": r.id,
                "hotspot_id": hotspot_id,
                "lat": _dec(r.lat),
                "lon": _dec(r.lon),
                "at": r.at.isoformat(),
                "people": r.people,
                "flags": sorted(r.flags),
                "landmark": r.landmark,
                "expires_at": int((r.at + timedelta(days=REPORT_TTL_DAYS)).timestamp()),
            }
        )

    def put_hotspot(self, h: hotspots.Hotspot, expected_version: int | None) -> bool:
        from botocore.exceptions import ClientError

        item = hotspot_to_item(self.city_id, h)
        if expected_version is None:
            cond = {"ConditionExpression": "attribute_not_exists(sk)"}
        else:
            cond = {
                "ConditionExpression": "version = :v",
                "ExpressionAttributeValues": {":v": expected_version},
            }
        try:
            self.reports.put_item(Item=item, **cond)
            return True
        except ClientError as e:
            if e.response["Error"]["Code"] == "ConditionalCheckFailedException":
                return False
            raise


def record(store: Store, report: hotspots.Report, hot_minutes: int) -> tuple[hotspots.Hotspot, hotspots.Hotspot | None]:
    """Returns the updated hotspot and the state it was in before this report (None if new)."""
    for _ in range(UPDATE_ATTEMPTS):
        match = hotspots.nearest_within(store.hotspots(), report.lat, report.lon)
        if match is None:
            h = hotspots.start(report, uuid.uuid4().hex[:12])
            if store.put_hotspot(h, None):
                return h, None
        else:
            merged = hotspots.merge(match, report, hot_minutes)
            merged = replace(merged, version=match.version + 1)
            if store.put_hotspot(merged, match.version):
                return merged, match
    raise RuntimeError("hotspot kept changing under concurrent reports")


def case_input(case_id: str, h: hotspots.Hotspot, report: hotspots.Report) -> dict:
    photo = {"photo_id": report.photo_id} if report.photo_id else {}
    return photo | {
        "case_id": case_id,
        "hotspot_id": h.id,
        "lat": report.lat,
        "lon": report.lon,
        "people": h.people,
        "flags": sorted(h.flags),
        "landmark": h.landmark,
        "reported_at": report.at.isoformat(),
    }


def _response(status: int, body: dict) -> dict:
    return {
        "statusCode": status,
        "headers": {"content-type": "application/json; charset=utf-8"},
        "body": json.dumps(body, ensure_ascii=False),
    }


def post_report(event: dict, store: Store, city: dict, now: datetime) -> dict:
    try:
        raw = event.get("body") or "{}"
        if event.get("isBase64Encoded"):
            raw = base64.b64decode(raw).decode("utf-8")
        body = json.loads(raw)
        if not isinstance(body, dict):
            raise BadRequest("body must be a JSON object")
        report = parse_report(body, city, now)
    except BadRequest as e:
        return _response(400, {"error": str(e)})
    except ValueError:
        return _response(400, {"error": "body must be JSON with lat and lon"})

    hot_minutes = city["report_hot_minutes"]
    h, before = record(store, report, hot_minutes)
    store.save_report(report, h.id)

    # A report that lands on a hotspot that is still hot joins the case
    # already running for it instead of paging everyone again.
    case_id = None
    if before is None or hotspots.status(before, report.at, hot_minutes).state != "hot":
        case_id = f"{h.id}-{int(report.at.timestamp())}"
        store.start_case(case_input(case_id, h, report))

    nearby = shelters.nearest(
        store.shelter_items(), shelters.locations(store.city_id), report.lat, report.lon, report.flags
    )
    return _response(
        201,
        {
            "report_id": report.id,
            "hotspot": hotspot_view(h, now, hot_minutes) | {"merged_with_earlier_reports": before is not None},
            "case_id": case_id,
            "instructions": instructions.build(report.flags, nearby, city, now),
            "shelters": nearby,
        },
    )


def post_photo(uploads: photos.Photos | None) -> dict:
    if uploads is None:
        return _response(503, {"error": photos.UNAVAILABLE})
    return _response(201, uploads.new_upload())


def get_hotspots(store: Store, city: dict, now: datetime) -> dict:
    hot_minutes = city["report_hot_minutes"]
    views = [hotspot_view(h, now, hot_minutes) for h in store.hotspots()]
    return _response(200, {"city": city["id"], "as_of": now.isoformat(), "hotspots": sort_views(views)})


def get_shelters(store: Store) -> dict:
    return _response(200, {"shelters": shelters.summaries(store.shelter_items(), shelters.locations(store.city_id))})


def handler(event, context):
    route = event.get("routeKey")
    if route == "GET /hotspots" and (refused := auth.operator_refusal(event)):
        return _response(refused[0], {"error": refused[1]})
    if route == "POST /photos":
        return post_photo(photos.from_env())
    city_id = os.environ["CITY_ID"]
    city = cities.load(city_id)
    now = datetime.now(UTC).astimezone(ZoneInfo(city["timezone"]))
    store = Store(city_id)
    if route == "POST /reports":
        return post_report(event, store, city, now)
    if route == "GET /hotspots":
        return get_hotspots(store, city, now)
    if route == "GET /shelters":
        return get_shelters(store)
    return _response(404, {"error": f"no route {route}"})
