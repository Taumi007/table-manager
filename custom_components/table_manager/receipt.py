"""Receipt with the reservations of a shift: content and ESC/POS data. Pure logic, no Home Assistant imports."""

from __future__ import annotations

from datetime import date, datetime, timedelta
import re
import textwrap
from typing import Any
import unicodedata

from .const import ACTIVE

DAYS = ("Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag")
EVENING = 16 * 60
SHIFTS = ("next", "all", "noon", "evening")

type Line = tuple[str, str]  # style, text; styles: t title, c centered, h tall and bold, b bold, "" normal, - rule


def _hm(minute: int) -> str:
    return f"{minute // 60 % 24:02d}:{minute % 60:02d}"


# ------------------------------------------------------------------ shifts
def shifts_of(days: dict[str, dict[str, Any]], day: str) -> list[dict[str, Any]]:
    """Shifts of a day. from/to also cover reservations shortly before or after the opening hours."""
    merged: list[list[int]] = []
    for begin, end in sorted(days.get(day, {}).get("iv", [])):
        if merged and begin <= merged[-1][1]:
            merged[-1][1] = max(merged[-1][1], end)
        else:
            merged.append([begin, end])
    before = (date.fromisoformat(day) - timedelta(days=1)).isoformat()
    # what is left of last night belongs to the shift of the evening before
    start = max([0, *(end - 1440 for _, end in days.get(before, {}).get("iv", []) if end < 2880)])
    out = []
    for i, (begin, end) in enumerate(merged):
        last = i == len(merged) - 1
        stop = max(1440, end) if last else (end + merged[i + 1][0]) // 2
        name = "" if len(merged) == 1 else "Abend" if begin >= EVENING else "Mittag"
        out.append({"d": day, "begin": begin, "end": end, "from": start, "to": stop,
                    "label": f"{name}{', ' if name else ''}{_hm(begin)} bis {_hm(end)}"})
        start = stop
    return out


def next_shift(days: dict[str, dict[str, Any]], now: datetime) -> dict[str, Any]:
    """The running or the next shift; without opening hours the current half of the day."""
    today = now.date()
    for day in sorted(days):
        for shift in shifts_of(days, day):
            if (date.fromisoformat(day) - today).days * 1440 + shift["end"] > now.hour * 60 + now.minute:
                return shift
    return half_day(today.isoformat(), "evening" if now.hour * 60 >= EVENING else "noon")


def half_day(day: str, shift: str) -> dict[str, Any]:
    """Fixed selection: whole day, noon or evening."""
    begin, end = {"all": (0, 1440), "noon": (0, EVENING), "evening": (EVENING, 1440)}[shift]
    return {"d": day, "from": begin, "to": end, "label": {"all": "", "noon": "Mittag", "evening": "Abend"}[shift]}


def due(days: dict[str, dict[str, Any]], now: datetime, lead: int) -> dict[str, Any] | None:
    """The shift that opens within the next lead minutes."""
    for offset in (0, 1):
        day = (now.date() + timedelta(days=offset)).isoformat()
        for shift in shifts_of(days, day):
            left = offset * 1440 + shift["begin"] - now.hour * 60 - now.minute
            if 0 < left <= lead:
                return shift
    return None


def shift_key(shift: dict[str, Any] | None) -> str:
    return f"{shift['d']}/{shift['begin']}" if shift else ""


