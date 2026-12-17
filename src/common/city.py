import json
from functools import cache
from pathlib import Path

_CITIES = Path(__file__).resolve().parent.parent / "cities"


@cache
def load(city_id: str) -> dict:
    path = _CITIES / f"{city_id}.json"
    if not path.is_file():
        raise KeyError(f"no city config for {city_id!r}")
    return json.loads(path.read_text(encoding="utf-8"))
