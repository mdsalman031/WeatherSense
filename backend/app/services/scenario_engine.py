"""Build a hypothetical forecast by applying user modifications.

Never mutates the source forecast. Returns a new dict with the same shape.
"""
from __future__ import annotations

import copy
from typing import Any


# Mapping from rainfall condition to the fields the activity engine reads.
# The engine uses precipitation_probability (%) and precipitation (mm).
RAIN_CONDITIONS = {
    "none":       {"precipitation_probability": 0,  "precipitation": 0.0,  "condition": "Clear sky",  "weather_code": 0},
    "light":      {"precipitation_probability": 40, "precipitation": 0.5,  "condition": "Light rain", "weather_code": 61},
    "moderate":   {"precipitation_probability": 75, "precipitation": 3.0,  "condition": "Rain",       "weather_code": 63},
    "heavy":      {"precipitation_probability": 95, "precipitation": 8.0,  "condition": "Heavy rain", "weather_code": 65},
}

FOG_CONDITION = {"condition": "Fog", "weather_code": 45}


def _to_minutes(hhmm: str) -> int:
    h, m = hhmm.split(":")[:2]
    return int(h) * 60 + int(m)


def _hour_minutes(iso: str) -> int:
    # iso like 2025-01-15T08:00
    return _to_minutes(iso.split("T", 1)[-1][:5])


def _in_range(iso: str, start_hhmm: str, end_hhmm: str) -> bool:
    """Half-open interval [start, end). Handles wrap past midnight."""
    s = _to_minutes(start_hhmm)
    e = _to_minutes(end_hhmm)
    m = _hour_minutes(iso)
    if s <= e:
        return s <= m < e
    # wraps midnight, e.g., 22:00 → 02:00
    return m >= s or m < e


def _apply_interval_mod(hour: dict[str, Any], mod: dict[str, Any]) -> None:
    """Mutate a single hourly record per the modification dict."""
    param = mod.get("parameter")
    value = mod.get("value")

    if param == "temperature":
        hour["temperature"] = float(value)
        # Keep feels_like loosely in sync so the activity engine's feels_like
        # checks don't contradict the temperature the user set.
        hour["feels_like"] = float(value)

    elif param == "humidity":
        hour["humidity"] = float(value)

    elif param == "wind_speed":
        hour["wind_kph"] = float(value)

    elif param == "cloud_cover":
        hour["cloud_cover"] = float(value)
        # Cloud cover affects solar radiation in the real engine. Approximate:
        # 100% cloud → 0 W/m², 0% cloud → ~800 W/m² (clear-sky mid-latitude peak).
        # Only adjust solar if the original slot had a value — don't fabricate.
        if hour.get("solar_radiation_w_m2") is not None:
            cloud = float(value)
            hour["solar_radiation_w_m2"] = round(max(0.0, 800.0 * (1.0 - cloud / 100.0)), 1)

    elif param == "rainfall":
        mapping = RAIN_CONDITIONS.get(str(value), RAIN_CONDITIONS["none"])
        hour["precipitation_probability"] = mapping["precipitation_probability"]
        hour["precipitation"] = mapping["precipitation"]
        hour["condition"] = mapping["condition"]
        hour["weather_code"] = mapping["weather_code"]

    elif param == "visibility":
        hour["visibility_km"] = float(value)

    elif param == "fog":
        if bool(value):
            hour["condition"] = FOG_CONDITION["condition"]
            hour["weather_code"] = FOG_CONDITION["weather_code"]
            # Fog implies low visibility
            hour["visibility_km"] = min(hour.get("visibility_km") or 10.0, 0.8)
        else:
            # clear fog — only if the current condition IS fog
            if str(hour.get("condition", "")).lower() == "fog":
                hour["condition"] = "Clear sky"
                hour["weather_code"] = 0


def build_hypothetical(
    baseline: dict[str, Any],
    modifications: list[dict[str, Any]],
) -> dict[str, Any]:
    """Return a new forecast dict with modifications applied.

    `modifications` is a list of:
      { parameter, start_time, end_time, value, unit? }
    where start_time/end_time are HH:MM strings.

    Parameters supported: temperature, humidity, wind_speed, cloud_cover,
    rainfall, visibility, fog.
    """
    hypothetical = copy.deepcopy(baseline)
    hourly = hypothetical.get("hourly", [])

    for hour in hourly:
        iso = hour.get("time", "")
        for mod in modifications:
            try:
                if _in_range(iso, mod["start_time"], mod["end_time"]):
                    _apply_interval_mod(hour, mod)
            except (KeyError, ValueError, TypeError):
                continue

    # Re-run the is_observed flag: all records in a simulation are "future"
    # from the engine's point of view. The activity engine filters them with
    # `not raw.get('is_observed')`, so everything must be False.
    for hour in hourly:
        hour["is_observed"] = False

    hypothetical["_hypothetical"] = True
    return hypothetical