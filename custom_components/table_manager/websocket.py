"""WebSocket commands of the panel. Staff may handle reservations, the configuration is admin-only."""

from __future__ import annotations

from collections.abc import Callable
import functools
import time
from typing import Any

import voluptuous as vol

from homeassistant.components import webhook, websocket_api
from homeassistant.core import HomeAssistant, callback
from homeassistant.util import dt as dt_util

from .const import DOMAIN, VERSION
from .core import TableError, TableManager, get_manager
from .engine import valid_date
from .receipt import SHIFTS, test_lines


@callback
def async_register(hass: HomeAssistant) -> None:
    for handler in (ws_subscribe, ws_save, ws_delete, ws_clear_call, ws_config, ws_import, ws_webhook, ws_receipt):
        websocket_api.async_register_command(hass, handler)


def _errors(func: Callable) -> Callable:
    """Send refused changes as readable errors."""
    @functools.wraps(func)
    async def wrapper(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
        try:
            await func(hass, connection, msg)
        except TableError as err:
            connection.send_error(msg["id"], err.code, str(err))
    return wrapper


def _payload(tm: TableManager, parts: set[str]) -> dict[str, Any]:
    out: dict[str, Any] = {}
    if "config" in parts:
        out["config"] = tm.config
    if "reservations" in parts:
        out["reservations"] = list(tm.reservations.values())
    if "hours" in parts:
        out["hours"] = tm.hours
    if "call" in parts:
        # age instead of a timestamp: tablets' clocks may be wrong
        out["call"] = {"tel": tm.call["tel"], "age": time.time() - tm.call["at"], "key": tm.call["at"], "ended": tm.call["ended"]} if tm.call else None
    return out


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/subscribe"})
@websocket_api.async_response
@_errors
async def ws_subscribe(hass, connection, msg) -> None:
    """Send everything once, then only the changed parts."""
    tm = get_manager(hass)
    await tm.async_refresh_hours(max_age=60)

    @callback
    def _changed(parts: set[str]) -> None:
        connection.send_message(websocket_api.event_message(msg["id"], _payload(tm, parts)))

    connection.subscriptions[msg["id"]] = tm.add_listener(_changed)
    connection.send_result(msg["id"])
    connection.send_message(websocket_api.event_message(msg["id"], {
        **_payload(tm, {"config", "reservations", "hours", "call"}),
        "version": VERSION, "now": dt_util.now().isoformat(),
    }))


@websocket_api.websocket_command({
    vol.Required("type"): f"{DOMAIN}/save",
    vol.Required("reservations"): vol.All([dict], vol.Length(min=1, max=20)),
    vol.Optional("force", default=False): bool,
})
@websocket_api.async_response
@_errors
async def ws_save(hass, connection, msg) -> None:
    connection.send_result(msg["id"], get_manager(hass).save_reservations(msg["reservations"], msg["force"]))


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/delete", vol.Required("reservation_id"): str})
@websocket_api.async_response
@_errors
async def ws_delete(hass, connection, msg) -> None:
    get_manager(hass).delete_reservation(msg["reservation_id"])
    connection.send_result(msg["id"])


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/clear_call"})
@websocket_api.async_response
@_errors
async def ws_clear_call(hass, connection, msg) -> None:
    get_manager(hass).clear_call()
    connection.send_result(msg["id"])


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/config", vol.Required("config"): dict})
@websocket_api.require_admin
@websocket_api.async_response
@_errors
async def ws_config(hass, connection, msg) -> None:
    connection.send_result(msg["id"], {"rev": await get_manager(hass).async_save_config(msg["config"])})


@websocket_api.websocket_command({
    vol.Required("type"): f"{DOMAIN}/import",
    vol.Required("config"): dict,
    vol.Optional("reservations"): [dict],
})
@websocket_api.require_admin
@websocket_api.async_response
@_errors
async def ws_import(hass, connection, msg) -> None:
    await get_manager(hass).async_import(msg["config"], msg.get("reservations"))
    connection.send_result(msg["id"])


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/webhook"})
@websocket_api.require_admin
@websocket_api.async_response
@_errors
async def ws_webhook(hass, connection, msg) -> None:
    """Path of the caller webhook and what it received last (to set it up)."""
    tm = get_manager(hass)
    entry = hass.config_entries.async_entries(DOMAIN)[0]
    connection.send_result(msg["id"], {"path": webhook.async_generate_path(entry.data["webhook_id"]), "last": tm.last_webhook, "ignored": tm.last_ignored})


@websocket_api.websocket_command({
    vol.Required("type"): f"{DOMAIN}/receipt",
    vol.Optional("shift", default="next"): vol.In([*SHIFTS, "test"]),
    vol.Optional("date"): valid_date,
    vol.Optional("order"): vol.In(["time", "table"]),
    vol.Optional("print", default=False): bool,
})
@websocket_api.async_response
@_errors
async def ws_receipt(hass, connection, msg) -> None:
    """Preview of the receipt; with print it is printed, too."""
    tm = get_manager(hass)
    if msg["shift"] == "test":
        lines = test_lines(tm.config["receipt"]["cols"])
    else:
        lines = tm.receipt(msg["shift"], msg.get("date"), msg.get("order"))
    if msg["print"]:
        await tm.async_print(lines)
    connection.send_result(msg["id"], {"lines": lines, "cols": tm.config["receipt"]["cols"]})
