"""Figures of the day (without personal data)."""

from __future__ import annotations

from datetime import datetime

from homeassistant.components.sensor import SensorDeviceClass, SensorEntity, SensorEntityDescription, SensorStateClass
from homeassistant.core import callback
from homeassistant.helpers.device_registry import DeviceEntryType, DeviceInfo
from homeassistant.util import dt as dt_util

from . import engine
from .const import DOMAIN
from .core import TableManager


def _today(tm: TableManager) -> list[dict]:
    today = dt_util.now().date().isoformat()
    return [r for r in tm.reservations.values() if r["d"] == today and r["st"] in ("res", "here", "done")]


def _next(tm: TableManager) -> datetime | None:
    now = dt_util.now()
    starts = [s for r in tm.reservations.values() if r["st"] == "res"
              and (s := engine.start_of(r).replace(tzinfo=now.tzinfo)) >= now]
    return min(starts, default=None)


SENSORS = {
    "reservations_today": lambda tm: len(_today(tm)),
    "guests_today": lambda tm: sum(r["p"] for r in _today(tm)),
    "next_reservation": _next,
}


async def async_setup_entry(hass, entry, async_add_entities) -> None:
    async_add_entities([
        TableSensor(entry, SensorEntityDescription(key="reservations_today", translation_key="reservations_today",
                                                   icon="mdi:table-chair", state_class=SensorStateClass.MEASUREMENT)),
        TableSensor(entry, SensorEntityDescription(key="guests_today", translation_key="guests_today",
                                                   icon="mdi:account-group", state_class=SensorStateClass.MEASUREMENT)),
        TableSensor(entry, SensorEntityDescription(key="next_reservation", translation_key="next_reservation",
                                                   icon="mdi:clock-start", device_class=SensorDeviceClass.TIMESTAMP)),
    ])


class TableSensor(SensorEntity):
    """One figure."""

    _attr_has_entity_name = True
    _attr_should_poll = False

    def __init__(self, entry, description: SensorEntityDescription) -> None:
        self.entity_description = description
        self._tm: TableManager = entry.runtime_data
        self._attr_unique_id = f"{entry.entry_id}_{description.key}"
        self._attr_device_info = DeviceInfo(identifiers={(DOMAIN, entry.entry_id)}, name="Table Manager",
                                            entry_type=DeviceEntryType.SERVICE)

    @property
    def native_value(self):
        return SENSORS[self.entity_description.key](self._tm)

    async def async_added_to_hass(self) -> None:
        @callback
        def _changed(parts: set[str]) -> None:
            if "reservations" in parts:
                self.async_write_ha_state()

        self.async_on_remove(self._tm.add_listener(_changed))
