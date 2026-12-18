"""Explainable, lightweight daily planner driven by supplied live hourly forecasts."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any

from ..models import PlannerRequest


def _minutes(value: str) -> int:
    hour, minute = value[-5:].split(':')
    return int(hour) * 60 + int(minute)


def _clock(value: str) -> str:
    return value.split('T', 1)[-1][:5]


def _open_at(time: str, duration: int, commitments: list[dict[str, Any]]) -> bool:
    start = _minutes(_clock(time))
    end = start + duration
    for item in commitments:
        cstart = _minutes(item['start_time'])
        cend = cstart + item['duration_minutes']
        if start < cend and end > cstart:
            return False
    return True


def _number(hour: Any, key: str) -> float | None:
    value = getattr(hour, key, None)
    if value is None:
        return None
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def _pollution_penalty(hour: Any, mode: str = 'outdoor') -> float:
    multiplier = 0.3 if mode == 'indoor' else 0.12
    aqi = _number(hour, 'european_aqi')
    aqi_penalty = 0.0
    if aqi is not None:
        if aqi <= 50:
            aqi_penalty = 0.0
        elif aqi <= 150:
            aqi_penalty = (aqi - 50) * multiplier
        else:
            aqi_penalty = 100 * multiplier + min(65.0, (aqi - 150) * 0.5)

    pm25 = _number(hour, 'pm2_5')
    pm25_penalty = 0.0
    if pm25 is not None:
        pm_multiplier = 0.8 if mode == 'indoor' else 0.35
        if pm25 > 12:
            pm_cap = 90.0 if mode == 'indoor' else 60.0
            pm25_penalty = min(pm_cap, (pm25 - 12) * pm_multiplier)
    return max(aqi_penalty, pm25_penalty)


def _walk_penalties(hour: Any) -> list[tuple[str, float]]:
    temperature = _number(hour, 'temperature')
    aqi = _number(hour, 'european_aqi')
    pm25 = _number(hour, 'pm2_5')
    rain = _number(hour, 'precipitation_probability')
    wind = _number(hour, 'wind_kph')

    temperature_penalty = 0.0
    if temperature is not None:
        if temperature < 10:
            temperature_penalty = 10 + (10 - temperature) * 6
        elif temperature < 14:
            temperature_penalty = (14 - temperature) * 2.5
        elif temperature > 28:
            temperature_penalty = 10 + (temperature - 28) * 5
        elif temperature > 24:
            temperature_penalty = (temperature - 24) * 2.5

    pollution_penalty = _pollution_penalty(hour)
    rain_penalty = max(0.0, rain or 0.0) * 0.35
    wind_penalty = max(0.0, (wind or 0.0) - 20) * 1.25

    aqi_label = f'AQI {aqi:g}' if aqi is not None else f'PM2.5 {pm25:g} µg/m³' if pm25 is not None else 'Air-quality data unavailable'
    temperature_label = f'{temperature:g}°C' if temperature is not None else 'Temperature unavailable'
    rain_label = f'{rain:g}% rain chance' if rain is not None else 'Rain data unavailable'
    wind_label = f'{wind:g} km/h wind' if wind is not None else 'Wind data unavailable'

    return [
        (f'Temperature: {temperature_label} (ideal 14–24°C)', temperature_penalty),
        (f'Air quality: {aqi_label}', pollution_penalty),
        (rain_label, rain_penalty),
        (wind_label, wind_penalty),
    ]


def _walk_score(hour: Any) -> float:
    """Return a continuous 0–100 outdoor-walk comfort score."""
    score = 100 - sum(penalty for _, penalty in _walk_penalties(hour))
    return round(max(0.0, min(100.0, score)), 1)


def _walk_factors(hour: Any) -> list[str]:
    factors = _walk_penalties(hour)
    ranked = sorted(enumerate(factors), key=lambda item: (-item[1][1], item[0]))
    return [factor for _, (factor, _) in ranked[:2]]


def _format_time(value: str) -> str:
    minutes = _minutes(_clock(value))
    hour, minute = divmod(minutes, 60)
    return f"{hour % 12 or 12}:{minute:02d} {'AM' if hour < 12 else 'PM'}"


def _walk_reason(hour: Any, comparison: Any | None = None) -> str:
    temperature = _number(hour, 'temperature')
    aqi = _number(hour, 'european_aqi')
    pm25 = _number(hour, 'pm2_5')
    rain = _number(hour, 'precipitation_probability')
    wind = _number(hour, 'wind_kph')
    air_label = f'AQI {aqi:g}' if aqi is not None else f'PM2.5 {pm25:g} µg/m³' if pm25 is not None else 'AQI unavailable'
    reason = (
        f"Best slot: {temperature:g}°C, {air_label}, "
        f"{rain:g}% rain, and {wind:g} km/h wind."
        if None not in (temperature, rain, wind)
        else f"Best available slot: {air_label}; some weather factors are unavailable."
    )
    if comparison is not None and _walk_score(hour) - _walk_score(comparison) > 15:
        comparison_time = getattr(comparison, 'time', '')
        comparison_temperature = _number(comparison, 'temperature')
        comparison_aqi = _number(comparison, 'european_aqi')
        comparison_pm25 = _number(comparison, 'pm2_5')
        comparison_rain = _number(comparison, 'precipitation_probability')
        comparison_air = f'AQI {comparison_aqi:g}' if comparison_aqi is not None else f'PM2.5 {comparison_pm25:g} µg/m³' if comparison_pm25 is not None else 'AQI unavailable'
        if comparison_time and comparison_temperature is not None and comparison_rain is not None:
            reason += (
                f" {_format_time(comparison_time)} was worse "
                f"({comparison_temperature:g}°C, {comparison_air}, {comparison_rain:g}% rain)."
            )
    return reason


def _laundry_score(hour: Any, mode: str = 'outdoor') -> float:
    """Lower is better; all inputs are supplied by the live hourly forecast."""
    temperature = _number(hour, 'temperature')
    humidity = _number(hour, 'humidity')
    rain = _number(hour, 'precipitation_probability')
    wind = _number(hour, 'wind_kph')
    score = (rain or 0) * 2 + (humidity or 0) * 0.7
    score += max(0.0, 18 - temperature) * 3 if temperature is not None else 0
    score += max(0.0, (wind or 0) - 25) * 0.5
    score += _pollution_penalty(hour, mode)

    if mode == 'outdoor':
        solar = _number(hour, 'solar_radiation_w_m2')
        cloud = _number(hour, 'cloud_cover')
        sunlight_bonus = min(25.0, max(0.0, solar or 0.0) * 0.035)
        clear_sky_bonus = max(0.0, 100 - (cloud if cloud is not None else 100)) * 0.08
        score -= sunlight_bonus + clear_sky_bonus
    return round(score, 2)


def _laundry_factors(hour: Any, mode: str) -> list[str]:
    rain = _number(hour, 'precipitation_probability')
    humidity = _number(hour, 'humidity')
    temperature = _number(hour, 'temperature')
    aqi = _number(hour, 'european_aqi')
    pm25 = _number(hour, 'pm2_5')
    cloud = _number(hour, 'cloud_cover')
    solar = _number(hour, 'solar_radiation_w_m2')
    wind = _number(hour, 'wind_kph')
    air_label = f'AQI {aqi:g}' if aqi is not None else f'PM2.5 {pm25:g} µg/m³' if pm25 is not None else 'Air-quality data unavailable'
    factors = [
        (f'Rain probability: {rain:g}%' if rain is not None else 'Rain data unavailable', (rain or 0) * 2),
        (f'Humidity: {humidity:g}%' if humidity is not None else 'Humidity data unavailable', (humidity or 0) * 0.7),
        (f'Air quality: {air_label}', _pollution_penalty(hour, mode)),
        (f'Temperature: {temperature:g}°C' if temperature is not None else 'Temperature data unavailable', max(0.0, 18 - temperature) * 3 if temperature is not None else 0),
        (f'Wind: {wind:g} km/h' if wind is not None else 'Wind data unavailable', max(0.0, wind - 25) * 0.5 if wind is not None else 0),
    ]
    if mode == 'outdoor':
        factors.append((f'Sunlight: {solar:g} W/m²' if solar is not None else f'Cloud cover: {cloud:g}%' if cloud is not None else 'Sunlight and cloud data unavailable', min(25.0, max(0.0, solar or 0.0) * 0.035) if solar is not None else 0))
    ranked = sorted(enumerate(factors), key=lambda item: (-item[1][1], item[0]))
    return [factor for _, (factor, _) in ranked[:2]]


def _hour_for_time(hours: list[Any], time: str) -> Any | None:
    if not hours:
        return None
    target = _minutes(time)
    nearest = min(
        hours,
        key=lambda hour: (
            min(
                abs(_minutes(_clock(hour.time)) - target),
                1440 - abs(_minutes(_clock(hour.time)) - target),
            ),
            _minutes(_clock(hour.time)) > target,
        ),
    )
    distance = abs(_minutes(_clock(nearest.time)) - target)
    return nearest if min(distance, 1440 - distance) <= 60 else None


def generate(request: PlannerRequest) -> dict[str, Any]:
    commitments = [commitment.model_dump() for commitment in request.commitments]
    occupied = commitments.copy()
    items = [
        {
            'id': f'fixed-{index}',
            'time': commitment['start_time'],
            'title': commitment['title'],
            'duration_minutes': commitment['duration_minutes'],
            'fixed': True,
            'reason': 'A commitment you added. It is never moved automatically.',
            'factors': [],
        }
        for index, commitment in enumerate(commitments)
    ]
    wake = _minutes(request.profile.wake_time)
    sleep = _minutes(request.profile.sleep_time)
    eligible = [
        hour for hour in request.hourly
        if wake <= _minutes(_clock(hour.time)) <= sleep
    ]

    if request.profile.walking_minutes:
        walk_options = [
            hour for hour in eligible
            if _open_at(_clock(hour.time), request.profile.walking_minutes, occupied)
        ]
        ranked_walks = sorted(
            walk_options,
            key=lambda hour: (-_walk_score(hour), _minutes(_clock(hour.time))),
        )
        walk = ranked_walks[0] if ranked_walks else None
        if walk:
            score = _walk_score(walk)
            comparison = ranked_walks[1] if len(ranked_walks) > 1 else None
            reason = _walk_reason(walk, comparison)
            walk_item: dict[str, Any] = {
                'id': 'walk',
                'time': _clock(walk.time),
                'title': 'Walk',
                'duration_minutes': request.profile.walking_minutes,
                'fixed': False,
                'reason': reason,
                'factors': _walk_factors(walk),
                'score': score,
            }
            if score < 40:
                walk_item['needs_attention'] = True
                walk_item['warning'] = 'Even the best available walking slot has a low weather and air-quality score. Consider an indoor alternative.'
                walk_item['suggested_time'] = None
            items.append(walk_item)
            occupied.append({
                'start_time': _clock(walk.time),
                'duration_minutes': request.profile.walking_minutes,
            })
        else:
            items.append({
                'id': 'walk',
                'time': None,
                'title': 'Walk',
                'duration_minutes': request.profile.walking_minutes,
                'fixed': False,
                'needs_attention': True,
                'suggested_time': None,
                'warning': 'No unoccupied forecast slot is available during your selected hours.',
                'reason': 'No unoccupied forecast slot is available during your selected hours. Consider an indoor alternative.',
                'factors': [],
            })

    if request.profile.laundry_needed:
        mode = request.profile.mode
        options = [
            hour for hour in eligible
            if (mode == 'indoor' or hour.precipitation_probability < 50)
            and _open_at(_clock(hour.time), 30, occupied)
        ]
        ranked_laundry = sorted(
            options,
            key=lambda hour: (_laundry_score(hour, mode), _minutes(_clock(hour.time))),
        )
        laundry = ranked_laundry[0] if ranked_laundry else None
        if laundry:
            score = _laundry_score(laundry, mode)
            comparison = ranked_laundry[1] if len(ranked_laundry) > 1 else None
            laundry_aqi = _number(laundry, 'european_aqi')
            laundry_pm25 = _number(laundry, 'pm2_5')
            air_label = f'AQI {laundry_aqi:g}' if laundry_aqi is not None else f'PM2.5 {laundry_pm25:g} µg/m³' if laundry_pm25 is not None else 'air quality unavailable'
            reason = (
                f"Best {mode} drying start: {laundry.precipitation_probability}% rain, "
                f"{laundry.humidity}% humidity, and {air_label}."
            )
            if comparison is not None and _laundry_score(comparison, mode) - score > 15:
                reason += (
                    f" {_format_time(comparison.time)} was less suitable "
                    f"({comparison.precipitation_probability}% rain, {comparison.humidity}% humidity)."
                )
            items.append({
                'id': 'laundry',
                'time': _clock(laundry.time),
                'title': 'Start laundry',
                'duration_minutes': 30,
                'fixed': False,
                'reason': reason,
                'factors': _laundry_factors(laundry, mode),
                'score': score,
            })
            occupied.append({'start_time': _clock(laundry.time), 'duration_minutes': 30})
        else:
            items.append({
                'id': 'laundry',
                'time': None,
                'title': 'Start laundry',
                'duration_minutes': 30,
                'fixed': False,
                'needs_attention': True,
                'suggested_time': None,
                'warning': f'No unoccupied {mode} drying window was found.',
                'reason': f'No unoccupied {mode} drying window was found. Consider another time or drying mode.',
                'factors': [],
            })

    for item in items:
        if not item['fixed'] or 'walk' not in item['title'].lower():
            continue
        fixed_hour = _hour_for_time(request.hourly, item['time'])
        if fixed_hour is None:
            continue
        fixed_score = _walk_score(fixed_hour)
        item['score'] = fixed_score
        item['factors'] = _walk_factors(fixed_hour)
        if fixed_score >= 40:
            continue
        alternatives = [
            hour for hour in eligible
            if _walk_score(hour) > fixed_score + 20
            and _open_at(_clock(hour.time), item['duration_minutes'], occupied)
        ]
        best_alternative = min(
            alternatives,
            key=lambda hour: (-_walk_score(hour), _minutes(_clock(hour.time))),
            default=None,
        )
        item['needs_attention'] = True
        item['suggested_time'] = _clock(best_alternative.time) if best_alternative else None
        conditions = (
            f"{_number(fixed_hour, 'temperature'):g}°C and AQI "
            f"{_number(fixed_hour, 'european_aqi'):g}"
            if _number(fixed_hour, 'temperature') is not None and _number(fixed_hour, 'european_aqi') is not None
            else f"a weather and air-quality score of {fixed_score:g}/100"
        )
        if best_alternative:
            item['warning'] = (
                f"Poor walking conditions at {item['time']}: {conditions}. "
                f"Consider {_clock(best_alternative.time)} instead; it scores {_walk_score(best_alternative):g}/100."
            )
        else:
            item['warning'] = (
                f"Poor walking conditions at {item['time']}: {conditions}. "
                "No unoccupied forecast hour improves the score by more than 20 points."
            )

    items.sort(key=lambda item: _minutes(item['time']) if item.get('time') else 1441)
    fetched_at = request.forecast_fetched_at
    if fetched_at is not None and fetched_at.tzinfo is None:
        fetched_at = fetched_at.replace(tzinfo=timezone.utc)
    stale_forecast = (
        fetched_at is not None
        and datetime.now(timezone.utc) - fetched_at > timedelta(minutes=30)
    )
    return {
        'date': request.date,
        'items': items,
        'explanation': 'Fixed commitments are protected. Flexible activities use your available hours and the supplied live hourly forecast.',
        'generated_at': datetime.now().isoformat(),
        'forecast_fetched_at': fetched_at.isoformat() if fetched_at else None,
        'stale_forecast': stale_forecast,
    }