# ------------------------------------------------------------------ content
def build(cfg: dict[str, Any], reservations: list[dict[str, Any]], shift: dict[str, Any], order: str, now: datetime) -> list[Line]:
    """Lines of the receipt, wrapped to the width of the paper."""
    cols, tel = cfg["receipt"]["cols"], cfg["receipt"]["tel"]
    index = {t["id"]: i for i, t in enumerate(cfg["tables"])}
    tables = {t["id"]: t for t in cfg["tables"]}
    rooms = {r["id"]: r["name"] for r in cfg["rooms"]}
    areas = {a["id"]: a["name"] for a in cfg["areas"]}
    first = date.fromisoformat(shift["d"])

    found = []
    for res in reservations:
        minute = res["m"] + (date.fromisoformat(res["d"]) - first).days * 1440
        if res["st"] in ACTIVE and shift["from"] <= minute < shift["to"]:
            found.append((minute, res))
    if order == "table":
        found.sort(key=lambda x: (min(index.get(t, 9999) for t in x[1]["t"]), x[0]))
    else:
        found.sort(key=lambda x: (x[0], x[1]["name"].lower()))

    out: list[Line] = []

    def add(style: str, text: str) -> None:
        text = re.sub(r"[\r\n\t]+", " ", text).strip()
        out.extend((style, part) for part in textwrap.wrap(text, cols))

    add("t", "Reservierungen")
    add("c", f"{DAYS[first.weekday()]}, {first:%d.%m.%Y}")
    add("c", shift["label"])
    out.append(("-", ""))
    for _, res in found:
        used = [tables[t] for t in res["t"] if t in tables]
        add("h", f"{_hm(res['m'])}  {res['p']} P  Tisch {' + '.join(t['n'] for t in used)}")
        add("b", res["name"] + (" (schon da)" if res["st"] == "here" else ""))
        add("", ", ".join(dict.fromkeys(rooms[t["room"]] + (f" · {areas[t['area']]}" if t["area"] else "") for t in used)))
        add("", ", ".join(res["w"]))
        add("", res["note"])
        if tel and res["tel"]:
            add("", f"Tel. {res['tel']}")
        out.append(("-", ""))
    if found:
        add("b", f"{len(found)} {'Reservierung' if len(found) == 1 else 'Reservierungen'}, {sum(r['p'] for _, r in found)} Gäste")
    else:
        add("c", "Keine Reservierungen")
    add("", f"Gedruckt am {now:%d.%m.%Y um %H:%M}")
    return out


def test_lines(cols: int) -> list[Line]:
    """Shows width and umlauts."""
    return [("t", "Testbon"), ("c", "Table Manager"), ("-", ""), ("h", "19:00  4 P  Tisch 1 + 2"), ("b", "ÄÖÜ äöü ß é è š č ć ž ğ ş"),
            ("", ("1234567890" * 6)[:cols]), ("", "Passt die Zahlenreihe genau in eine"), ("", "Zeile, stimmt die Papierbreite."), ("-", "")]


# ------------------------------------------------------------------ ESC/POS
INIT = b"\x1b@"
CUT = b"\x1dV\x42\x00"  # feed to the cutter, then cut
# numbers of the code pages for ESC t: western Europe with euro sign, central Europe, Turkish
PAGES = (("cp858", 19), ("cp852", 18), ("cp857", 13))
STYLES = {"t": (1, 0x11, 1), "c": (1, 0x00, 0), "h": (0, 0x01, 1), "b": (0, 0x00, 1), "": (0, 0x00, 0), "-": (0, 0x00, 0)}  # align, size, bold
REPLACE = str.maketrans({"–": "-", "—": "-", "‘": "'", "’": "'", "‚": "'", "“": '"', "”": '"', "„": '"', "…": "..."})


def encode(text: str) -> bytes:
    """Text in the code pages of the printer. Control characters are dropped, they would be commands."""
    out, page = b"", 0
    for char in unicodedata.normalize("NFC", text.translate(REPLACE)):
        if unicodedata.category(char)[0] == "C":
            continue
        if char.isascii():
            out += char.encode()
            continue
        for i in (page, *range(len(PAGES))):
            try:
                raw = char.encode(PAGES[i][0])
            except UnicodeEncodeError:
                continue
            if i != page:
                page = i
                out += bytes((0x1B, 0x74, PAGES[i][1]))
            out += raw
            break
        else:
            plain = "".join(c for c in unicodedata.normalize("NFKD", char) if c.isascii())
            out += (plain or "?").encode()
    return out + (bytes((0x1B, 0x74, PAGES[0][1])) if page else b"")


def escpos(lines: list[Line], cols: int) -> bytes:
    out = INIT + bytes((0x1B, 0x74, PAGES[0][1]))
    for style, text in lines:
        align, size, bold = STYLES[style]
        out += bytes((0x1B, 0x61, align, 0x1D, 0x21, size, 0x1B, 0x45, bold))
        out += (b"-" * cols if style == "-" else encode(text)) + b"\n"
    return out + b"\x1d!\x00\x1bE\x00" + CUT
