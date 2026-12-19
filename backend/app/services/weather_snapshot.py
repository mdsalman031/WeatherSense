"""Extract a single day's forecast slice in the exact shape the engines expect."""
from __future__ import annotations

from typing import Any


def slice_forecast_for_date(forecast: dict[str, Any], date: str) -> dict[str, Any]:
    """Return a forecast dict containing only `date`'s hourly + daily records.

    The activity engine uses `period='today'` and filters hourly entries by
    whether their timestamp starts with the date from `daily[0]['date']`. So
    we rebuild `daily` so index 0 is the selected day, and keep only hourly
    entries whose timestamp starts with `date`.

    Also preserves `air_quality_hourly` (filtered the same way), `current`,
    `source`, `timestamp`, `latitude`, `longitude`, `timezone`.
    """
    hourly = [
        h for h in forecast.get("hourly", [])
        if str(h.get("time", "")).startswith(date)
    ]
    air = [
        a for a in forecast.get("air_quality_hourly", [])
        if str(a.get("time", "")).startswith(date)
    ]
    daily_all = forecast.get("daily", [])
    day = next((d for d in daily_all if d.get("date") == date), None)

    if not hourly or day is None:
        return {}

    # Rebuild a slice where index 0 == the selected date. The engine's
    # _period_dates() reads daily[0]['date'] for period='today'.
    sliced = {
        "latitude": forecast.get("latitude"),
        "longitude": forecast.get("longitude"),
        "timezone": forecast.get("timezone"),
        "timezone_abbreviation": forecast.get("timezone_abbreviation"),
        "timestamp": forecast.get("timestamp"),
        "source_updated_at": forecast.get("source_updated_at"),
        "source": forecast.get("source"),
        "is_demo": forecast.get("is_demo", False),
        # Activity engine reads `current` for the current_conditions block.
        # Keep it as-is (may be from today even for a future-date sim — we
        # mark those fields as reference-only in the response).
        "current": forecast.get("current", {}),
        "hourly": hourly,
        "air_quality_hourly": air,
        "daily": [day],
    }
    return sliced


def available_dates(forecast: dict[str, Any]) -> list[str]:
    """Return the dates the forecast covers (usually 7)."""
    return [d["date"] for d in forecast.get("daily", []) if d.get("date")]