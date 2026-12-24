from datetime import datetime, timedelta
import json
from unittest.mock import patch

import pytest
from pytest_homeassistant_custom_component.common import MockConfigEntry, async_capture_events, async_capture_events

from custom_components.table_manager.const import DOMAIN
from custom_components.table_manager.printer import PrinterError
from homeassistant import config_entries
from homeassistant.core import SupportsResponse
from homeassistant.exceptions import HomeAssistantError
from homeassistant.setup import async_setup_component
from homeassistant.util import dt as dt_util


def booking(**kw):
    return {"d": dt_util.now().date().isoformat(), "m": 1140, "dur": 120, "p": 2, "name": "Gast 1", "t": ["t1"], **kw}


@pytest.fixture
async def entry(hass, hass_storage):
    assert await async_setup_component(hass, "http", {})
    entry = MockConfigEntry(domain=DOMAIN, data={"title": "Test", "webhook_id": "hook"})
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    return entry


@pytest.fixture
async def ws(hass, entry, hass_ws_client):
    client = await hass_ws_client(hass)

    async def call(kind, **data):
        await client.send_json_auto_id({"type": f"{DOMAIN}/{kind}", **data})
        while (msg := await client.receive_json())["type"] != "result":
            pass
        return msg

    call.client = client
    return call


async def test_flow(hass):
    result = await hass.config_entries.flow.async_init(DOMAIN, context={"source": config_entries.SOURCE_USER})
    assert result["type"] == "form"
    with patch(f"custom_components.{DOMAIN}.async_setup_entry", return_value=True), patch(f"custom_components.{DOMAIN}.async_setup", return_value=True):
        result = await hass.config_entries.flow.async_configure(result["flow_id"], {"title": "Tische"})
        await hass.async_block_till_done()
    assert result["data"]["title"] == "Tische"
    assert len(result["data"]["webhook_id"]) > 30


async def test_reservations(hass, entry, ws):
    events = async_capture_events(hass, f"{DOMAIN}_status_changed")
    first = await ws("save", reservations=[booking()])
    assert first["success"]
    saved = first["result"][0]
    refused = await ws("save", reservations=[booking(name="Gast 2")])
    assert refused["error"]["code"] == "conflict"
    second = (await ws("save", reservations=[booking(name="Gast 2", t=["t2"])]))["result"][0]
    # swapping works because both are saved together
    assert (await ws("save", reservations=[{**saved, "t": ["t2"]}, {**second, "t": ["t1"]}]))["success"]
    assert not (await ws("save", reservations=[booking(t=["nix"])]))["success"]
    assert not (await ws("save", reservations=[booking(d="2030-02-31", t=["t3"])]))["success"]
    await hass.async_block_till_done()
    assert hass.states.get("sensor.table_manager_guests_today").state == "4"
    assert (await ws("save", reservations=[{**saved, "t": ["t2"], "st": "here"}]))["success"]
    await hass.async_block_till_done()
    assert events[0].data["status"] == "here"
    assert events[0].data["tables"] == ["2"]
    assert "Gast" not in str(events[0].data)
    assert (await ws("delete", reservation_id=saved["id"]))["success"]
    assert len(entry.runtime_data.reservations) == 1


async def test_subscribe_and_config(hass, entry, ws):
    await ws("subscribe")
    first = (await ws.client.receive_json())["event"]
    assert first["config"]["rooms"][0]["name"] == "Gastraum"
    assert len(first["hours"]["days"]) == 370
    cfg = first["config"]
    assert (await ws("save", reservations=[booking()]))["success"]
    assert (await ws("config", config={**cfg, "buf": 10}))["result"]["rev"] == 1
    assert (await ws("config", config=cfg))["error"]["code"] == "outdated"
    less = {**cfg, "rev": 1, "tables": cfg["tables"][1:]}
    assert (await ws("config", config=less))["error"]["code"] == "in_use"
    assert (await ws("import", config=less, reservations=[]))["success"]
    assert entry.runtime_data.reservations == {}


async def test_staff(hass, entry, ws, hass_admin_user):
    hass_admin_user.groups = []
    assert (await ws("save", reservations=[booking()]))["success"]
    assert (await ws("config", config={}))["error"]["code"] == "unauthorized"
    assert (await ws("webhook"))["error"]["code"] == "unauthorized"


