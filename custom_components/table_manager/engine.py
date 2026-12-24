"""Pure logic: validation, conflicts, phone numbers. No Home Assistant imports."""

from __future__ import annotations

from datetime import date, datetime, timedelta
import re
from typing import Any

import voluptuous as vol

from .const import ACTIVE, STATES

ID = vol.All(str, vol.Match(r"^[A-Za-z0-9_-]{1,40}$"))
NUM = vol.All(vol.Coerce(float), vol.Range(min=-20000, max=20000))
SIZE = vol.All(vol.Coerce(float), vol.Range(min=20, max=20000))
NAME = vol.All(str, vol.Strip, vol.Length(min=1, max=60))


def valid_date(value: Any) -> str:
    if not isinstance(value, str) or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", value):
        raise vol.Invalid("invalid date")
    try:
        date.fromisoformat(value)
    except ValueError as err:
        raise vol.Invalid("invalid date") from err
    return value


def _int(low: int, high: int):
    return vol.All(vol.Coerce(int), vol.Range(min=low, max=high))


INTERVAL = vol.ExactSequence([_int(0, 1440), _int(0, 2880)])

RESERVATION = vol.Schema({
    vol.Optional("id"): ID,
    vol.Required("d"): valid_date,
    vol.Required("m"): _int(0, 1439),
    vol.Required("dur"): _int(5, 1440),
    vol.Required("p"): _int(1, 999),
    vol.Required("name"): vol.All(str, vol.Strip, vol.Length(min=1, max=100)),
    vol.Optional("tel", default=""): vol.All(str, vol.Strip, vol.Length(max=40)),
    vol.Required("t"): vol.All([ID], vol.Length(min=1, max=200), vol.Unique()),
    vol.Optional("st", default="res"): vol.In(STATES),
    vol.Optional("w", default=list): vol.All([vol.All(str, vol.Length(max=60))], vol.Length(max=30)),
    vol.Optional("note", default=""): vol.All(str, vol.Length(max=500)),
}, extra=vol.REMOVE_EXTRA)

CONFIG = vol.Schema({
    vol.Optional("rev", default=0): int,
    vol.Required("rooms"): [vol.Schema({
        vol.Required("id"): ID, vol.Required("name"): NAME, vol.Required("x"): NUM, vol.Required("y"): NUM,
        vol.Required("w"): SIZE, vol.Required("h"): SIZE, vol.Optional("on", default=True): bool,
    }, extra=vol.REMOVE_EXTRA)],
    vol.Required("areas"): [vol.Schema({
        vol.Required("id"): ID, vol.Required("room"): ID, vol.Required("name"): NAME, vol.Required("x"): NUM,
        vol.Required("y"): NUM, vol.Required("w"): SIZE, vol.Required("h"): SIZE,
    }, extra=vol.REMOVE_EXTRA)],
    vol.Required("tables"): [vol.Schema({
        vol.Required("id"): ID, vol.Required("n"): NAME, vol.Required("room"): ID,
        vol.Optional("area", default=None): vol.Any(None, ID),
        vol.Required("shape"): vol.In(["square", "rect", "round", "seats"]), vol.Required("seats"): _int(1, 99),
        vol.Required("x"): NUM, vol.Required("y"): NUM, vol.Optional("rot", default=False): bool,
    }, extra=vol.REMOVE_EXTRA)],
    vol.Optional("combos", default=list): [vol.Schema({
        vol.Required("t"): vol.All([ID], vol.Length(min=2), vol.Unique()), vol.Optional("max", default=0): _int(0, 999),
        vol.Optional("all", default=False): vol.Boolean(), vol.Optional("name", default=""): vol.All(str, vol.Length(max=60)),
    }, extra=vol.REMOVE_EXTRA)],
    # order in which areas (or rooms) are suggested: [id, suggest automatically]
    vol.Optional("prio", default=list): [vol.ExactSequence([ID, vol.Boolean()])],
    # stay in minutes by party size: [up to persons, minutes]
    vol.Optional("dur", default=lambda: [[2, 105], [4, 120], [8, 150], [999, 180]]):
        vol.All([vol.ExactSequence([_int(1, 999), _int(15, 720)])], vol.Length(min=1)),
    vol.Optional("buf", default=0): _int(0, 120),
    vol.Optional("wishes", default=lambda: ["Kinderstuhl", "Hund", "Geburtstag", "Ruhiger Platz", "Rollstuhl"]):
        vol.All([NAME], vol.Length(max=30)),
    vol.Optional("hours", default=dict): vol.Schema({
        vol.Optional("mode", default="manual"): vol.In(["calendar", "manual"]),
        vol.Optional("calendar", default=""): vol.Any("", vol.Match(r"^calendar\.[a-z0-9_]+$")),
        # monday first
        vol.Optional("week", default=lambda: [[[690, 840], [1020, 1320]] for _ in range(7)]):
            vol.All([[INTERVAL]], vol.Length(min=7, max=7)),
    }, extra=vol.REMOVE_EXTRA),
    vol.Optional("call", default=dict): vol.Schema({
        vol.Optional("minutes", default=5): _int(1, 60),
        vol.Optional("field", default=""): vol.All(str, vol.Strip, vol.Length(max=100)),
        # only calls to these numbers count; empty: all calls
        vol.Optional("dialed", default=list): vol.All([vol.All(str, vol.Strip, vol.Match(r"^[+\d\s()/.\-]*\d[+\d\s()/.\-]*$"), vol.Length(max=30))], vol.Length(max=20)),
    }, extra=vol.REMOVE_EXTRA),
    # receipt printer (ESC/POS over the network); auto: minutes before a shift opens, 0 is off
    vol.Optional("receipt", default=dict): vol.Schema({
        vol.Optional("host", default=""): vol.All(str, vol.Strip, vol.Match(r"^([A-Za-z0-9]([A-Za-z0-9._:-]{0,251}[A-Za-z0-9])?)?$")),
        vol.Optional("port", default=9100): _int(1, 65535),
        vol.Optional("cols", default=42): vol.All(vol.Coerce(int), vol.In([32, 42, 48])),
        vol.Optional("tel", default=False): bool,
        vol.Optional("order", default="time"): vol.In(["time", "table"]),
        vol.Optional("auto", default=0): _int(0, 240),
    }, extra=vol.REMOVE_EXTRA),
    vol.Optional("keep_days", default=90): _int(1, 3650),
}, extra=vol.REMOVE_EXTRA)


