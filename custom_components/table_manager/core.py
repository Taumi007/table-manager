"""Data, opening hours and caller state."""

from __future__ import annotations

import asyncio
from collections.abc import Callable
from datetime import date, datetime, timedelta
import logging
import time
from typing import Any
from uuid import uuid4

import voluptuous as vol

from homeassistant.components import persistent_notification
from homeassistant.core import CALLBACK_TYPE, HomeAssistant, callback
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers.event import async_track_time_change, async_track_time_interval
from homeassistant.helpers.storage import Store
from homeassistant.util import dt as dt_util

from . import engine, printer, receipt
from .const import ACTIVE, DOMAIN, EVENT_CALL, EVENT_STATUS, HOURS_DAYS, STORAGE_KEY, STORAGE_VERSION

_LOGGER = logging.getLogger(__name__)


class TableError(HomeAssistantError):
    """Refused change; code is passed on to the panel."""

    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code


class TableManager:
    """Everything the panel works with."""

    def __init__(self, hass: HomeAssistant) -> None:
        self.hass = hass
        self._store: Store[dict[str, Any]] = Store(hass, STORAGE_VERSION, STORAGE_KEY, private=True, atomic_writes=True)
        self.config: dict[str, Any] = {}
        self.reservations: dict[str, dict[str, Any]] = {}
        self.hours: dict[str, Any] = {"days": {}, "error": None}
        self.call: dict[str, Any] | None = None
        self.last_webhook: str | None = None
        self.last_ignored = False  # last webhook was a call to another number
        self._last_call_id: str | None = None
        self._printed = ""  # shift that was printed automatically
        self._print_lock = asyncio.Lock()
        self._hours_at = 0.0
        self._listeners: set[Callable[[set[str]], None]] = set()
        self._unsub: list[CALLBACK_TYPE] = []

    async def async_setup(self) -> None:
        data = await self._store.async_load()
        if data:
            self.config = engine.validate_config(data["config"])
            self.reservations = {r["id"]: r for r in data["reservations"]}
            self._printed = data.get("printed", "")
        else:
            self.config = engine.default_config()
        self._prune()
        self._unsub.append(async_track_time_interval(self.hass, self._async_tick, timedelta(minutes=10)))
        self._unsub.append(async_track_time_change(self.hass, self._async_auto_print, second=0))

    async def async_unload(self) -> None:
        for unsub in self._unsub:
            unsub()
        await self._store.async_save(self._data())

    def _data(self) -> dict[str, Any]:
        return {"config": self.config, "reservations": list(self.reservations.values()), "printed": self._printed}

    # -------------------------------------------------------------- listeners
    @callback
    def add_listener(self, listener: Callable[[set[str]], None]) -> CALLBACK_TYPE:
        """listener(parts) with parts of {config, reservations, hours, call}."""
        self._listeners.add(listener)
        return lambda: self._listeners.discard(listener)

    @callback
    def _notify(self, *parts: str) -> None:
        for listener in list(self._listeners):
            listener(set(parts))

    @callback
    def _save(self, *parts: str) -> None:
        self._store.async_delay_save(self._data, 1)
        self._notify(*parts)

    async def _async_tick(self, _now: datetime) -> None:
        if self._prune():
            self._save("reservations")
        else:
            self._notify("reservations")  # sensors: day changed
        await self.async_refresh_hours()

    def _prune(self) -> bool:
        """Personal data is not kept longer than configured."""
        limit = (dt_util.now().date() - timedelta(days=self.config["keep_days"])).isoformat()
        old = [rid for rid, res in self.reservations.items() if res["d"] < limit]
        for rid in old:
            del self.reservations[rid]
        return bool(old)

    # -------------------------------------------------------------- reservations
    @callback
    def save_reservation(self, raw: dict[str, Any], force: bool = False) -> dict[str, Any]:
        """Create or change a reservation; refuses double bookings unless forced."""
        return self.save_reservations([raw], force)[0]

    @callback
    def save_reservations(self, raws: list[dict[str, Any]], force: bool = False) -> list[dict[str, Any]]:
        """Save several at once (all or nothing), e.g. to swap tables."""
        tables = {t["id"] for t in self.config["tables"]}
        try:
            new = [engine.RESERVATION(raw) for raw in raws]
        except vol.Invalid as err:
            raise TableError("invalid", f"Ungültige Angaben: {err}") from err
        result = dict(self.reservations)
        for res in new:
            if any(tid not in tables for tid in res["t"]):
                raise TableError("invalid", "Diesen Tisch gibt es nicht mehr")
            res.setdefault("id", uuid4().hex)
            result[res["id"]] = res
        if not force:
            for res in new:
                taken = engine.conflicts(self.config, list(result.values()), res)
                if taken:
                    raise TableError("conflict", f"Tisch {', '.join(taken)} ist zu dieser Zeit schon vergeben")
        old, self.reservations = self.reservations, result
        self._save("reservations")
        for res in new:
            before = old.get(res["id"])
            if before and before["st"] != res["st"]:
                # no personal data on the event bus: it ends up in logbook and database
                self.hass.bus.async_fire(EVENT_STATUS, {
                    "reservation_id": res["id"], "status": res["st"], "persons": res["p"], "table_ids": res["t"],
                    "tables": [t["n"] for t in self.config["tables"] if t["id"] in res["t"]],
                })
        return new

    @callback
    def delete_reservation(self, rid: str) -> None:
        if self.reservations.pop(rid, None) is not None:
            self._save("reservations")

    # -------------------------------------------------------------- configuration
    async def async_save_config(self, raw: dict[str, Any]) -> int:
        """Replace the configuration. rev guards against overwriting changes of another device."""
        if raw.get("rev", 0) != self.config.get("rev", 0):
            raise TableError("outdated", "Die Konfiguration wurde inzwischen auf einem anderen Gerät geändert")
        self._set_config(raw, self.reservations)
        self._save("config")
        await self.async_refresh_hours()
        return self.config["rev"]

    async def async_import(self, raw: dict[str, Any], reservations: list[dict[str, Any]] | None) -> None:
        """Import a configuration, optionally with reservations (these replace the existing ones)."""
        new = self.reservations
        if reservations is not None:
            try:
                parsed = [engine.RESERVATION(r) for r in reservations]
            except vol.Invalid as err:
                raise TableError("invalid", f"Ungültige Reservierung: {err}") from err
            new = {}
            for res in parsed:
                res.setdefault("id", uuid4().hex)
                new[res["id"]] = res
        self._set_config(raw, new)
        self.reservations = new
        self._save("config", "reservations")
        await self.async_refresh_hours()

    def _set_config(self, raw: dict[str, Any], reservations: dict[str, dict[str, Any]]) -> None:
        try:
            cfg = engine.validate_config(raw)
        except vol.Invalid as err:
            raise TableError("invalid", f"Konfiguration ungültig: {err}") from err
        tables = {t["id"] for t in cfg["tables"]}
        today = dt_util.now().date().isoformat()
        for res in reservations.values():
            if res["st"] in ACTIVE and res["d"] >= today and any(tid not in tables for tid in res["t"]):
                raise TableError("in_use", "Ein Tisch mit kommenden Reservierungen kann nicht entfernt werden")
        cfg["rev"] = self.config.get("rev", 0) + 1
        if cfg["receipt"]["auto"] != self.config["receipt"]["auto"]:
            # changing the time must not print at once: it counts from the next shift on
            self._printed = receipt.shift_key(receipt.due(self.hours["days"], dt_util.now(), cfg["receipt"]["auto"])) or self._printed
        self.config = cfg

    # -------------------------------------------------------------- opening hours
    async def async_refresh_hours(self, max_age: float = 0) -> None:
        """Read the calendar; days = {date: {iv: [[start, end]], note}} in minutes since midnight."""
        if max_age and time.monotonic() - self._hours_at < max_age:
            return
        self._hours_at = time.monotonic()
        hours = self.config["hours"]
        today = dt_util.now().date()
        days: dict[str, dict[str, Any]] = {}
        error = None
        if hours["mode"] == "manual":
            for i in range(HOURS_DAYS):
                day = today + timedelta(days=i)
                if week := hours["week"][day.weekday()]:
                    days[day.isoformat()] = {"iv": week, "note": ""}
        elif not hours["calendar"]:
            error = "Kein Kalender ausgewählt"
        else:
            begin = dt_util.start_of_local_day(today)
            try:
                result = await self.hass.services.async_call(
                    "calendar", "get_events",
                    {"entity_id": hours["calendar"], "start_date_time": begin.isoformat(),
                     "end_date_time": dt_util.start_of_local_day(today + timedelta(days=HOURS_DAYS)).isoformat()},
                    blocking=True, return_response=True)
                events = result[hours["calendar"]]["events"]
            except (HomeAssistantError, vol.Invalid, KeyError, TypeError) as err:
                error = f"Kalender {hours['calendar']} nicht lesbar"
                _LOGGER.debug("Opening hours: %s", err)
            else:
                for event in events:
                    _add_event(days, event)
        if error:
            days = self.hours["days"]  # keep the last known hours
        new = {"days": days, "error": error}
        if new != self.hours:
            self.hours = new
            self._notify("hours")

    # -------------------------------------------------------------- receipt
    def receipt(self, shift: str = "next", day: str | None = None, order: str | None = None) -> list[receipt.Line]:
        """Lines of the receipt; the next shift follows from the opening hours."""
        now = dt_util.now()
        part = receipt.next_shift(self.hours["days"], now) if shift == "next" else receipt.half_day(day or now.date().isoformat(), shift)
        return self._receipt(part, order)

    def _receipt(self, shift: dict[str, Any], order: str | None = None) -> list[receipt.Line]:
        return receipt.build(self.config, list(self.reservations.values()), shift, order or self.config["receipt"]["order"], dt_util.now())

    async def async_print(self, lines: list[receipt.Line]) -> None:
        """Send lines to the receipt printer."""
        cfg = self.config["receipt"]
        if not cfg["host"]:
            raise TableError("printer", "In den Einstellungen ist kein Bondrucker eingetragen")
        async with self._print_lock:  # the printer accepts one connection at a time
            try:
                await printer.async_send(cfg["host"], cfg["port"], receipt.escpos(lines, cfg["cols"]))
            except printer.PrinterError as err:
                raise TableError("unconfirmed" if err.sent else "printer", str(err)) from err

    async def _async_auto_print(self, _now: datetime) -> None:
        """Print shortly before a shift opens; retried every minute while the printer cannot be reached."""
        cfg = self.config["receipt"]
        if not cfg["auto"] or not cfg["host"] or self._print_lock.locked():
            return
        shift = receipt.due(self.hours["days"], dt_util.now(), cfg["auto"])
        key = receipt.shift_key(shift)
        if not shift or key == self._printed:
            return
        note = f"{DOMAIN}_receipt"
        try:
            await self.async_print(self._receipt(shift))
        except TableError as err:
            _LOGGER.warning("Receipt not printed: %s", err)
            retry = err.code == "printer"
            persistent_notification.async_create(
                self.hass, f"{err}." + (" Bis zum Beginn der Schicht wird es jede Minute wieder versucht." if retry else ""),
                "Reservierungen nicht gedruckt", note)
            if retry:
                return
        else:
            persistent_notification.async_dismiss(self.hass, note)
        self._printed = key
        self._save()

    # -------------------------------------------------------------- phone
    @callback
    def set_call(self, number: str, call_id: str | None = None) -> None:
        """A call comes in. Later messages about the same call (answered) change nothing."""
        if call_id and call_id == self._last_call_id:
            return
        self._last_call_id = call_id
        self.call = {"tel": number, "at": time.time(), "id": call_id, "ended": False}
        self._notify("call")
        self._fire_call("started")

    @callback
    def end_call(self, number: str | None, call_id: str | None = None) -> None:
        """The caller hung up; the number stays available for the configured time."""
        call = self.call
        if not call or call["ended"]:
            return
        if call_id != call["id"] if call_id and call["id"] else number not in (None, call["tel"]):
            return  # another call
        self.call = {**call, "ended": True}
        self._notify("call")
        self._fire_call("ended")

    def _fire_call(self, status: str) -> None:
        """For automations. Without the number: events end up in logbook and database."""
        today = dt_util.now().date().isoformat()
        known = any(r["st"] in ACTIVE and r["d"] >= today and engine.same_phone(r["tel"], self.call["tel"])
                    for r in self.reservations.values())
        self.hass.bus.async_fire(EVENT_CALL, {"status": status, "has_reservation": known})

    @callback
    def clear_call(self) -> None:
        self.call = None
        self._notify("call")


