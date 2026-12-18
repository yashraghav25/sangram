from __future__ import annotations

import hashlib
import hmac
import os
import secrets
import uuid
from datetime import datetime, timedelta
from decimal import Decimal

from common.responders import Responder

CASE_TTL_DAYS = 30
OUTBOX_TTL_DAYS = 7
OUTCOMES = ("taken_to_shelter", "helped_on_spot", "refused_help", "not_found", "ambulance", "other")
MAX_NOTE = 300
RECHECK_EVENT = "asked reporter to recheck"


def new_code() -> str:
    return secrets.token_urlsafe(12)


def code_hash(code: str) -> str:
    return hashlib.sha256(code.encode()).hexdigest()


def code_matches(code: str, stored_hash: str) -> bool:
    return hmac.compare_digest(code_hash(code), stored_hash)


def to_dynamo(value):
    """DynamoDB's Python client rejects floats anywhere in an item, including inside nested maps."""
    if isinstance(value, float):
        return _dec(value)
    if isinstance(value, dict):
        return {k: to_dynamo(v) for k, v in value.items()}
    if isinstance(value, list):
        return [to_dynamo(v) for v in value]
    return value


def _dec(x: float) -> Decimal:
    return Decimal(str(round(x, 6)))


FLAGS_HI = {
    "woman": "महिला",
    "children": "साथ में बच्चे",
    "elderly": "बुज़ुर्ग",
    "injured": "चोट लगी है",
    "unresponsive": "जवाब नहीं दे रहे",
    "no_blanket": "कंबल नहीं है",
}


def describe(case: dict) -> tuple[str, str]:
    people = int(case.get("people", 1))
    where = case.get("landmark") or f"{float(case['lat']):.5f}, {float(case['lon']):.5f}"
    flags = list(case.get("flags", []))
    en = f"{people} {'person' if people == 1 else 'people'} sleeping out in the cold near {where}"
    hi = f"{where} के पास {people} व्यक्ति ठंड में बाहर सो रहे हैं"
    if flags:
        en += f" ({', '.join(flags)})"
        hi += f" ({', '.join(FLAGS_HI.get(f, f) for f in flags)})"
    return en, hi


