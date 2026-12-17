"""Build src/cities/delhi_rescue_teams.json from the transcribed DUSIB rescue-team list.

Source: https://delhishelterboard.in/main/wp-content/uploads/2026/11/Rescue-Teams-2026-27.pdf
The PDF is a scanned image, so scripts/data/delhi_rescue_teams_2026-27.csv is a
hand transcription; its `uncertain` column names fields that could not be read
with confidence.

    uvx python scripts/build_rescue_teams.py
"""

from __future__ import annotations

import argparse
import csv
import json
import math
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "src"))

from common import city as cities
from common.geo import distance_m
from common.responders import Responder
from ingest_occupancy import dusib

CITY_ID = "delhi"
CSV_PATH = ROOT / "scripts" / "data" / "delhi_rescue_teams_2026-27.csv"
OCCUPANCY_HTML = ROOT / "tests" / "fixtures" / "dusib_occupancy_2026-12-17.html"
OUT_PATH = ROOT / "src" / "cities" / f"{CITY_ID}_rescue_teams.json"
SOURCE = "DUSIB Rescue-Teams-2026-27.pdf (transcribed from scanned image; verify before use)"

_PHONE = re.compile(r"\d[\d ]{8,}\d")
_AGENCY_PREFIX = re.compile(r"^M/s\s+", re.IGNORECASE)


def split_contact(text: str) -> tuple[str, str | None]:
    m = _PHONE.search(text)
    if m is None:
        return text.strip(), None
    phone = m.group().replace(" ", "")
    name = text[: m.start()].strip(" -–(")
    return name, phone if len(phone) == 10 else None


def cluster_points(occupancy_html: Path, geo: dict) -> dict[str, list[tuple[float, float]]]:
    report = dusib.parse(occupancy_html.read_text(encoding="utf-8"))
    points: dict[str, list[tuple[float, float]]] = {}
    for s in report.shelters:
        where = geo.get(s.ns_code)
        # A flagged geocode can sit kilometres off and would drag the centroid and inflate the radius.
        if s.group is None or where is None or where["needs_review"]:
            continue
        points.setdefault(s.group, []).append((where["lat"], where["lon"]))
    return points


def coverage(points: list[tuple[float, float]]) -> tuple[float, float, int]:
    lat = sum(p[0] for p in points) / len(points)
    lon = sum(p[1] for p in points) / len(points)
    farthest = max(distance_m(lat, lon, p[0], p[1]) for p in points)
    return round(lat, 5), round(lon, 5), math.ceil(farthest / 100) * 100


def team(row: dict, points: dict[str, list[tuple[float, float]]]) -> Responder:
    group = f"Cluster-{row['cluster_no']}"
    person, phone = split_contact(row["coordinator"])
    # A misread digit would put the operator through to a stranger, so an uncertain number is dropped.
    if "coordinator" in row["uncertain"].split(";"):
        phone = None
    lat = lon = radius = None
    if points.get(group):
        lat, lon, radius = coverage(points[group])
    return Responder(
        id=f"rescue_team#{group.lower()}",
        tier="rescue_team",
        name=f"{person} (coordinator, rescue van {row['vehicle_no']})",
        phone=phone,
        org=_AGENCY_PREFIX.sub("", row["shelter_management_agency"]),
        area=group,
        lat=lat,
        lon=lon,
        radius_m=radius,
        source=SOURCE,
    )


def control_room(config: dict) -> Responder:
    helpline = config["shelter_helpline"]
    return Responder(
        id=f"control_room#{config['id']}",
        tier="control_room",
        name=helpline["name"],
        phone=helpline["phone"],
        org=config["rescue_vans"]["operator"],
        area=config["name"],
        source=f"src/cities/{config['id']}.json (shelter_helpline)",
    )


def build(csv_path: Path = CSV_PATH, occupancy_html: Path = OCCUPANCY_HTML) -> list[dict]:
    geo = json.loads((ROOT / "src" / "cities" / f"{CITY_ID}_shelters_geo.json").read_text(encoding="utf-8"))
    points = cluster_points(occupancy_html, geo)
    with csv_path.open(encoding="utf-8", newline="") as f:
        teams = [team(row, points) for row in csv.DictReader(f)]
    return [r.to_dict() for r in [*teams, control_room(cities.load(CITY_ID))]]


def render(responders: list[dict]) -> str:
    return json.dumps(responders, indent=1, ensure_ascii=False) + "\n"


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--csv", type=Path, default=CSV_PATH)
    parser.add_argument("--occupancy-html", type=Path, default=OCCUPANCY_HTML)
    parser.add_argument("--out", type=Path, default=OUT_PATH)
    args = parser.parse_args()
    responders = build(args.csv, args.occupancy_html)
    args.out.write_text(render(responders), encoding="utf-8", newline="\n")
    print(f"wrote {len(responders)} responders to {args.out}")


if __name__ == "__main__":
    main()
