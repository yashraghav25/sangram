from __future__ import annotations

import json
import os
import urllib.request
from dataclasses import asdict
from datetime import UTC, datetime
from zoneinfo import ZoneInfo

from common import city as cities
from ingest_occupancy import dusib

_USER_AGENT = "Sangram/0.1 (shelter occupancy snapshot)"


def fetch(url: str) -> str:
    req = urllib.request.Request(url, headers={"User-Agent": _USER_AGENT})
    with urllib.request.urlopen(req, timeout=30) as resp:
        return resp.read().decode("utf-8", errors="replace")


def shelter_items(report: dusib.Report, city_id: str, fetched_at: str) -> list[dict]:
    items = []
    for s in report.shelters:
        latest = s.latest_night()
        item = {
            "pk": f"CITY#{city_id}",
            "sk": f"SHELTER#{s.ns_code}",
            "ns_code": s.ns_code,
            "name": s.name,
            "category": s.category,
            "group": s.group,
            "capacity": s.capacity,
            "contacts": [asdict(c) for c in s.contacts],
            "nights": [asdict(n) for n in s.nights],
            "fetched_at": fetched_at,
            "last_night_date": latest.date if latest else None,
            "last_night_occupied": latest.night if latest else None,
            "last_reported_at": latest.reported_at if latest else None,
        }
        if latest and s.capacity is not None:
            item["free_beds_last_night"] = max(s.capacity - latest.night, 0)
        items.append({k: v for k, v in item.items() if v is not None})
    return items


def snapshot_key(city_id: str, fetched: datetime, suffix: str) -> str:
    return f"occupancy/{city_id}/{fetched:%Y/%m/%d}/{fetched:%H%M%S}.{suffix}"


def handler(event, context):
    import boto3

    city_id = os.environ["CITY_ID"]
    config = cities.load(city_id)
    source = config["occupancy_source"]
    if source["type"] != "dusib":
        raise ValueError(f"unsupported occupancy source {source['type']!r}")

    fetched = datetime.now(UTC).astimezone(ZoneInfo(config["timezone"]))
    html = fetch(source["url"])
    report = dusib.parse(html)
    if not report.shelters:
        raise RuntimeError("occupancy page parsed to zero shelters; layout may have changed")

    bucket = os.environ["SNAPSHOT_BUCKET"]
    s3 = boto3.client("s3")
    s3.put_object(Bucket=bucket, Key=snapshot_key(city_id, fetched, "html"), Body=html.encode("utf-8"))
    s3.put_object(
        Bucket=bucket,
        Key=snapshot_key(city_id, fetched, "json"),
        Body=json.dumps(asdict(report), ensure_ascii=False).encode("utf-8"),
        ContentType="application/json",
    )

    table = boto3.resource("dynamodb").Table(os.environ["SHELTERS_TABLE"])
    items = shelter_items(report, city_id, fetched.isoformat())
    with table.batch_writer() as batch:
        for item in items:
            batch.put_item(Item=item)

    return {"city": city_id, "report_updated_at": report.updated_at, "shelters": len(items)}
