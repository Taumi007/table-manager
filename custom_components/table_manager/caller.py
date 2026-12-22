"""Webhook that receives the number of the current caller from the telephone system."""

from __future__ import annotations

import json

from aiohttp import web

from homeassistant.core import HomeAssistant

from . import engine
from .core import get_manager

MAX_BODY = 64 * 1024


async def async_handle(hass: HomeAssistant, webhook_id: str, request: web.Request) -> web.Response:
    """Accept JSON, form data or query parameters."""
    tm = get_manager(hass)
    payload: dict = dict(request.query)
    if request.can_read_body:
        if (request.content_length or 0) > MAX_BODY:
            return web.Response(status=413)
        if request.content_type in ("application/x-www-form-urlencoded", "multipart/form-data"):
            payload.update({k: v for k, v in (await request.post()).items() if isinstance(v, str)})
        else:
            try:
                body = json.loads(await request.text())
            except (ValueError, UnicodeDecodeError):
                return web.Response(status=400)
            payload = {**payload, **body} if isinstance(body, dict) else {**payload, "data": body}
    # kept in memory only, shown to admins to set up the webhook
    tm.last_webhook = json.dumps(payload, ensure_ascii=False, indent=1)[:4000]
    number = engine.caller_number(payload, tm.config["call"]["field"])
    call_id, ended = engine.call_info(payload)
    tm.last_ignored = not engine.dialed_matches(payload, tm.config["call"]["dialed"])
    if ended:
        tm.end_call(number, call_id)  # only ends the call that is shown
    elif number and not tm.last_ignored:
        tm.set_call(number, call_id)
    return web.Response(status=200)