class CaseStore:
    def __init__(self, city_id: str, table=None, sfn=None):
        import boto3

        self.city_id = city_id
        self.pk = f"CITY#{city_id}"
        self.table = table or boto3.resource("dynamodb").Table(os.environ["REPORTS_TABLE"])
        self.sfn = sfn or boto3.client("stepfunctions")

    def key(self, case_id: str) -> dict:
        return {"pk": self.pk, "sk": f"CASE#{case_id}"}

    def get(self, case_id: str) -> dict | None:
        return self.table.get_item(Key=self.key(case_id), ConsistentRead=True).get("Item")

    def create(self, case: dict, tiers: list[dict], now: datetime) -> None:
        from botocore.exceptions import ClientError

        item = self.key(case["case_id"]) | {
            "case_id": case["case_id"],
            "hotspot_id": case["hotspot_id"],
            "lat": _dec(float(case["lat"])),
            "lon": _dec(float(case["lon"])),
            "people": int(case.get("people", 1)),
            "flags": list(case.get("flags", [])),
            "landmark": case.get("landmark", ""),
            "reported_at": case["reported_at"],
            "status": "open",
            "tiers": [
                {
                    "name": t["name"],
                    "wait_seconds": t["wait_seconds"],
                    "responders": [to_dynamo(r.to_dict()) for r in t["responders"]],
                }
                for t in tiers
            ],
            "offers": {},
            "timeline": [{"at": now.isoformat(), "event": "opened"}],
            "expires_at": int((now + timedelta(days=CASE_TTL_DAYS)).timestamp()),
        }
        if case.get("photo_id"):
            item["photo_id"] = case["photo_id"]
        try:
            self.table.put_item(Item=item, ConditionExpression="attribute_not_exists(sk)")
        except ClientError as e:
            if e.response["Error"]["Code"] != "ConditionalCheckFailedException":
                raise

    def record_offer(self, case_id: str, tier_index: int, token: str, now: datetime) -> dict[str, str]:
        """Stores the task token and one hashed claim code per responder; returns the plain codes."""
        case = self.get(case_id)
        tier = case["tiers"][tier_index]
        codes = {r["id"]: new_code() for r in tier["responders"]}
        sets = ["offer_token = :t", "current_tier = :i", "timeline = list_append(timeline, :e)"]
        names, values = (
            {},
            {
                ":t": token,
                ":i": tier_index,
                ":e": [{"at": now.isoformat(), "event": f"offered to {tier['name']}"}],
            },
        )
        for n, (rid, code) in enumerate(codes.items()):
            names[f"#o{n}"] = rid
            values[f":o{n}"] = {"code_hash": code_hash(code), "tier": tier_index, "offered_at": now.isoformat()}
            sets.append(f"offers.#o{n} = :o{n}")
        kwargs = {"ExpressionAttributeNames": names} if names else {}
        self.table.update_item(
            Key=self.key(case_id), UpdateExpression="SET " + ", ".join(sets), ExpressionAttributeValues=values, **kwargs
        )
        return codes

    def set_outcome_token(self, case_id: str, token: str) -> None:
        self.table.update_item(
            Key=self.key(case_id), UpdateExpression="SET outcome_token = :t", ExpressionAttributeValues={":t": token}
        )

    def mark_rechecked(self, case_id: str, now: datetime) -> bool:
        """Flags the case for the reporter's status page; False if it is no longer open."""
        from botocore.exceptions import ClientError

        try:
            self.table.update_item(
                Key=self.key(case_id),
                UpdateExpression="SET recheck_due = :y, timeline = list_append(timeline, :e)",
                ConditionExpression="#s = :open",
                ExpressionAttributeNames={"#s": "status"},
                ExpressionAttributeValues={
                    ":y": True,
                    ":open": "open",
                    ":e": [{"at": now.isoformat(), "event": RECHECK_EVENT}],
                },
            )
            return True
        except ClientError as e:
            if e.response["Error"]["Code"] == "ConditionalCheckFailedException":
                return False
            raise

    def all_cases(self) -> list[dict]:
        from boto3.dynamodb.conditions import Key

        kwargs = {"KeyConditionExpression": Key("pk").eq(self.pk) & Key("sk").begins_with("CASE#")}
        items = []
        while True:
            page = self.table.query(**kwargs)
            items.extend(page["Items"])
            if "LastEvaluatedKey" not in page:
                return items
            kwargs["ExclusiveStartKey"] = page["LastEvaluatedKey"]

    def transition(self, case_id: str, from_status: str, to_status: str, now: datetime, event: str, **fields) -> bool:
        from botocore.exceptions import ClientError

        sets = ["#s = :to", "timeline = list_append(timeline, :e)"]
        values = {":from": from_status, ":to": to_status, ":e": [{"at": now.isoformat(), "event": event}]}
        for i, (k, v) in enumerate(fields.items()):
            sets.append(f"{k} = :f{i}")
            values[f":f{i}"] = v
        try:
            self.table.update_item(
                Key=self.key(case_id),
                UpdateExpression="SET " + ", ".join(sets),
                ConditionExpression="#s = :from",
                ExpressionAttributeNames={"#s": "status"},
                ExpressionAttributeValues=values,
            )
            return True
        except ClientError as e:
            if e.response["Error"]["Code"] == "ConditionalCheckFailedException":
                return False
            raise

    def outbox(self, case_id: str, to: Responder | dict, kind: str, en: str, hi: str, now: datetime, **extra) -> None:
        to = to.to_dict() if isinstance(to, Responder) else to
        self.table.put_item(
            Item=to_dynamo(
                {
                    "pk": self.pk,
                    "sk": f"OUTBOX#{now.isoformat()}#{uuid.uuid4().hex[:8]}",
                    "case_id": case_id,
                    "kind": kind,
                    "to": to,
                    "en": en,
                    "hi": hi,
                    "status": "not_sent" if to.get("channel", "outbox") == "outbox" else "queued",
                    "created_at": now.isoformat(),
                    "expires_at": int((now + timedelta(days=OUTBOX_TTL_DAYS)).timestamp()),
                }
                | extra
            )
        )

    def recent_outbox(self, limit: int = 50) -> list[dict]:
        from boto3.dynamodb.conditions import Key

        page = self.table.query(
            KeyConditionExpression=Key("pk").eq(self.pk) & Key("sk").begins_with("OUTBOX#"),
            ScanIndexForward=False,
            Limit=limit,
        )
        return page["Items"]

    def resume(self, token: str | None, output: dict) -> bool:
        """Completes a waiting workflow step; False if that step already timed out or finished."""
        if not token:
            return False
        import json

        try:
            self.sfn.send_task_success(taskToken=token, output=json.dumps(output))
            return True
        except (
            self.sfn.exceptions.TaskTimedOut,
            self.sfn.exceptions.InvalidToken,
            self.sfn.exceptions.TaskDoesNotExist,
        ):
            return False