async def test_calendar(hass, entry, ws):
    day = dt_util.now().date() + timedelta(days=2)

    async def events(call):
        def at(d, t):
            return f"{d.isoformat()}T{t}{dt_util.now().strftime('%z')[:3]}:00"
        return {"calendar.test": {"events": [
            {"start": at(day, "17:00:00"), "end": at(day + timedelta(days=1), "01:00:00"), "summary": "x", "description": "Feiertag"},
            {"start": at(day, "11:30:00"), "end": at(day, "14:00:00"), "summary": "x"},
        ]}}

    hass.services.async_register("calendar", "get_events", events, supports_response=SupportsResponse.ONLY)
    cfg = {**entry.runtime_data.config, "hours": {"mode": "calendar", "calendar": "calendar.test"}}
    assert (await ws("config", config=cfg))["success"]
    hours = entry.runtime_data.hours
    assert hours["error"] is None
    assert hours["days"] == {day.isoformat(): {"iv": [[690, 840], [1020, 1500]], "note": "Feiertag"}}
    cfg = {**entry.runtime_data.config, "hours": {"mode": "calendar", "calendar": "calendar.fehlt"}}
    await ws("config", config=cfg)
    assert entry.runtime_data.hours["error"]
    assert entry.runtime_data.hours["days"]


async def test_webhook(hass, entry, hass_client_no_auth):
    client = await hass_client_no_auth()
    assert (await client.post("/api/webhook/hook", json={"caller": {"number": "0660 0000000"}})).status == 200
    assert entry.runtime_data.call["tel"] == "0660 0000000"
    await client.post("/api/webhook/hook", data={"from": "0660 1111111"})
    assert entry.runtime_data.call["tel"] == "0660 1111111"
    await client.get("/api/webhook/hook?caller=0660+2222222")
    assert entry.runtime_data.call["tel"] == "0660 2222222"
    assert json.loads(entry.runtime_data.last_webhook) == {"caller": "0660 2222222"}


async def test_call_ends(hass, entry, hass_client_no_auth):
    client, tm = await hass_client_no_auth(), entry.runtime_data

    async def send(event, call_id="a", number="+436600000000", direction="in"):
        await client.post("/api/webhook/hook", json={
            "event": event, "call_id": call_id, "direction": direction, "caller_number": number,
            "caller_name": "", "dialed_number": "+43555200000", "timestamp": 1791833481655})

    await send("call_started")
    first = tm.call
    assert first["tel"] == "+436600000000" and not first["ended"]
    await send("call_answered")
    assert tm.call == first
    await send("call_completed", "b", "+436601111111")  # another call
    assert not tm.call["ended"]
    await send("call_completed")
    assert tm.call["ended"] and tm.call["at"] == first["at"]
    tm.clear_call()
    await send("call_answered")
    await send("call_completed")  # hanging up must not bring the caller back
    assert tm.call is None
    await send("call_started", "c", "0002", "out")
    assert tm.call is None


async def test_dialed_filter(hass, entry, ws, hass_client_no_auth):
    client, tm = await hass_client_no_auth(), entry.runtime_data
    assert tm.config["call"]["dialed"] == []
    config = {**tm.config, "call": {**tm.config["call"], "dialed": ["+43 5552 000000"]}}
    assert (await ws("config", config=config))["success"]
    events = async_capture_events(hass, "table_manager_call")

    async def send(event, call_id, caller, dialed):
        await client.post("/api/webhook/hook", json={"event": event, "call_id": call_id, "direction": "in", "caller_number": caller, "dialed_number": dialed})

    await send("call_started", "a", "+436600000000", "0002")  # internal
    assert tm.call is None and tm.last_ignored and not events
    await send("call_started", "b", "+436600000000", "+435552000000")
    assert tm.call["tel"] == "+436600000000" and not tm.last_ignored
    await send("call_started", "c", "+436601111111", "0003")
    await send("call_completed", "c", "+436601111111", "0003")
    assert tm.call["id"] == "b" and not tm.call["ended"]
    await send("call_completed", "b", "+436600000000", "+435552000000")
    assert tm.call["ended"]
    bad = {**tm.config, "call": {**tm.config["call"], "dialed": ["abc"]}}
    assert not (await ws("config", config=bad))["success"]


