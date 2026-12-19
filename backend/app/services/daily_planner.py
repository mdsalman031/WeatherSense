"""Daily Activity Planner engine.

Independent of services/planner.py. Owns its own activity catalog,
scoring, and slot resolution. The old single-engine planner continues
to run at /planner/generate unchanged.
"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any

from ..models_planner import (
    ActivityConfig,
    DailyPlanItem,
    DailyPlanRequest,
    DailyPlanResponse,
    DailyRoutine,
    FixedCommitment,
)


# ─────────────────────────────────────────────────────────────────────────
# Activity catalog — defaults so users don't configure everything manually
# ─────────────────────────────────────────────────────────────────────────

ACTIVITY_CATALOG: dict[str, ActivityConfig] = {
    # Health and fitness
    "exercise": ActivityConfig(
        id="exercise", name="Exercise", category="fitness",
        duration_minutes=45, indoor=False, weather_sensitive=True,
        preferred_conditions="14–24°C, low rain, AQI under 80",
        preferred_windows=["morning", "evening"],
    ),
    "walking": ActivityConfig(
        id="walking", name="Walking", category="fitness",
        duration_minutes=30, indoor=False, weather_sensitive=True,
        preferred_conditions="10–26°C, no rain, light wind",
        preferred_windows=["morning", "evening"],
    ),
    "yoga": ActivityConfig(
        id="yoga", name="Yoga", category="fitness",
        duration_minutes=30, indoor=True, weather_sensitive=False,
        preferred_conditions="Any",
        preferred_windows=["morning"],
    ),
    "outdoor_sports": ActivityConfig(
        id="outdoor_sports", name="Outdoor sports", category="fitness",
        duration_minutes=60, indoor=False, weather_sensitive=True,
        preferred_conditions="15–26°C, dry, low wind",
        preferred_windows=["afternoon", "evening"],
    ),
    # Household
    "laundry": ActivityConfig(
        id="laundry", name="Laundry", category="household",
        duration_minutes=30, indoor=False, weather_sensitive=True,
        preferred_conditions="Low rain, moderate humidity, some sun",
        preferred_windows=["morning", "afternoon"],
    ),
    "cleaning": ActivityConfig(
        id="cleaning", name="Cleaning", category="household",
        duration_minutes=45, indoor=True, weather_sensitive=False,
        preferred_conditions="Any",
        preferred_windows=["morning", "afternoon"],
    ),
    "cooking": ActivityConfig(
        id="cooking", name="Cooking", category="household",
        duration_minutes=45, indoor=True, weather_sensitive=False,
        preferred_conditions="Any",
        preferred_windows=["evening"],
    ),
    "gardening": ActivityConfig(
        id="gardening", name="Gardening", category="household",
        duration_minutes=60, indoor=False, weather_sensitive=True,
        preferred_conditions="10–28°C, no rain, moderate sun",
        preferred_windows=["morning", "afternoon"],
    ),
    # Daily responsibilities
    "grocery": ActivityConfig(
        id="grocery", name="Grocery shopping", category="responsibilities",
        duration_minutes=45, indoor=False, weather_sensitive=True,
        preferred_conditions="Mild, dry, low wind",
        preferred_windows=["morning", "afternoon"],
    ),
    "errands": ActivityConfig(
        id="errands", name="Errands", category="responsibilities",
        duration_minutes=45, indoor=False, weather_sensitive=True,
        preferred_conditions="Mild, dry",
        preferred_windows=["afternoon"],
    ),
    "meal_prep": ActivityConfig(
        id="meal_prep", name="Meal preparation", category="responsibilities",
        duration_minutes=30, indoor=True, weather_sensitive=False,
        preferred_conditions="Any",
        preferred_windows=["morning"],
    ),
    "household_tasks": ActivityConfig(
        id="household_tasks", name="Other household responsibilities", category="responsibilities",
        duration_minutes=30, indoor=True, weather_sensitive=False,
        preferred_conditions="Any",
        preferred_windows=["afternoon"],
    ),
    # Personal
    "reading": ActivityConfig(
        id="reading", name="Reading", category="personal",
        duration_minutes=30, indoor=True, weather_sensitive=False,
        preferred_conditions="Any",
        preferred_windows=["evening"],
    ),
    "studying": ActivityConfig(
        id="studying", name="Studying", category="personal",
        duration_minutes=60, indoor=True, weather_sensitive=False,
        preferred_conditions="Any",
        preferred_windows=["morning", "evening"],
    ),
    "meditation": ActivityConfig(
        id="meditation", name="Meditation", category="personal",
        duration_minutes=15, indoor=False, weather_sensitive=True,
        preferred_conditions="Mild, dry, quiet outdoor conditions",
        preferred_windows=["morning"],
    ),
    "relaxation": ActivityConfig(
        id="relaxation", name="Relaxation", category="personal",
        duration_minutes=30, indoor=True, weather_sensitive=False,
        preferred_conditions="Any",
        preferred_windows=["evening"],
    ),
}


def get_catalog() -> list[ActivityConfig]:
    return list(ACTIVITY_CATALOG.values())


# ─────────────────────────────────────────────────────────────────────────
# Time helpers
# ─────────────────────────────────────────────────────────────────────────

def _minutes(value: str) -> int:
    hour, minute = value.split(":")[:2]
    return int(hour) * 60 + int(minute)


def _clock(value: str) -> str:
    return value.split("T", 1)[-1][:5]


def _hour_minutes(value: str) -> int:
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


# ─────────────────────────────────────────────────────────────────────────
# Activity-specific weather scoring — each activity has its own logic
# ─────────────────────────────────────────────────────────────────────────

def _num(hour: dict, key: str) -> float | None:
    v = hour.get(key)
    if v is None:
        return None
    try:
        return float(v)
    except (TypeError, ValueError):
        return None


def _score_laundry(hour: dict) -> tuple[float, list[str]]:
    """Higher is better. Laundry depends on drying conditions."""
    temp = _num(hour, "temperature")
    humidity = _num(hour, "humidity")
    rain = _num(hour, "precipitation_probability") or 0.0
    wind = _num(hour, "wind_kph") or 0.0
    solar = _num(hour, "solar_radiation_w_m2")
    cloud = _num(hour, "cloud_cover")

    score = 100.0
    reasons: list[str] = []

    score -= rain * 2.0
    if rain > 30:
        reasons.append(f"Rain risk {rain:.0f}%")
    score -= (humidity or 60) * 0.6
    if humidity is not None and humidity > 70:
        reasons.append(f"High humidity {humidity:.0f}%")
    if temp is not None and temp < 16:
        score -= (16 - temp) * 4
        reasons.append(f"Cool {temp:.0f}°C")
    if wind > 30:
        score -= (wind - 30) * 0.8
        reasons.append(f"Strong wind {wind:.0f} km/h")
    if solar is not None:
        score += min(20.0, solar * 0.03)
    if cloud is not None:
        score += max(0.0, (100 - cloud) * 0.06)

    return max(0.0, min(100.0, score)), reasons


def _score_walking(hour: dict) -> tuple[float, list[str]]:
    temp = _num(hour, "temperature")
    rain = _num(hour, "precipitation_probability") or 0.0
    wind = _num(hour, "wind_kph") or 0.0
    aqi = _num(hour, "european_aqi")
    pm25 = _num(hour, "pm2_5")

    score = 100.0
    reasons: list[str] = []
    if temp is not None:
        if temp < 10:
            score -= (10 - temp) * 6
            reasons.append(f"Cold {temp:.0f}°C")
        elif temp < 14:
            score -= (14 - temp) * 2.5
        elif temp > 28:
            score -= (temp - 28) * 5
            reasons.append(f"Hot {temp:.0f}°C")
        elif temp > 24:
            score -= (temp - 24) * 2.5
    score -= rain * 0.4
    if rain > 40:
        reasons.append(f"Rain {rain:.0f}%")
    if wind > 20:
        score -= (wind - 20) * 1.2
        reasons.append(f"Wind {wind:.0f} km/h")
    if aqi is not None and aqi > 80:
        score -= (aqi - 80) * 0.5
        reasons.append(f"AQI {aqi:.0f}")
    if pm25 is not None and pm25 > 35:
        score -= (pm25 - 35) * 0.8
    return max(0.0, min(100.0, score)), reasons


def _score_exercise(hour: dict) -> tuple[float, list[str]]:
    base, reasons = _score_walking(hour)
    # Exercise is stricter on heat and air quality
    temp = _num(hour, "temperature")
    aqi = _num(hour, "european_aqi")
    score = base
    if temp is not None and temp > 26:
        score -= (temp - 26) * 4
        reasons.append(f"Too hot {temp:.0f}°C")
    if aqi is not None and aqi > 60:
        score -= (aqi - 60) * 0.7
        reasons.append(f"Air quality AQI {aqi:.0f}")
    return max(0.0, min(100.0, score)), reasons


def _score_meditation(hour: dict) -> tuple[float, list[str]]:
    # Only needs mild, dry weather
    temp = _num(hour, "temperature")
    rain = _num(hour, "precipitation_probability") or 0.0
    score = 90.0
    reasons: list[str] = []
    if temp is not None and (temp < 8 or temp > 32):
        score -= 40
        reasons.append(f"Uncomfortable {temp:.0f}°C")
    if rain > 40:
        score -= 30
        reasons.append(f"Rain {rain:.0f}%")
    return max(0.0, min(100.0, score)), reasons


def _score_outdoor_sports(hour: dict) -> tuple[float, list[str]]:
    return _score_exercise(hour)


def _score_gardening(hour: dict) -> tuple[float, list[str]]:
    temp = _num(hour, "temperature")
    rain = _num(hour, "precipitation_probability") or 0.0
    solar = _num(hour, "solar_radiation_w_m2")
    score = 90.0
    reasons: list[str] = []
    if temp is not None and (temp < 10 or temp > 30):
        score -= 35
        reasons.append(f"Extreme {temp:.0f}°C")
    if rain > 30:
        score -= rain * 0.8
        reasons.append(f"Rain {rain:.0f}%")
    if solar is not None and solar > 600:
        score -= 10
        reasons.append("Strong sun")
    return max(0.0, min(100.0, score)), reasons


def _score_grocery(hour: dict) -> tuple[float, list[str]]:
    return _score_walking(hour)


def _score_errands(hour: dict) -> tuple[float, list[str]]:
    return _score_walking(hour)


SCORERS = {
    "laundry": _score_laundry,
    "walking": _score_walking,
    "exercise": _score_exercise,
    "meditation": _score_meditation,
    "outdoor_sports": _score_outdoor_sports,
    "gardening": _score_gardening,
    "grocery": _score_grocery,
    "errands": _score_errands,
}


def _score(activity_id: str, hour: dict, indoor: bool) -> tuple[float, list[str]]:
    if indoor:
        return 100.0, ["Indoor activity — weather-independent"]
    scorer = SCORERS.get(activity_id)
    if scorer:
        return scorer(hour)
    # Default: mild weather preference
    return _score_walking(hour)


def _status_from_score(score: float) -> str:
    if score >= 70:
        return "Good"
    if score >= 45:
        return "Moderate"
    return "Poor"


# ─────────────────────────────────────────────────────────────────────────
# Slot resolution
# ─────────────────────────────────────────────────────────────────────────

def _fits(start_min: int, duration: int, occupied: list[tuple[int, int]]) -> bool:
    end = start_min + duration
    for ostart, oend in occupied:
        if start_min < oend and end > ostart:
            return False
    return True


def _available_intervals(
    routine: DailyRoutine,
    commitments: list[FixedCommitment],
    personal_blocks: list[tuple[int, int]],
) -> list[tuple[int, int]]:
    wake = _minutes(routine.wake_time)
    sleep = _minutes(routine.sleep_time)
    # Sleep before wake means the routine spans midnight — clamp to 24h view
    if sleep <= wake:
        sleep += 1440
    busy: list[tuple[int, int]] = []
    for c in commitments:
        s, e = _minutes(c.start_time), _minutes(c.end_time)
        if e <= s:
            e += 1440
        busy.append((s, e))
    for ps, pe in personal_blocks:
        busy.append((ps, pe))
    busy.sort()
    free: list[tuple[int, int]] = []
    cursor = wake
    for bs, be in busy:
        if be <= cursor:
            continue
        if bs > cursor:
            free.append((cursor, min(bs, sleep)))
        cursor = max(cursor, be)
        if cursor >= sleep:
            break
    if cursor < sleep:
        free.append((cursor, sleep))
    # Clamp back to [wake, sleep mod 1440]
    return [(max(wake, s), min(sleep, e)) for s, e in free if e > s]


def _hour_for_time(hourly: list[dict], minutes_of_day: int) -> dict | None:
    """Return the closest hourly forecast bucket within ±60 min."""
    if not hourly:
        return None
    best: tuple[int, dict | None] = (10_000, None)
    for h in hourly:
        hmin = _hour_minutes(h["time"])
        dist = min(abs(hmin - minutes_of_day), 1440 - abs(hmin - minutes_of_day))
        if dist < best[0]:
            best = (dist, h)
    if best[0] <= 60:
        return best[1]
    return None


def _score_slot(activity: ActivityConfig, start_min: int, duration: int,
                hourly: list[dict]) -> tuple[float, list[str], list[str]]:
    """Score a proposed (start, duration) slot. Returns (score, factors, reasons)."""
    # Sample the forecast at the middle of the slot
    mid = start_min + duration // 2
    hour = _hour_for_time(hourly, mid)
    if hour is None:
        return 0.0, [], ["Forecast data unavailable for this time"]
    score, reasons = _score(activity.id, hour, activity.indoor)
    factors = list(reasons)[:2]
    return score, factors, reasons


def _find_slot(activity: ActivityConfig, duration: int,
               available: list[tuple[int, int]],
               occupied: list[tuple[int, int]],
               hourly: list[dict],
               allow_any: bool = False) -> dict[str, Any] | None:
    """Find the best slot in the available intervals for one activity."""
    candidates: list[tuple[float, int, tuple[int, int]]] = []
    for start_int, end_int in available:
        cursor = start_int
        while cursor + duration <= end_int:
            # Only evaluate slots aligned to :00 or :30 for readable schedules
            if cursor % 30 == 0 or cursor == start_int:
                if _fits(cursor, duration, occupied):
                    score, _, _ = _score_slot(activity, cursor, duration, hourly)
                    # Indoor activities always fit; outdoor need a real window
                    threshold = 0.0 if allow_any else (20.0 if activity.indoor else 40.0)
                    if score >= threshold:
                        candidates.append((score, cursor, (start_int, end_int)))
            cursor += 30
    if not candidates:
        return None
    candidates.sort(key=lambda c: (-c[0], c[1]))
    best_score, best_start, _ = candidates[0]
    _, factors, reasons = _score_slot(activity, best_start, duration, hourly)
    return {
        "start_min": best_start,
        "end_min": best_start + duration,
        "score": best_score,
        "factors": factors,
        "reasons": reasons,
    }


# ─────────────────────────────────────────────────────────────────────────
# Main generator
# ─────────────────────────────────────────────────────────────────────────

def generate_plan(request: DailyPlanRequest) -> DailyPlanResponse:
    commitments = request.commitments
    personal_blocks = [
        (_minutes(pb.start_time), _minutes(pb.end_time))
        for pb in request.routine.personal_blocks
    ]

    occupied: list[tuple[int, int]] = []
    items: list[DailyPlanItem] = []

    # Fixed commitments become fixed items
    for idx, c in enumerate(commitments):
        s, e = _minutes(c.start_time), _minutes(c.end_time)
        if e <= s:
            e += 1440
        occupied.append((s, e))
        items.append(DailyPlanItem(
            id=f"fixed-{idx}",
            time=c.start_time,
            end_time=c.end_time,
            title=c.name,
            duration_minutes=e - s,
            fixed=True,
            reason="Fixed commitment — never moved automatically.",
        ))

    # Personal time blocks are soft constraints — block time but can be moved
    for idx, pb in enumerate(request.routine.personal_blocks):
        s, e = _minutes(pb.start_time), _minutes(pb.end_time)
        occupied.append((s, e))
        items.append(DailyPlanItem(
            id=f"personal-{idx}",
            time=pb.start_time,
            end_time=pb.end_time,
            title=pb.label,
            duration_minutes=e - s,
            fixed=True,
            reason="Personal time block from your routine.",
        ))

    available = _available_intervals(request.routine, commitments, personal_blocks)

    # Schedule each selected activity, best-scoring first to reserve prime slots
    selected_ids = [a for a in request.selected_activities.activity_ids
                    if a in ACTIVITY_CATALOG]

    # Compute best possible score per activity (to schedule constrained ones first)
    def _potential(activity: ActivityConfig) -> float:
        best = 0.0
        for s, e in available:
            cursor = s
            while cursor + activity.duration_minutes <= e:
                sc, _, _ = _score_slot(activity, cursor, activity.duration_minutes, request.hourly)
                best = max(best, sc)
                cursor += 60
        return best

    ordered = sorted(
        selected_ids,
        key=lambda aid: (
            not ACTIVITY_CATALOG[aid].indoor,   # outdoor first (more constrained)
            _potential(ACTIVITY_CATALOG[aid]),
        ),
    )

    for aid in ordered:
        activity = ACTIVITY_CATALOG[aid]
        duration = request.selected_activities.duration_overrides.get(
            aid, activity.duration_minutes
        )
        slot = _find_slot(activity, duration, available, occupied, request.hourly)
        if slot:
            start_min = slot["start_min"]
            end_min = slot["end_min"]
            occupied.append((start_min, end_min))
            status = _status_from_score(slot["score"])
            reason = (
                slot["reasons"][0] if slot["reasons"]
                else f"Scheduled during {activity.indoor and 'indoor' or 'outdoor'} availability"
            )
            items.append(DailyPlanItem(
                id=f"activity-{aid}",
                time=_format_clock(start_min),
                end_time=_format_clock(end_min),
                title=activity.name,
                activity_id=aid,
                duration_minutes=duration,
                fixed=False,
                reason=f"{status} conditions — {reason}.",
                factors=slot["factors"],
                score=round(slot["score"], 1),
            ))
        else:
            # Try again with relaxed threshold — but flag it
            relaxed = _find_slot(activity, duration, available, occupied,
                                 request.hourly, allow_any=True)
            if relaxed:
                start_min = relaxed["start_min"]
                end_min = relaxed["end_min"]
                occupied.append((start_min, end_min))
                items.append(DailyPlanItem(
                    id=f"activity-{aid}",
                    time=_format_clock(start_min),
                    end_time=_format_clock(end_min),
                    title=activity.name,
                    activity_id=aid,
                    duration_minutes=duration,
                    fixed=False,
                    reason=(
                        "Best available slot, but conditions are below the "
                        "preferred range for this activity."
                    ),
                    factors=relaxed["factors"],
                    score=round(relaxed["score"], 1),
                    needs_attention=True,
                    warning=(
                        f"{activity.name} has limited suitable windows today. "
                        "Consider postponing or doing an indoor alternative."
                    ),
                ))
            else:
                items.append(DailyPlanItem(
                    id=f"activity-{aid}",
                    time=None,
                    end_time=None,
                    title=activity.name,
                    activity_id=aid,
                    duration_minutes=duration,
                    fixed=False,
                    needs_attention=True,
                    warning=(
                        f"No suitable slot found for {activity.name} during your "
                        "available hours. Your routine and commitments leave no "
                        "weather-appropriate window."
                    ),
                    reason="Could not schedule — see warning.",
                ))

    # Sort chronologically; unscheduled go to the end
    def sort_key(it: DailyPlanItem):
        if it.time is None:
            return (1, 1441)
        return (0, _minutes(it.time))
    items.sort(key=sort_key)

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

    return DailyPlanResponse(
        date=request.date,
        items=items,
        explanation=(
            "Fixed commitments are protected. Each flexible activity is placed "
            "in the best available weather slot, using activity-specific criteria. "
            "Activities that could not be placed show why."
        ),
        generated_at=now.isoformat(),
        forecast_fetched_at=request.forecast_fetched_at,
        stale_forecast=stale,
    )