def _add_event(days: dict[str, dict[str, Any]], event: dict[str, Any]) -> None:
    """Add a calendar event as an opening interval of the day it starts on."""
    begin, end = event["start"], event["end"]
    note = event.get("description") or ""
    if "T" not in begin and " " not in begin:  # all-day event: open all day
        day, last = date.fromisoformat(begin), date.fromisoformat(end)
        while day < last:
            days.setdefault(day.isoformat(), {"iv": [], "note": note})["iv"].append([0, 1440])
            day += timedelta(days=1)
        return
    first = dt_util.as_local(dt_util.parse_datetime(begin, raise_on_error=True))
    final = dt_util.as_local(dt_util.parse_datetime(end, raise_on_error=True))
    stop = (final.date() - first.date()).days * 1440 + final.hour * 60 + final.minute
    entry = days.setdefault(first.date().isoformat(), {"iv": [], "note": note})
    entry["iv"].append([first.hour * 60 + first.minute, min(stop, 2880)])
    entry["iv"].sort()
    entry["note"] = entry["note"] or note


def get_manager(hass: HomeAssistant) -> TableManager:
    """Return the running manager."""
    manager = hass.data.get(DOMAIN)
    if manager is None:
        raise TableError("not_loaded", "Table Manager ist nicht eingerichtet")
    return manager
