"""Constants for Table Manager."""

DOMAIN = "table_manager"
VERSION = "0.1.0b5"

STORAGE_KEY = f"{DOMAIN}.data"
STORAGE_VERSION = 1

PANEL_URL = "table-manager"
PANEL_ELEMENT = "table-manager-panel"
# versioned path: every update gets new URLs for all frontend modules
URL_STATIC = f"/{DOMAIN}_static/{VERSION}"
URL_PRINT = f"/api/{DOMAIN}/print"

CONF_TITLE = "title"
DEFAULT_TITLE = "Tischreservierung"

EVENT_STATUS = f"{DOMAIN}_status_changed"
EVENT_CALL = f"{DOMAIN}_call"

ACTIVE = ("res", "here")
STATES = ("res", "here", "done", "noshow", "cancel")

HOURS_DAYS = 370  # opening hours are read this far ahead
