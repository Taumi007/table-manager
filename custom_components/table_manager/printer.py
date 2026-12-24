"""Send data to a receipt printer in the network (raw port, ESC/POS)."""

from __future__ import annotations

import asyncio

CONNECT_TIMEOUT = 5
STATUS_TIMEOUT = 1.5
DONE_TIMEOUT = 20


class PrinterError(Exception):
    """sent: at least a part may be on paper, so do not simply print again."""

    def __init__(self, message: str, sent: bool = False) -> None:
        super().__init__(message)
        self.sent = sent


async def _answer(reader: asyncio.StreamReader, mask: int, value: int, timeout: float) -> int | None:
    """Next status byte with the given fixed bits; None if the printer does not answer."""
    try:
        async with asyncio.timeout(timeout):
            while data := await reader.read(1):
                if data[0] & mask == value:
                    return data[0]
    except TimeoutError:
        pass
    return None


async def async_send(host: str, port: int, data: bytes) -> None:
    """Print; raises PrinterError with a text for the user."""
    try:
        async with asyncio.timeout(CONNECT_TIMEOUT):
            reader, writer = await asyncio.open_connection(host, port)
    except (OSError, TimeoutError) as err:
        raise PrinterError(f"Drucker {host} ist nicht erreichbar. Ist er eingeschaltet und im Netzwerk?") from err
    sent = False
    try:
        # DLE EOT 2: why the printer is offline. Not every printer answers.
        writer.write(b"\x10\x04\x02")
        await writer.drain()
        status = await _answer(reader, 0x93, 0x12, STATUS_TIMEOUT)
        if status is not None:
            if status & 0x04:
                raise PrinterError("Die Abdeckung des Druckers ist offen")
            if status & 0x20:
                raise PrinterError("Der Drucker hat kein Papier mehr")
            if status & 0x40:
                raise PrinterError("Der Drucker meldet einen Fehler")
        sent = True
        # GS r 1 is answered as soon as everything before it is processed
        writer.write(data + b"\x1dr\x01")
        async with asyncio.timeout(DONE_TIMEOUT):
            await writer.drain()
        done = await _answer(reader, 0x90, 0x00, DONE_TIMEOUT if status is not None else STATUS_TIMEOUT)
        if status is not None and done is None:
            raise PrinterError("Der Drucker hat den Ausdruck nicht bestätigt. Bitte Papier und Drucker prüfen", True)
    except (OSError, TimeoutError) as err:
        raise PrinterError("Die Verbindung zum Drucker wurde unterbrochen", sent) from err
    finally:
        writer.close()
        try:
            async with asyncio.timeout(2):
                await writer.wait_closed()
        except (OSError, TimeoutError):
            pass
