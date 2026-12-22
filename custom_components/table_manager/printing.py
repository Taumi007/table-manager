"""Printable list of reservations (own page, so it also prints from tablets)."""

from __future__ import annotations

from datetime import date, timedelta
from html import escape
from http import HTTPStatus

from aiohttp import web

from homeassistant.components.http import KEY_HASS, HomeAssistantView

from .const import ACTIVE, DOMAIN, URL_PRINT
from .core import TableError, TableManager, get_manager

DAYS = ("Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag")
SHIFTS = {"all": "", "noon": " · Mittag", "evening": " · Abend"}
EVENING = 16 * 60

CSS = """
*{box-sizing:border-box}body{margin:0;padding:24px;background:#fff;color:#111;font:14px/1.4 Roboto,system-ui,sans-serif}
h1{font-size:21px;margin:0 0 12px}h2{font-size:16px;margin:20px 0 4px}p{margin:4px 0}section{break-inside:avoid-page}
table{border-collapse:collapse;width:100%}th{text-align:left;font-size:12px;color:#444}th,td{padding:5px 8px 5px 0;border-bottom:1px solid #bbb;vertical-align:top}
td:nth-child(-n+4){white-space:nowrap}td:last-child{white-space:nowrap}.b{font-weight:700}tr{break-inside:avoid}tfoot td{border:0;color:#444}
button{font:inherit;padding:10px 18px;margin-bottom:16px}@page{margin:12mm}@media print{body{padding:0}button{display:none}}
"""


def _day_label(day: date, year: bool = False) -> str:
    return f"{DAYS[day.weekday()]}, {day.day:02d}.{day.month:02d}.{day.year if year else ''}"


def render(tm: TableManager, first: date, span: str, shift: str, order: str, button: bool) -> str:
    """Build the page. All texts are escaped."""
    cfg = tm.config
    index = {t["id"]: i for i, t in enumerate(cfg["tables"])}
    tables = {t["id"]: t for t in cfg["tables"]}
    rooms = {r["id"]: r["name"] for r in cfg["rooms"]}
    areas = {a["id"]: a["name"] for a in cfg["areas"]}

    def place(res) -> str:
        names = []
        for table in (tables[tid] for tid in res["t"] if tid in tables):
            name = rooms[table["room"]] + (f" · {areas[table['area']]}" if table["area"] else "")
            if name not in names:
                names.append(name)
        return ", ".join(names)

    def rows(day: str) -> list[dict]:
        found = [r for r in tm.reservations.values() if r["d"] == day and r["st"] in ACTIVE
                 and (shift == "all" or (r["m"] >= EVENING) == (shift == "evening"))]
        if order == "table":
            return sorted(found, key=lambda r: (min(index.get(t, 9999) for t in r["t"]), r["m"]))
        return sorted(found, key=lambda r: (r["m"], r["name"].lower()))

    days = [first + timedelta(days=i) for i in range(7 if span == "week" else 1)]
    title = _day_label(first, True) if span == "day" else f"{_day_label(days[0])} bis {_day_label(days[-1], True)}"
    out = [f"<!DOCTYPE html><html lang='de'><head><meta charset='utf-8'><meta name='viewport' content='width=device-width'>"
           f"<title>Reservierungen {escape(title)}</title><style>{CSS}</style></head><body>"]
    if button:
        out.append("<button onclick='print()'>Drucken</button>")
    out.append(f"<h1>Reservierungen {escape(title)}{SHIFTS[shift]}</h1>")
    for day in days:
        found = rows(day.isoformat())
        out.append("<section>")
        if span == "week":
            closed = not tm.hours["error"] and day.isoformat() not in tm.hours["days"]
            out.append(f"<h2>{_day_label(day)}{' · geschlossen' if closed else ''}</h2>")
        if found:
            out.append("<table><thead><tr><th>Zeit<th>Pers.<th>Name<th>Tisch<th>Bereich<th>Wünsche<th>Telefon</tr></thead><tbody>")
            for res in found:
                cells = (f"{res['m'] // 60:02d}:{res['m'] % 60:02d}", str(res["p"]), res["name"],
                         " + ".join(tables[t]["n"] for t in res["t"] if t in tables), place(res),
                         ", ".join([*res["w"], *([res["note"]] if res["note"] else [])]), res["tel"])
                out.append("<tr>" + "".join(f"<td{' class=b' if i in (0, 2, 3) else ''}>{escape(c)}</td>" for i, c in enumerate(cells)) + "</tr>")
            out.append(f"</tbody></table><p>{len(found)} Reservierungen, {sum(r['p'] for r in found)} Gäste</p>")
        else:
            out.append("<p>Keine Reservierungen.</p>")
        out.append("</section>")
    return "".join(out) + "</body></html>"


class PrintView(HomeAssistantView):
    """The panel opens this page with a signed path."""

    url = URL_PRINT + "/{span}/{day}/{shift}/{order}/{button}"
    name = f"api:{DOMAIN}:print"

    async def get(self, request: web.Request, span: str, day: str, shift: str, order: str, button: str) -> web.Response:
        try:
            first = date.fromisoformat(day)
            tm = get_manager(request.app[KEY_HASS])
        except (ValueError, TableError):
            return web.Response(status=HTTPStatus.BAD_REQUEST)
        if span not in ("day", "week") or shift not in SHIFTS or order not in ("time", "table"):
            return web.Response(status=HTTPStatus.BAD_REQUEST)
        return web.Response(text=render(tm, first, span, shift, order, button == "1"), content_type="text/html",
                            headers={"Cache-Control": "no-store"})