def validate_config(raw: dict[str, Any]) -> dict[str, Any]:
    """Validate a configuration incl. references; raises vol.Invalid."""
    cfg = CONFIG(raw)
    rooms = {r["id"] for r in cfg["rooms"]}
    areas = {a["id"]: a["room"] for a in cfg["areas"]}
    tables = {t["id"] for t in cfg["tables"]}
    if not rooms:
        raise vol.Invalid("Mindestens ein Raum ist nötig")
    for key in ("rooms", "areas", "tables"):
        if len({o["id"] for o in cfg[key]}) != len(cfg[key]):
            raise vol.Invalid(f"Doppelte ID ({key})")
    if rooms & set(areas):
        raise vol.Invalid("Raum und Bereich mit gleicher ID")
    names = [t["n"].lower() for t in cfg["tables"]]
    if len(set(names)) != len(names):
        raise vol.Invalid("Tischnummer doppelt vergeben")
    if any(room not in rooms for room in areas.values()):
        raise vol.Invalid("Bereich ohne Raum")
    for table in cfg["tables"]:
        if table["room"] not in rooms:
            raise vol.Invalid(f"Tisch {table['n']}: Raum fehlt")
        if table["area"] is not None and areas.get(table["area"]) != table["room"]:
            raise vol.Invalid(f"Tisch {table['n']}: Bereich passt nicht zum Raum")
    if any(tid not in tables for combo in cfg["combos"] for tid in combo["t"]):
        raise vol.Invalid("Kombination mit unbekanntem Tisch")
    # every room/area has exactly one place in the order of suggestions
    seen: dict[str, bool] = {}
    for key, auto in cfg["prio"]:
        if key in rooms or key in areas:
            seen.setdefault(key, auto)
    for key in [*areas, *(r["id"] for r in cfg["rooms"])]:
        seen.setdefault(key, True)
    cfg["prio"] = [[key, auto] for key, auto in seen.items()]
    cfg["dur"].sort()
    return cfg


def default_config() -> dict[str, Any]:
    """Neutral example so that the panel is usable right after the installation."""
    def table(number: int, shape: str, seats: int, x: int, y: int) -> dict[str, Any]:
        return {"id": f"t{number}", "n": str(number), "room": "r1", "area": "a1", "shape": shape, "seats": seats, "x": x, "y": y}

    return validate_config({
        "rooms": [{"id": "r1", "name": "Gastraum", "x": 0, "y": 0, "w": 500, "h": 300}],
        "areas": [{"id": "a1", "room": "r1", "name": "Bereich 1", "x": 10, "y": 34, "w": 480, "h": 256}],
        "tables": [table(1, "square", 2, 80, 100), table(2, "square", 4, 190, 100), table(3, "round", 6, 320, 110),
                   table(4, "rect", 4, 90, 220), table(5, "rect", 4, 190, 220)],
        "combos": [{"t": ["t4", "t5"]}],
    })


def start_of(res: dict[str, Any]) -> datetime:
    """Naive local start."""
    return datetime.fromisoformat(res["d"]) + timedelta(minutes=res["m"])


def conflicts(cfg: dict[str, Any], reservations: list[dict[str, Any]], res: dict[str, Any]) -> list[str]:
    """Numbers of the tables which are already taken at that time (also across midnight)."""
    if res["st"] not in ACTIVE:
        return []
    tables = {t["id"]: t for t in cfg["tables"]}
    buf = timedelta(minutes=cfg["buf"])
    begin, end = start_of(res), start_of(res) + timedelta(minutes=res["dur"])
    others = [o for o in reservations if o["id"] != res.get("id") and o["st"] in ACTIVE
              and start_of(o) < end + buf and start_of(o) + timedelta(minutes=o["dur"]) + buf > begin]
    out = []
    for tid in res["t"]:
        table = tables[tid]
        here = [o for o in others if tid in o["t"]]
        if table["shape"] == "seats":  # single seats (counter): shared until all seats are taken
            if here and sum(o["p"] for o in here) + res["p"] > table["seats"]:
                out.append(table["n"])
        elif here:
            out.append(table["n"])
    return out


