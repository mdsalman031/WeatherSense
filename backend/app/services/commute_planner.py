"""Smart Commute Planner engine.

Evaluates departure windows for a journey based on weather throughout
the entire journey (not just at departure). Independent of the daily
activity planner — no shared state, no shared schedule.
"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any

from ..models_planner import (
    CommutePlanRequest,
    CommuteProfile,
    CommuteRecommendation,
    CommuteWindow,
)


def _minutes(value: str) -> int:
    h, m = value.split(":")[:2]
    return int(h) * 60 + int(m)


def _clock(value: str) -> str:
    return value.split("T", 1)[-1][:5]


def _hour_min(value: str) -> int:
    return _minutes(_clock(value))


def _format_clock(minutes: int) -> str:
    minutes = minutes % 1440
    h, m = divmod(minutes, 60)
    return f"{h:02d}:{m:02d}"


def _window_label(start_min: int, end_min: int) -> str:
    def ampm(m: int) -> str:
        h, mm = divmod(m % 1440, 60)
        suffix = "AM" if h < 12 else "PM"
        return f"{(h % 12) or 12}:{mm:02d} {suffix}"
    return f"{ampm(start_min)} – {ampm(end_min)}"


def _num(hour: dict, key: str) -> float | None:
    v = hour.get(key)
    if v is None:
        return None
    try:
        return float(v)
    except (TypeError, ValueError):
        return None


def _hour_for_time(hourly: list[dict], minutes_of_day: int) -> dict | None:
    if not hourly:
        return None
    best: tuple[int, dict | None] = (10_000, None)
    for h in hourly:
        hmin = _hour_min(h["time"])
        dist = min(abs(hmin - minutes_of_day), 1440 - abs(hmin - minutes_of_day))
        if dist < best[0]:
            best = (dist, h)
    if best[0] <= 90:
        return best[1]
    return None


def _mode_factor(mode: str) -> dict[str, float]:
    """How sensitive each travel mode is to weather."""
    # Factors multiply the raw penalty. Walking/bicycle most sensitive.
    return {
        "walking": {"rain": 1.5, "wind": 1.3, "temp_extreme": 1.4, "aqi": 1.2},
        "bicycle": {"rain": 1.4, "wind": 1.5, "temp_extreme": 1.3, "aqi": 1.3},
        "motorcycle": {"rain": 1.3, "wind": 1.2, "temp_extreme": 1.0, "aqi": 1.0},
        "car": {"rain": 0.7, "wind": 0.5, "temp_extreme": 0.6, "aqi": 0.8},
        "public_transport": {"rain": 0.9, "wind": 0.6, "temp_extreme": 0.7, "aqi": 0.9},
    }.get(mode, {"rain": 1.0, "wind": 1.0, "temp_extreme": 1.0, "aqi": 1.0})


def _score_hour(hour: dict, mode: str) -> tuple[float, list[str]]:
    """Return (0-100 comfort score, list of factor labels)."""
    mf = _mode_factor(mode)
    score = 100.0
    factors: list[str] = []

    rain = _num(hour, "precipitation_probability") or 0.0
    precip = _num(hour, "precipitation") or 0.0
    temp = _num(hour, "temperature")
    wind = _num(hour, "wind_kph") or 0.0
    aqi = _num(hour, "european_aqi")
    vis = _num(hour, "visibility_km")

    if rain > 0:
        penalty = rain * 0.4 * mf["rain"] + precip * 5 * mf["rain"]
        score -= penalty
        if rain >= 40:
            factors.append(f"Rain {rain:.0f}%")
    if temp is not None:
        if temp < 5:
            score -= (5 - temp) * 5 * mf["temp_extreme"]
            factors.append(f"Very cold {temp:.0f}°C")
        elif temp < 12:
            score -= (12 - temp) * 2 * mf["temp_extreme"]
        elif temp > 35:
            score -= (temp - 35) * 5 * mf["temp_extreme"]
            factors.append(f"Very hot {temp:.0f}°C")
        elif temp > 28:
            score -= (temp - 28) * 2 * mf["temp_extreme"]
    if wind > 25:
        score -= (wind - 25) * 1.5 * mf["wind"]
        factors.append(f"Wind {wind:.0f} km/h")
    if aqi is not None and aqi > 80:
        score -= (aqi - 80) * 0.6 * mf["aqi"]
        factors.append(f"AQI {aqi:.0f}")
    if vis is not None and vis < 3:
        score -= (3 - vis) * 15
        factors.append(f"Low visibility {vis:.1f} km")

    return max(0.0, min(100.0, score)), factors


def _journey_score(profile: CommuteProfile, departure_min: int,
                   hourly: list[dict]) -> tuple[float, list[str], list[str]]:
    """Score the weather over the entire journey [departure, departure + duration]."""
    duration = profile.duration_minutes
    # Sample at start, midpoint, and end; more samples for longer journeys
    samples = max(2, min(5, duration // 15 + 1))
    all_factors: list[str] = []
    scores: list[float] = []
    for i in range(samples):
        offset = int(duration * i / max(1, samples - 1))
        hour = _hour_for_time(hourly, departure_min + offset)
        if hour is None:
            continue
        s, f = _score_hour(hour, profile.travel_mode)
        scores.append(s)
        for factor in f:
            if factor not in all_factors:
                all_factors.append(factor)
    if not scores:
        return 0.0, ["Forecast unavailable for this journey window"], []
    # Use min-weighted average: if any part of the journey is bad, that matters
    avg = sum(scores) / len(scores)
    worst = min(scores)
    combined = avg * 0.6 + worst * 0.4
    return combined, all_factors[:4], []


def _status(score: float) -> str:
    if score >= 70:
        return "Good"
    if score >= 45:
        return "Moderate"
    return "Poor"


def _evaluate_window(profile: CommuteProfile, departure_min: int,
                     hourly: list[dict]) -> CommuteWindow:
    duration = profile.duration_minutes
    score, factors, _ = _journey_score(profile, departure_min, hourly)
    arr = departure_min + duration
    status = _status(score)
    explanation = (
        f"Conditions during this {duration}-minute journey are {status.lower()} "
        f"for {profile.travel_mode.replace('_', ' ')} travel."
    )
    if factors:
        explanation += " " + ", ".join(factors) + "."
    return CommuteWindow(
        departure_start=_format_clock(departure_min),
        departure_end=_format_clock(departure_min + 10),
        arrival_estimate=_format_clock(arr),
        duration_minutes=duration,
        score=round(score, 1),
        status=status,
        explanation=explanation,
        factors=factors,
    )


def generate_commute_recommendation(
    request: CommutePlanRequest,
) -> CommuteRecommendation:
    profile = request.profile
    hourly = request.hourly
    duration = profile.duration_minutes
    required = _minutes(profile.required_time)

    if profile.direction == "outbound":
        # Must arrive by `required - buffer`
        latest_departure = required - profile.arrival_buffer_minutes - duration
        # Candidate departures: 60..10 min before latest, in 10-min steps
        candidates = [
            latest_departure - offset
            for offset in range(0, 61, 10)
            if latest_departure - offset >= 0
        ]
    else:
        # Return: can depart anytime from `required` onwards
        earliest_departure = required
        # Candidate departures: 0..60 min after earliest, in 10-min steps
        candidates = [
            earliest_departure + offset
            for offset in range(0, 61, 10)
        ]

    windows: list[CommuteWindow] = []
    for dep in candidates:
        windows.append(_evaluate_window(profile, dep, hourly))

    windows.sort(key=lambda w: -w.score)

    best = windows[0] if windows else None
    alternatives = windows[1:4] if len(windows) > 1 else []

    note_parts = []
    if profile.direction == "outbound":
        latest = required - profile.arrival_buffer_minutes - duration
        note_parts.append(
            f"Latest safe departure: {_format_clock(max(0, latest))} "
            f"(arrives by {_format_clock(required - profile.arrival_buffer_minutes)})."
        )
    else:
        note_parts.append(
            f"Departure floor: {_format_clock(required)}. "
            "Evaluating windows at or after this time."
        )
    if best and best.score < 30:
        note_parts.append(
            "No suitable departure window was found — all evaluated "
            "windows have poor conditions. Consider delaying or using an "
            "indoor alternative."
        )

    now = datetime.now(timezone.utc)
    fetched_at = request.forecast_fetched_at
    stale = False
    if fetched_at:
        try:
            fa = datetime.fromisoformat(fetched_at.replace("Z", "+00:00"))
            if fa.tzinfo is None:
                fa = fa.replace(tzinfo=timezone.utc)
            stale = (now - fa) > timedelta(minutes=30)
        except ValueError:
            pass

    return CommuteRecommendation(
        profile_id=profile.id or "unsaved",
        profile_name=profile.name,
        direction=profile.direction,
        best=best,
        alternatives=alternatives,
        required_time=profile.required_time,
        note=" ".join(note_parts),
        generated_at=now.isoformat(),
        forecast_fetched_at=request.forecast_fetched_at,
        stale_forecast=stale,
    )