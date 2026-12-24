import asyncio
from datetime import datetime

import pytest

from custom_components.table_manager import engine, printer, receipt

DAY = "2030-01-10"  # thursday
DAYS = {"2030-01-09": {"iv": [[1020, 1500]]}, DAY: {"iv": [[690, 840], [1020, 1500]]}, "2030-01-12": {"iv": [[600, 1320]]}}


def res(name, m, d=DAY, **kw):
    return {"id": name, "d": d, "m": m, "dur": 120, "p": 2, "name": name, "t": ["t1"], "st": "res", "tel": "", "w": [], "note": "", **kw}


def names(lines):
    return [text for style, text in lines if style == "b"][:-1]


@pytest.mark.parametrize(("now", "day", "begin"), [
    ("2030-01-10T09:00", DAY, 690), ("2030-01-10T13:59", DAY, 690), ("2030-01-10T14:00", DAY, 1020),
    ("2030-01-11T00:30", DAY, 1020),  # still last night
    ("2030-01-11T01:00", "2030-01-12", 600),  # closed on friday
])
def test_next_shift(now, day, begin):
    shift = receipt.next_shift(DAYS, datetime.fromisoformat(now))
    assert (shift["d"], shift["begin"]) == (day, begin)


def test_without_hours():
    assert receipt.next_shift({}, datetime(2030, 1, 10, 12))["label"] == "Mittag"
    assert receipt.next_shift({}, datetime(2030, 1, 10, 18))["label"] == "Abend"


def test_due():
    def at(text, lead=60):
        return receipt.shift_key(receipt.due(DAYS, datetime.fromisoformat(text), lead))

    assert at("2030-01-10T15:59") == ""
    assert at("2030-01-10T16:00") == at("2030-01-10T16:59") == f"{DAY}/1020"
    assert at("2030-01-10T17:00") == ""
    assert at("2030-01-11T23:59", 0) == ""


def test_content():
    cfg = engine.default_config()
    everything = [res("Abend", 1140), res("Früh", 1000), res("Nacht", 30, d="2030-01-11"), res("Mittag", 720), res("Gestern", 15),
                  res("Weg", 1140, st="cancel"), res("Lang " * 12, 1150, t=["t2"], w=["Hund"], note="Zeile 1\nZeile 2", tel="+43 660 0000000")]
    noon, evening = receipt.shifts_of(DAYS, DAY)
    now = datetime(2030, 1, 10, 9)
    assert names(receipt.build(cfg, everything, noon, "time", now)) == ["Mittag"]
    lines = receipt.build(cfg, everything, evening, "time", now)
    assert [x for x in names(lines) if "Lang" not in x] == ["Früh", "Abend", "Nacht"]
    assert all(len(text) <= 42 for _, text in lines)
    assert ("", "Zeile 1 Zeile 2") in lines
    assert ("h", "16:40  2 P  Tisch 1") in lines
    assert ("b", "4 Reservierungen, 8 Gäste") in lines
    assert not any("660" in text for _, text in lines)
    cfg["receipt"]["tel"] = True
    assert ("", "Tel. +43 660 0000000") in receipt.build(cfg, everything, evening, "time", now)
    assert ("c", "Keine Reservierungen") in receipt.build(cfg, [], noon, "time", now)


def test_encode():
    assert receipt.encode("Grüße €") == "Grüße €".encode("cp858")
    # other code page and back again
    assert receipt.encode("Šarić") == b"\x1bt\x12" + "Šarić".encode("cp852") + b"\x1bt\x13"
    assert receipt.encode("ğ") == b"\x1bt\x0d" + "ğ".encode("cp857") + b"\x1bt\x13"
    assert receipt.encode("a\x1b@\x1dV\x00b") == b"a@Vb"  # no commands from a name
    assert receipt.encode("ầ – 🎂") == b"a - ?"
    assert receipt.escpos([("", "x")], 42).endswith(receipt.CUT)


class Printer:
    """A printer in the network."""

    def __init__(self, status=0x12, confirms=True):
        self.status, self.confirms, self.data, self.jobs = status, confirms, b"", 0

    async def __aenter__(self):
        self.server = await asyncio.start_server(self.handle, "127.0.0.1", 0)
        self.port = self.server.sockets[0].getsockname()[1]
        return self

    async def __aexit__(self, *_):
        self.server.close()

    async def handle(self, reader, writer):
        while data := await reader.read(4096):
            self.data += data
            if data == b"\x10\x04\x02" and self.status is not None:
                writer.write(bytes((0x11, self.status)))  # flow control bytes have to be skipped
            if data.endswith(b"\x1dr\x01"):
                self.jobs += 1
                if self.confirms:
                    writer.write(b"\x00")
        writer.close()


@pytest.fixture
def fast(monkeypatch, socket_enabled):
    monkeypatch.setattr(printer, "STATUS_TIMEOUT", 0.2)
    monkeypatch.setattr(printer, "DONE_TIMEOUT", 0.3)


@pytest.mark.parametrize(("status", "confirms", "text", "sent"), [
    (0x12, True, None, None), (None, False, None, None),  # the second one never answers
    (0x16, True, "Abdeckung", False), (0x32, True, "Papier", False), (0x52, True, "Fehler", False), (0x12, False, "nicht bestätigt", True),
])
async def test_printer(fast, status, confirms, text, sent):
    async with Printer(status, confirms) as p:
        if text is None:
            await printer.async_send("127.0.0.1", p.port, b"abc")
            assert b"abc" in p.data
        else:
            with pytest.raises(printer.PrinterError, match=text) as err:
                await printer.async_send("127.0.0.1", p.port, b"abc")
            assert err.value.sent is sent
            assert (b"abc" in p.data) is sent


async def test_printer_off(fast):
    async with Printer() as p:
        pass
    with pytest.raises(printer.PrinterError, match="nicht erreichbar") as err:
        await printer.async_send("127.0.0.1", p.port, b"abc")
    assert not err.value.sent