# ------------------------------------------------------------------ caller number from an arbitrary webhook payload
_CALLER = re.compile(r"caller|^from|remote|^ani$|clid|phone|number|^tel|^cli$", re.I)
_CALLEE = re.compile(r"callee|called|^to$|^to_|dest|dialed|recipient|extension|name|time|date|^did|uuid|(^|_)id$", re.I)


def phone(value: Any) -> str | None:
    """Return the cleaned number if value looks like a phone number."""
    if isinstance(value, bool) or not isinstance(value, (str, int)):
        return None
    text = re.sub(r"^(sip|tel):", "", str(value).strip(), flags=re.I).split("@")[0].strip()
    if not re.fullmatch(r"\+?[\d\s()/.\-]{5,30}", text) or not 5 <= len(re.sub(r"\D", "", text)) <= 16:
        return None
    return re.sub(r"\s+", " ", text)


def _walk(value: Any, path: tuple[str, ...] = ()):
    if isinstance(value, dict):
        for key, val in value.items():
            yield from _walk(val, (*path, str(key)))
    elif isinstance(value, list):
        for val in value:
            yield from _walk(val, path)
    else:
        yield path, value


def caller_number(payload: Any, field: str = "") -> str | None:
    """Find the caller in a payload. field = explicit (dotted) name, else a guess by field names."""
    flat = list(_walk(payload))
    if field:
        for path, value in flat:
            if ".".join(path).lower() == field.lower() or (path and path[-1].lower() == field.lower()):
                return phone(value)
        return None
    if any(path and path[-1].lower() in ("direction", "call_direction") and str(value).lower().startswith("out") for path, value in flat):
        return None
    best: tuple[int, str] | None = None
    for path, value in flat:
        number = phone(value)
        if not number or any(_CALLEE.search(part) for part in path):
            continue
        rank = 2 if any(re.search(r"caller|^from|remote", part, re.I) for part in path) else 1 if _CALLER.search(path[-1]) else 0
        if rank and (best is None or rank > best[0]):
            best = (rank, number)
    return best[1] if best else None


def same_phone(one: Any, two: Any) -> bool:
    """Compare numbers regardless of notation and country code (like samePhone in logic.js)."""
    a, b = (re.sub(r"\D", "", str(x or "")) for x in (one, two))
    return len(a) > 5 and len(b) > 5 and (a == b or (len(a) > 8 and len(b) > 8 and a[-9:] == b[-9:]))


_DIALED = re.compile(r"callee|called|^to$|^to_|dest|dialed|^did", re.I)
_NOT_DIALED = re.compile(r"name|time|date|(^|_)id$|uuid", re.I)


def dialed_numbers(payload: Any) -> list[str]:
    """Called numbers in a payload; extensions such as 0002 count, too."""
    out = []
    for path, value in _walk(payload):
        if isinstance(value, bool) or not isinstance(value, (str, int)):
            continue
        if any(_DIALED.search(part) for part in path) and not _NOT_DIALED.search(path[-1]):
            text = re.sub(r"^(sip|tel):", "", str(value).strip(), flags=re.I).split("@")[0].strip()
            if re.fullmatch(r"\+?[\d\s()/.\-]{1,30}", text) and re.search(r"\d", text):
                out.append(text)
    return out


def dialed_matches(payload: Any, wanted: list[str]) -> bool:
    """Whether one of the wanted numbers was called. +43 5552 1234, 0043 5552 1234 and 05552 1234 are the same."""
    if not wanted:
        return True
    for number in dialed_numbers(payload):
        for want in wanted:
            a, b = re.sub(r"\D", "", number), re.sub(r"\D", "", want)
            if a == b:
                return True
            a, b = sorted((a.lstrip("0"), b.lstrip("0")), key=len)
            if len(a) >= 6 and b.endswith(a):
                return True
    return False


_STATE_KEYS = {"event", "event_type", "type", "state", "status", "call_state", "call_status"}
_ENDED = re.compile(r"(^|[^a-z])(completed?|cancell?ed|cancel|end(ed)?|hang_?up|hung_?up|failed|missed|terminated|disconnected|finished)([^a-z]|$)")


def call_info(payload: Any) -> tuple[str | None, bool]:
    """Id of the call, if there is one, and whether the payload reports its end."""
    call_id, ended = None, False
    for path, value in _walk(payload):
        key = path[-1].lower() if path else ""
        if key in ("call_id", "callid", "call_uuid") and value:
            call_id = call_id or str(value)
        elif key in _STATE_KEYS and isinstance(value, str):
            ended = ended or bool(_ENDED.search(re.sub(r"([a-z])([A-Z])", r"\1_\2", value).lower()))
    return call_id, ended