async def test_call_event(hass, entry, ws, hass_client_no_auth):
    events = async_capture_events(hass, "table_manager_call")
    await ws("save", reservations=[booking(tel="0660 0000000")])
    client = await hass_client_no_auth()
    for event, call_id, number in (("call_started", "a", "+436600000000"), ("call_answered", "a", "+436600000000"),
                                   ("call_completed", "a", "+436600000000"), ("call_started", "b", "+436601111111")):
        await client.post("/api/webhook/hook", json={"event": event, "call_id": call_id, "caller_number": number})
    await hass.async_block_till_done()
    assert [e.data for e in events] == [
        {"status": "started", "has_reservation": True}, {"status": "ended", "has_reservation": True},
        {"status": "started", "has_reservation": False}]


async def test_print(hass, entry, ws, hass_client, hass_client_no_auth):
    await ws("save", reservations=[booking(name="<script>x</script>", note="A & B")])
    path = f"/api/{DOMAIN}/print/week/{booking()['d']}/all/table/1"
    assert (await (await hass_client_no_auth()).get(path)).status == 401
    client = await hass_client()
    text = await (await client.get(path)).text()
    assert "<script>x" not in text
    assert "A &amp; B" in text
    assert "1 Reservierungen, 2 Gäste" in text
    assert (await client.get(path.replace("week", "x"))).status == 400


async def test_storage_and_reload(hass, entry, ws, hass_storage):
    await ws("save", reservations=[booking(), booking(d="2020-01-01", name="Alt")])
    assert await hass.config_entries.async_reload(entry.entry_id)
    assert [r["name"] for r in entry.runtime_data.reservations.values()] == ["Gast 1"]


async def test_receipt_preview(hass, entry, ws):
    tm = entry.runtime_data
    assert (await ws("save", reservations=[booking()]))["success"]
    assert (await ws("receipt", print=True))["error"]["code"] == "printer"
    assert (await ws("receipt", shift="test"))["success"]
    bad = {**tm.config, "receipt": {**tm.config["receipt"], "host": "http://x/"}}
    assert not (await ws("config", config=bad))["success"]
    preview = (await ws("receipt", shift="evening", date=booking()["d"]))["result"]
    assert ["b", "Gast 1"] in preview["lines"] and preview["cols"] == 42


async def test_receipt(hass, entry, hass_storage, freezer):
    tm = entry.runtime_data
    zone = dt_util.get_time_zone("Europe/Vienna")
    await hass.config.async_set_time_zone("Europe/Vienna")

    def at(hour, minute):
        freezer.move_to(datetime(2030, 1, 10, hour, minute, tzinfo=zone))

    at(9, 0)
    await tm.async_refresh_hours()
    tm.save_reservation(booking(d="2030-01-10"))
    sent, fail = [], None

    async def send(host, port, data):
        if fail:
            raise fail
        sent.append(data)

    with patch("custom_components.table_manager.printer.async_send", send):
        # set while the next shift is already due: starts with the one after it
        at(11, 0)
        config = {**tm.config, "receipt": {**tm.config["receipt"], "host": "printer.local", "auto": 45}}
        await tm.async_save_config(config)
        await tm._async_auto_print(None)
        assert not sent
        at(16, 14)
        await tm._async_auto_print(None)
        assert not sent
        at(16, 15)
        fail = PrinterError("aus")
        await tm._async_auto_print(None)
        assert len(async_get_notifications(hass)) == 1
        fail = None
        at(16, 16)
        await tm._async_auto_print(None)
        await tm._async_auto_print(None)
        assert len(sent) == 1 and b"Gast 1" in sent[0]
        assert not async_get_notifications(hass)
        assert await hass.config_entries.async_reload(entry.entry_id)  # not again after a restart
        await entry.runtime_data.async_refresh_hours()
        await entry.runtime_data._async_auto_print(None)
        assert len(sent) == 1
        await hass.services.async_call(DOMAIN, "print_receipt", {"shift": "noon", "date": "2030-01-11"}, blocking=True)
        assert len(sent) == 2 and b"Keine Reservierungen" in sent[1]
        # something may be on paper already: no second try
        at(16, 20)
        entry.runtime_data._printed = ""
        fail = PrinterError("unklar", True)
        await entry.runtime_data._async_auto_print(None)
        fail = None
        await entry.runtime_data._async_auto_print(None)
        assert len(sent) == 2 and len(async_get_notifications(hass)) == 1
        fail = PrinterError("aus")
        with pytest.raises(HomeAssistantError):
            await hass.services.async_call(DOMAIN, "print_receipt", {}, blocking=True)


def async_get_notifications(hass):
    return hass.data.get("persistent_notification", {})
