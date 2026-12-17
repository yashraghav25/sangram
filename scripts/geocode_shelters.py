"""Geocode DUSIB shelter names once and write src/cities/<city>_shelters_geo.json.

The occupancy report only names shelters, so locations come from Amazon
Location. Results are committed so they can be reviewed and hand-corrected.

    uvx --with boto3 python scripts/geocode_shelters.py --region ap-southeast-2
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "src"))

from common import city as cities
from common.geo import distance_m
from ingest_occupancy import app, dusib

SEARCH_AGREEMENT_KM = 3

PRECISE = {"PointAddress", "InterpolatedAddress", "Street", "Intersection", "PointOfInterest"}
AREA = {"SubBlock", "Block", "SubDistrict", "District", "PostalCode"}

_NOISE = re.compile(
    r"\b(?:ground|first|second|third|1st|2nd|3rd)\s+floor\b|\b[GFST]F\b|\bphase-?[IVX]+\b|"
    r"\b(?:for\s+)?(?:male|female|men|women|ladies|family)\b|\bde-?addiction\b|\bdrug\s+addicts?\b|"
    r"-\s*\d+(?=\s*$)",
    re.IGNORECASE,
)


def clean(name: str) -> str:
    # What follows a bracket describes who the shelter is for, not where it is,
    # and sends the geocoder to same-named organisations across the city.
    place = name.split("(")[0]
    text = _NOISE.sub(" ", place)
    text = re.sub(r"[\s,.-]+", " ", text).strip()
    return text or name


def precision(place_type: str) -> str:
    if place_type in PRECISE:
        return "street"
    if place_type in AREA:
        return "area"
    return "locality"


def _km(a: dict, b: dict) -> float:
    return distance_m(a["Position"][1], a["Position"][0], b["Position"][1], b["Position"][0]) / 1000


def ambiguous(results: list[dict]) -> bool:
    """Near-equal candidates far apart, e.g. two "Lahori Gate"s 8 km apart, both scored 1.0."""
    if len(results) < 2:
        return False
    top = results[0].get("MatchScores", {}).get("Overall", 1.0)
    return any(
        r.get("MatchScores", {}).get("Overall", 1.0) >= top - 0.05 and _km(results[0], r) > SEARCH_AGREEMENT_KM
        for r in results[1:]
    )


def best_result(client, query: str, centre: list[float]) -> tuple[dict | None, str, bool]:
    """Returns (result, method, needs_review)."""
    common = {"QueryText": query, "BiasPosition": centre, "Filter": {"IncludeCountries": ["IND"]}}
    geo = client.geocode(MaxResults=3, IntendedUse="Storage", **common)["ResultItems"]
    coded = geo[0] if geo else None
    if coded is not None and precision(coded.get("PlaceType", "")) == "street":
        return coded, "geocode", ambiguous(geo)

    found = client.search_text(MaxResults=3, IntendedUse="Storage", **common)["ResultItems"]
    searched = found[0] if found else None
    if searched is None:
        return coded, "geocode", True
    if coded is None:
        return searched, "search_text", True
    # Free-text search matches same-named shops anywhere in the city, so a
    # point result is trusted only inside the area the geocoder found.
    if _km(coded, searched) > SEARCH_AGREEMENT_KM or ambiguous(found):
        return coded, "geocode", True
    return searched, "search_text", False


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--city", default="delhi")
    parser.add_argument("--region", required=True)
    parser.add_argument("--limit", type=int)
    parser.add_argument("--html", help="saved occupancy page instead of fetching live")
    args = parser.parse_args()

    import boto3

    config = cities.load(args.city)
    centre = [config["centre"]["lon"], config["centre"]["lat"]]
    html = Path(args.html).read_text(encoding="utf-8") if args.html else app.fetch(config["occupancy_source"]["url"])
    report = dusib.parse(html)

    out_path = ROOT / "src" / "cities" / f"{args.city}_shelters_geo.json"
    existing = json.loads(out_path.read_text(encoding="utf-8")) if out_path.exists() else {}
    client = boto3.client("geo-places", region_name=args.region)

    for s in report.shelters[: args.limit]:
        if s.ns_code in existing:
            continue
        query = f"{clean(s.name)}, {config['name']}"
        item, method, needs_review = best_result(client, query, centre)
        if item is None:
            print(f"{s.ns_code} no result for {query!r}", file=sys.stderr)
            continue
        lon, lat = item["Position"]
        existing[s.ns_code] = {
            "lat": round(lat, 6),
            "lon": round(lon, 6),
            "precision": precision(item.get("PlaceType", "")),
            "place_type": item.get("PlaceType"),
            "matched": item.get("Address", {}).get("Label") or item.get("Title"),
            "query": query,
            "method": method,
            "needs_review": needs_review,
            "source": "Amazon Location Service",
        }
        flag = "REVIEW" if needs_review else ""
        print(f"{s.ns_code} {existing[s.ns_code]['precision']:8} {flag:6} {query} -> {existing[s.ns_code]['matched']}")

    out_path.write_text(
        json.dumps(dict(sorted(existing.items())), ensure_ascii=False, indent=1) + "\n", encoding="utf-8"
    )
    print(f"wrote {len(existing)} shelters to {out_path.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
