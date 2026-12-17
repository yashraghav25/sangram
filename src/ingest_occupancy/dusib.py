from __future__ import annotations

import re
from dataclasses import dataclass, field
from datetime import datetime
from html.parser import HTMLParser

_DATE = re.compile(r"\d{2}/\d{2}/\d{4}")
_NS_CODE = re.compile(r"^\d{3}[A-Z]?$")
_REPORTED = re.compile(r"On\s+(\d{2}/\d{2}/\d{4})\s+At\s+(\d{1,2}:\d{2}:\d{2}\s*[ap]m)", re.IGNORECASE)
_GROUP = re.compile(r"Group\s*:\s*(\S+)")
_UPDATED = re.compile(r"Report Last Updated on\s+\w+,\s*(\d{1,2} \w+, \d{4}) at (\d{1,2}:\d{2}:\d{2} [ap]m)")


@dataclass
class Night:
    date: str
    day: int | None
    night: int | None
    reported_at: str | None


@dataclass
class Contact:
    role: str
    organisation: str
    person: str
    phone: str


@dataclass
class Shelter:
    ns_code: str
    name: str
    category: str
    capacity: int | None
    group: str | None
    contacts: list[Contact] = field(default_factory=list)
    nights: list[Night] = field(default_factory=list)

    def latest_night(self) -> Night | None:
        reported = [n for n in self.nights if n.night is not None]
        return reported[-1] if reported else None


@dataclass
class Report:
    updated_at: str | None
    dates: list[str]
    shelters: list[Shelter]


class _Cell:
    def __init__(self, colspan: int):
        self.colspan = colspan
        self.text = ""
        self.link_text: str | None = None
        self.titles: list[str] = []


class _Row:
    def __init__(self):
        self.cells: list[_Cell] = []
        self.contacts: list[list[str]] = []


class _TableParser(HTMLParser):
    """Collects rows of every top-level table.

    Each shelter's name cell hides a popup with a nested contacts table, so
    rows and cells are tracked per table depth instead of flattening them.
    """

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.rows: list[_Row] = []
        self.depth = 0
        self.row: _Row | None = None
        self.cell: _Cell | None = None
        self.in_link = False
        self.inner_row: list[str] | None = None
        self.inner_cell: str | None = None
        self.text_chunks: list[str] = []

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "table":
            self.depth += 1
        elif tag == "tr":
            if self.depth == 1:
                self.row = _Row()
            elif self.depth == 2 and self.row is not None:
                self.inner_row = []
        elif tag in ("td", "th"):
            if self.depth == 1 and self.row is not None:
                self.cell = _Cell(int(a.get("colspan") or 1))
            elif self.depth == 2 and self.inner_row is not None:
                self.inner_cell = ""
        elif tag == "a" and self.cell is not None and self.depth == 1 and self.cell.link_text is None:
            self.in_link = True
            self.cell.link_text = ""
        elif tag == "span" and self.cell is not None and a.get("title"):
            self.cell.titles.append(a["title"])

    def handle_endtag(self, tag):
        if tag == "table":
            self.depth -= 1
        elif tag == "a":
            self.in_link = False
        elif tag in ("td", "th"):
            if self.depth == 1 and self.cell is not None and self.row is not None:
                self.row.cells.append(self.cell)
                self.cell = None
            elif self.depth == 2 and self.inner_cell is not None and self.inner_row is not None:
                self.inner_row.append(" ".join(self.inner_cell.split()))
                self.inner_cell = None
        elif tag == "tr":
            if self.depth == 1 and self.row is not None:
                self.rows.append(self.row)
                self.row = None
            elif self.depth == 2 and self.inner_row is not None and self.row is not None:
                self.row.contacts.append(self.inner_row)
                self.inner_row = None

    def handle_data(self, data):
        self.text_chunks.append(data)
        if self.depth == 2 and self.inner_cell is not None:
            self.inner_cell += data
        elif self.cell is not None:
            self.cell.text += data
            if self.in_link:
                self.cell.link_text += data


def _int(text: str) -> int | None:
    text = text.strip()
    return int(text) if text.isdigit() else None


def _reported_at(titles: list[str]) -> str | None:
    for t in titles:
        m = _REPORTED.search(t)
        if m:
            when = datetime.strptime(f"{m.group(1)} {m.group(2).upper()}", "%d/%m/%Y %I:%M:%S %p")
            return when.isoformat()
    return None


def _iso_date(ddmmyyyy: str) -> str:
    return datetime.strptime(ddmmyyyy, "%d/%m/%Y").date().isoformat()


def parse(html: str) -> Report:
    p = _TableParser()
    p.feed(html)

    dates: list[str] = []
    category = ""
    shelters: list[Shelter] = []
    for row in p.rows:
        texts = [" ".join(c.text.split()) for c in row.cells]
        if not dates and any(_DATE.fullmatch(t) for t in texts):
            dates = [_iso_date(t) for t in texts if _DATE.fullmatch(t)]
            continue
        if len(row.cells) == 1 and row.cells[0].colspan > 1:
            category = texts[0].upper()
            continue
        # The per-category footer rows also have a 3-digit second column
        # (shelter count), so the serial number is what marks a real shelter.
        if len(texts) < 4 or not texts[0].isdigit() or not _NS_CODE.match(texts[1]):
            continue

        values = row.cells[4:]
        nights = []
        for i, date in enumerate(dates):
            if 2 * i + 1 >= len(values):
                break
            day_cell, night_cell = values[2 * i], values[2 * i + 1]
            nights.append(
                Night(
                    date=date,
                    day=_int(day_cell.text),
                    night=_int(night_cell.text),
                    reported_at=_reported_at(night_cell.titles or day_cell.titles),
                )
            )

        group = _GROUP.search(row.cells[2].text)
        shelters.append(
            Shelter(
                ns_code=texts[1],
                name=" ".join((row.cells[2].link_text or texts[2]).split()),
                category=category,
                capacity=_int(texts[3]),
                group=group.group(1) if group else None,
                contacts=[Contact(*c) for c in row.contacts if len(c) == 4 and c[0] in ("HRC", "Agency", "Division")],
                nights=nights,
            )
        )

    updated = _UPDATED.search(" ".join("".join(p.text_chunks).split()))
    updated_at = None
    if updated:
        updated_at = datetime.strptime(
            f"{updated.group(1)} {updated.group(2).upper()}", "%d %b, %Y %I:%M:%S %p"
        ).isoformat()
    return Report(updated_at=updated_at, dates=dates, shelters=shelters)
