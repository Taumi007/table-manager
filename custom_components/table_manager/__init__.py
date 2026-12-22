"""Table Manager – table reservations for Home Assistant."""

from __future__ import annotations

from pathlib import Path

from homeassistant.components import frontend, panel_custom, webhook
from homeassistant.components.http import StaticPathConfig
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import Platform
from homeassistant.core import HomeAssistant
import homeassistant.helpers.config_validation as cv
from homeassistant.helpers.start import async_at_started
from homeassistant.helpers.typing import ConfigType

from . import caller, websocket
from .const import CONF_TITLE, DEFAULT_TITLE, DOMAIN, PANEL_ELEMENT, PANEL_URL, URL_STATIC
from .core import TableManager
from .printing import PrintView

PLATFORMS = [Platform.SENSOR]
CONFIG_SCHEMA = cv.config_entry_only_config_schema(DOMAIN)

type TableManagerConfigEntry = ConfigEntry[TableManager]


async def async_setup(hass: HomeAssistant, config: ConfigType) -> bool:
    """Register what cannot be unregistered again (once per run)."""
    websocket.async_register(hass)
    hass.http.register_view(PrintView())
    await hass.http.async_register_static_paths([
        StaticPathConfig(URL_STATIC, str(Path(__file__).parent / "frontend"), True)])
    return True


async def async_setup_entry(hass: HomeAssistant, entry: TableManagerConfigEntry) -> bool:
    """Set up from a config entry."""
    tm = TableManager(hass)
    await tm.async_setup()
    hass.data[DOMAIN] = entry.runtime_data = tm

    async def _started(_hass: HomeAssistant) -> None:
        await tm.async_refresh_hours()  # the calendar may be loaded after us

    entry.async_on_unload(async_at_started(hass, _started))
    webhook.async_register(hass, DOMAIN, "Table Manager Anrufer", entry.data["webhook_id"], caller.async_handle,
                           local_only=True, allowed_methods=["GET", "POST", "PUT"])
    title = entry.data.get(CONF_TITLE, DEFAULT_TITLE)
    await panel_custom.async_register_panel(
        hass, frontend_url_path=PANEL_URL, webcomponent_name=PANEL_ELEMENT, module_url=f"{URL_STATIC}/panel.js",
        sidebar_title=title, sidebar_icon="mdi:table-chair", require_admin=False, config={"title": title})
    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
    return True


async def async_unload_entry(hass: HomeAssistant, entry: TableManagerConfigEntry) -> bool:
    """Unload a config entry."""
    if not await hass.config_entries.async_unload_platforms(entry, PLATFORMS):
        return False
    frontend.async_remove_panel(hass, PANEL_URL)
    webhook.async_unregister(hass, entry.data["webhook_id"])
    await entry.runtime_data.async_unload()
    hass.data.pop(DOMAIN, None)
    return True
