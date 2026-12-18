"""Activity heuristics use forecast slots, not a universal weather score.

Drying estimates assume a 5 kg, normally spaced load and a one-hour wash cycle.
Ranges are widened for unknown airflow, sun exposure, and fabric variation.
These are planning estimates, not measured drying times or safety guarantees.
"""
from __future__ import annotations

from datetime import datetime
from math import ceil
from typing import Any


ACTIVITIES = [
    {'id': 'laundry', 'name': 'Laundry & Drying', 'category': 'Home care', 'description': 'Compare drying windows, rain risk, and estimated load drying time.'},
    {'id': 'commute', 'name': 'Commuting & Travel', 'category': 'Travel', 'description': 'Choose a weather-aware departure without inventing route traffic or travel time.'},
    {'id': 'exercise', 'name': 'Exercise & Outdoors', 'category': 'Outdoors', 'description': 'Review weather, UV, and air-quality conditions for outdoor activity.'},
    {'id': 'morning', 'name': 'Morning Routine & Sleep', 'category': 'Daily routine', 'description': 'Plan outdoor routines around temperature, daylight, and forecast conditions.'},
    {'id': 'home-care', 'name': 'Home Care & Ventilation', 'category': 'Home care', 'description': 'Find calmer outdoor windows while accounting for air quality and rain.'},
    {'id': 'condensation', 'name': 'Dampness & Condensation', 'category': 'Home care', 'description': 'Estimate potential moisture risk using optional indoor readings.'},
    {'id': 'health', 'name': 'Health & Personal Comfort', 'category': 'Comfort', 'description': 'General environmental precautions based on forecast conditions.'},
    {'id': 'outdoor', 'name': 'Outdoor Responsibilities', 'category': 'Outdoors', 'description': 'Check weather windows for errands and other outdoor tasks.'},
]

FABRIC_FACTORS = {
    'synthetic': 0.78,
    'linen': 0.82,
    'cotton': 1.0,
    'mixed': 1.05,
    'custom': 1.1,
    'wool': 1.28,
    'denim': 1.42,
}

# Hard eligibility thresholds — a slot failing these is never recommended.
EXERCISE_AQI_HARD_LIMIT = 200
EXERCISE_COLD_HARD_LIMIT = 0
EXERCISE_HEAT_HARD_LIMIT = 40


def _hour(value: str) -> int:
    try:
        return datetime.fromisoformat(value).hour
    except (TypeError, ValueError):
        return 12


def _period_dates(forecast: dict[str, Any], period: str) -> set[str]:
    days = forecast.get('daily', [])
    if period == 'today':
        return {days[0]['date']} if days else set()
    if period == 'tomorrow':
        return {days[1]['date']} if len(days) > 1 else set()
    return {day['date'] for day in days}


def _in_time_preference(hour: int, preference: str) -> bool:
    return (
        preference == 'any'
        or (preference == 'morning' and 5 <= hour < 12)
        or (preference == 'afternoon' and 12 <= hour < 17)
        or (preference == 'evening' and 17 <= hour < 23)
    )


def _clamp(value: float, low: float, high: float) -> float:
    return max(low, min(high, value))


def _drying_range(slot: dict[str, Any], preferences: dict[str, Any]) -> dict[str, float]:
    """Heuristic drying duration in hours. Clamped to [1.5, 24] for any fabric/load.

    Model: base 5h for 5 kg cotton at 20°C, 55% humidity, 10 km/h wind.
    Humidity, temperature, wind, solar, fabric, load, indoor, and fan all adjust.
    """
    fabric = preferences.get('fabric', 'cotton')
    try:
        load_kg = _clamp(float(preferences.get('load_kg', 5)), 0.5, 15.0)
    except (TypeError, ValueError):
        load_kg = 5.0

    humidity = slot.get('humidity')
    temperature = slot.get('temperature')
    wind = slot.get('wind_kph')
    solar = slot.get('solar_radiation_w_m2')

    base = 5.0 * (load_kg / 5.0) * FABRIC_FACTORS.get(fabric, 1.0)

    if humidity is not None:
        # 55% is neutral; each +10% adds ~7% time, each -10% removes ~7%
        base *= _clamp(1 + (humidity - 55) / 140, 0.70, 1.60)
    if temperature is not None:
        # 20°C is neutral; colder slows drying, hotter accelerates
        base *= _clamp(1 - (temperature - 20) / 100, 0.65, 1.35)
    if wind is not None:
        # 10 km/h is neutral; stronger wind helps up to a point
        base *= _clamp(1 - (wind - 10) / 100, 0.70, 1.15)

    if preferences.get('indoor', False):
        base *= 1.45
        if preferences.get('fan_available', False):
            base *= 0.80
    else:
        # Outdoor: solar radiation is the only sun signal we trust
        if solar is not None:
            if solar >= 300:
                base *= 0.85
            elif solar < 50:
                base *= 1.10

    base = _clamp(base, 1.5, 24.0)
    return {'min': round(max(1.0, base * 0.75), 1), 'max': round(min(24.0, max(1.5, base * 1.35)), 1)}


def _score_slot(activity_id: str, slot: dict[str, Any], preferences: dict[str, Any]) -> dict[str, Any]:
    required = ('temperature', 'humidity', 'wind_kph', 'precipitation_probability')
    if any(slot.get(key) is None for key in required):
        return {'score': 0, 'status': 'Insufficient Data', 'reasons': ['Some required hourly weather data is unavailable.'], 'eligible': False}

    temperature = slot['temperature']
    feels_like = slot.get('feels_like') if slot.get('feels_like') is not None else temperature
    humidity = slot['humidity']
    wind = slot['wind_kph']
    rain = slot['precipitation_probability']
    visibility = slot.get('visibility_km')
    uv = slot.get('uv_index')
    aqi = slot.get('european_aqi')
    score = 100
    reasons: list[str] = []
    eligible = True

    if activity_id == 'laundry':
        indoor = preferences.get('indoor', False)
        rain_amount = slot.get('precipitation')
        if (rain >= 70 or (rain_amount is not None and rain_amount >= 2)) and not indoor:
            eligible = False
            reasons.append('Rain probability or intensity makes this a poor outdoor drying window.')
        elif rain >= 40 and not indoor:
            score -= 35
            reasons.append('Rain probability is elevated during this drying window.')
        if humidity >= 80:
            score -= 25
            reasons.append('High humidity is likely to slow drying.')
        elif humidity <= 55:
            score += 5
            reasons.append('Relatively low humidity supports faster drying.')
        if 5 <= wind <= 25:
            score += 5
            reasons.append('A light-to-moderate breeze can improve outdoor airflow.')
        solar = slot.get('solar_radiation_w_m2')
        if not indoor and solar is not None and solar >= 300:
            score += 5
            reasons.append('Available solar radiation may support outdoor drying.')
        if indoor and aqi is not None and aqi > 150:
            score -= 15
            reasons.append('Indoor drying during poor outdoor AQI may deposit fine particles on clothes.')

    elif activity_id == 'commute':
        mode = preferences.get('transport_mode', 'walking')
        if rain >= 60:
            score -= 25
            reasons.append('Rain may make the journey less comfortable.')
        if visibility is not None and visibility < 1:
            score -= 35
            reasons.append('Low forecast visibility calls for extra caution.')
        elif 'fog' in str(slot.get('condition', '')).lower():
            score -= 18
            reasons.append('Fog is forecast; allow extra time and visibility precautions.')
        if wind >= 30 and mode in {'bicycle', 'two_wheeler'}:
            score -= 20
            reasons.append('Strong crosswind may affect balance on a bicycle or two-wheeler.')
        elif wind >= 40:
            score -= 18
            reasons.append('Strong wind may affect travel comfort, especially on two-wheelers.')
        if aqi is not None and aqi > 100:
            score -= 15
            reasons.append('Air quality is poor; consider limiting prolonged outdoor exposure.')

    elif activity_id in {'exercise', 'morning', 'health'}:
        intensity = preferences.get('intensity', 'moderate')
        sensitivity = preferences.get('sensitivity', 'none')
        activity_type = preferences.get('exercise_type', 'walking')
        heat_limit = 33 if sensitivity == 'heat' else 36
        cold_limit = 8 if sensitivity == 'cold' else 5

        if feels_like >= EXERCISE_HEAT_HARD_LIMIT:
            eligible = False
            reasons.append('Feels-like temperature is dangerously high for outdoor activity.')
        elif feels_like <= EXERCISE_COLD_HARD_LIMIT:
            eligible = False
            reasons.append('Feels-like temperature is dangerously low for outdoor activity.')
        elif feels_like >= heat_limit:
            score -= 35
            reasons.append('High feels-like temperature increases heat discomfort; consider a cooler slot.')
        elif feels_like >= 32:
            score -= 18
            reasons.append('Warm conditions favor a shorter or lower-intensity activity.')
        elif feels_like <= cold_limit:
            score -= 25
            reasons.append('Cold conditions call for warm layers and a gradual start.')

        if activity_id == 'morning' and slot.get('_outside_daylight'):
            score -= 12
            reasons.append('This slot is outside the forecast daylight period.')
        if intensity == 'high' and feels_like >= 30:
            score -= 12
            reasons.append('High-intensity exercise is less suitable in warm conditions.')
        if rain >= 60:
            score -= 25
            reasons.append('Rain may make outdoor activity uncomfortable.')
        if humidity >= 85:
            score -= 12
            reasons.append('High humidity may make exertion feel harder.')
        if wind >= 40:
            score -= 15
            reasons.append('Strong wind may reduce comfort.')
        if activity_id == 'exercise' and activity_type in {'cycling', 'outdoor_workout'} and wind >= 30:
            score -= 10
            reasons.append('Wind can be more disruptive for this outdoor activity.')
        if uv is not None and uv >= 8:
            score -= 18
            reasons.append('UV is very high; seek shade and use sun protection.')

        if aqi is not None and aqi >= EXERCISE_AQI_HARD_LIMIT:
            eligible = False
            reasons.append('Air quality is hazardous; outdoor exertion is not recommended.')
        elif aqi is not None and aqi > 100:
            score -= 25
            reasons.append('Air quality is poor; consider an indoor alternative.')
        if aqi is None:
            reasons.append('Air-quality data is unavailable for this forecast slot.')
        if activity_id == 'health' and (feels_like >= 32 or (aqi is not None and aqi > 80) or (uv is not None and uv >= 8)):
            reasons.append('People more sensitive to heat, air pollution, or strong UV may need additional precautions.')

    elif activity_id == 'home-care':
        if rain >= 50:
            score -= 30
            reasons.append('Rain makes outdoor airing or household work less suitable.')
        if wind >= 40:
            score -= 15
            reasons.append('Strong wind may make open-window ventilation uncomfortable.')
        if aqi is not None and aqi > 100:
            score -= 25
            reasons.append('Outdoor air quality is poor; avoid prolonged window ventilation.')
        reasons.append('Outdoor humidity alone cannot determine whether indoor ventilation will reduce indoor humidity.')

    elif activity_id == 'condensation':
        indoor_temperature = preferences.get('indoor_temperature')
        indoor_humidity = preferences.get('indoor_humidity')
        if indoor_temperature is None or indoor_humidity is None:
            return {
                'score': 0,
                'status': 'Insufficient Data',
                'reasons': ['Add indoor temperature and humidity readings to estimate potential condensation risk.'],
                'eligible': True,
            }
        try:
            indoor_temperature = float(indoor_temperature)
            indoor_humidity = float(indoor_humidity)
        except (TypeError, ValueError):
            return {'score': 0, 'status': 'Insufficient Data', 'reasons': ['Indoor readings are invalid.'], 'eligible': True}
        if not -20 <= indoor_temperature <= 60 or not 0 <= indoor_humidity <= 100:
            return {'score': 0, 'status': 'Insufficient Data', 'reasons': ['Indoor readings are outside valid ranges.'], 'eligible': True}
        dew_point = slot.get('dew_point')
        if indoor_humidity >= 70:
            score -= 35
            reasons.append('User-reported indoor humidity is elevated.')
        if dew_point is not None and indoor_temperature - dew_point <= 3:
            score -= 30
            reasons.append('Indoor temperature is close to the outdoor dew point; cool surfaces may be more moisture-prone.')
        reasons.append('This is an estimated environmental risk, not confirmation of condensation or mould.')

    elif activity_id == 'outdoor':
        if rain >= 60:
            score -= 30
            reasons.append('Rain may disrupt outdoor tasks.')
        if wind >= 40:
            score -= 18
            reasons.append('Strong wind may make outdoor work uncomfortable.')
        if feels_like >= 36:
            score -= 25
            reasons.append('High feels-like temperature favors postponing strenuous outdoor work.')

    if not reasons:
        reasons.append('No major concerns were found in the available forecast factors.')
    score = max(0, min(100, score))
    if activity_id == 'exercise' and score < 50:
        reasons.append('Consider an indoor alternative or a cooler, cleaner time window.')
    status = 'Good' if score >= 75 else 'Moderate' if score >= 50 else 'Poor'
    return {'score': score, 'status': status, 'reasons': reasons, 'eligible': eligible}


def _confidence(activity_id: str, slots: list[dict[str, Any]], period: str, preferences: dict[str, Any]) -> str:
    required = ('temperature', 'humidity', 'wind_kph', 'precipitation_probability')
    if not slots or any(slot.get(key) is None for key in required for slot in slots[:min(3, len(slots))]):
        return 'Low'
    base = 'High' if period == 'today' else 'Medium'
    checks = {
        'exercise': ('european_aqi', 'uv_index'),
        'health': ('european_aqi', 'uv_index'),
        'home-care': ('european_aqi',),
        'commute': ('visibility_km',),
    }.get(activity_id, ())
    for key in checks:
        if any(slot.get(key) is None for slot in slots[:min(3, len(slots))]):
            base = 'Medium' if base == 'High' else 'Low'
    if activity_id == 'laundry' and not preferences.get('indoor', False) and any(slot.get('solar_radiation_w_m2') is None for slot in slots[:min(3, len(slots))]):
        base = 'Medium' if base == 'High' else 'Low'
    if activity_id == 'morning' and any(not slot.get('sunrise') or not slot.get('sunset') for slot in slots[:min(3, len(slots))]):
        base = 'Medium' if base == 'High' else 'Low'
    if activity_id == 'condensation' and not (preferences.get('indoor_temperature') is not None and preferences.get('indoor_humidity') is not None):
        return 'Insufficient Data'
    return base


def evaluate_activity(
    activity_id: str,
    forecast: dict[str, Any],
    period: str = 'today',
    time_preference: str = 'any',
    preferences: dict[str, Any] | None = None,
) -> dict[str, Any]:
    preferences = preferences or {}
    activity = next((item for item in ACTIVITIES if item['id'] == activity_id), None)
    if activity is None:
        raise ValueError(f'Unknown activity: {activity_id}')

    air_by_time = {item['time']: item for item in forecast.get('air_quality_hourly', [])}
    dates = _period_dates(forecast, period)
    daily_by_date = {day['date']: day for day in forecast.get('daily', [])}
    all_slots = [raw for raw in forecast.get('hourly', []) if not raw.get('is_observed')]
    slots: list[dict[str, Any]] = []
    for raw in all_slots:
        if raw.get('time', '')[:10] not in dates:
            continue
        hour = _hour(raw.get('time', ''))
        if activity_id == 'morning' and not 5 <= hour < 12:
            continue
        if not _in_time_preference(hour, time_preference):
            continue
        day = daily_by_date.get(raw.get('time', '')[:10], {})
        slot = {
            **raw,
            **air_by_time.get(raw.get('time'), {}),
            'sunrise': day.get('sunrise'),
            'sunset': day.get('sunset'),
        }
        if activity_id == 'morning':
            sunrise = _hour(day.get('sunrise') or '06:00')
            sunset = _hour(day.get('sunset') or '19:00')
            if _hour(raw.get('time', '')) < sunrise or _hour(raw.get('time', '')) >= sunset:
                slot['_outside_daylight'] = True
        slots.append(slot)

    evaluated = []
    for index, slot in enumerate(slots):
        result = _score_slot(activity_id, slot, preferences)
        entry: dict[str, Any] = {
            'time': slot.get('time'),
            'time_window': f"{slot.get('time', '')[11:16]}–{(_hour(slot.get('time', '')) + 1) % 24:02d}:00",
            'status': result['status'],
            'score': result['score'],
            'reasons': result['reasons'],
            'weather': {
                key: slot.get(key)
                for key in ('temperature', 'feels_like', 'humidity', 'wind_kph', 'precipitation_probability', 'precipitation', 'visibility_km', 'dew_point', 'uv_index', 'european_aqi', 'cloud_cover', 'solar_radiation_w_m2', 'condition')
            },
        }
        if activity_id == 'commute':
            forecast_index = next((i for i, item in enumerate(all_slots) if item.get('time') == slot.get('time')), index)
            try:
                travel_minutes = max(5, min(600, float(preferences.get('normal_travel_duration_minutes', 30))))
            except (TypeError, ValueError):
                travel_minutes = 30
            # Number of hourly slots the journey overlaps (ceil so a 61-min trip checks 2 slots)
            travel_hours = max(1, ceil(travel_minutes / 60))
            travel_slots = all_slots[forecast_index:forecast_index + travel_hours]
            visibility_values = [item.get('visibility_km') for item in travel_slots if item.get('visibility_km') is not None]
            rain_values = [item.get('precipitation_probability') for item in travel_slots if item.get('precipitation_probability') is not None]
            wind_values = [item.get('wind_kph') for item in travel_slots if item.get('wind_kph') is not None]
            entry['journey_forecast'] = {
                'forecast_hours_available': len(travel_slots),
                'max_rain_probability': max(rain_values) if rain_values else None,
                'min_visibility_km': min(visibility_values) if visibility_values else None,
                'max_wind_kph': max(wind_values) if wind_values else None,
            }
        if activity_id == 'laundry' and result['status'] != 'Insufficient Data':
            estimate = _drying_range(slot, preferences)
            forecast_index = next((i for i, item in enumerate(all_slots) if item.get('time') == slot.get('time')), index)
            drying_slots = all_slots[forecast_index:forecast_index + max(1, ceil(estimate['max']))]
            rain_values = [item.get('precipitation_probability') for item in drying_slots if item.get('precipitation_probability') is not None]
            entry['duration_range_hours'] = estimate
            entry['rain_risk_percent'] = max(rain_values) if rain_values else None
            if not preferences.get('indoor', False) and entry['rain_risk_percent'] is not None and entry['rain_risk_percent'] >= 70:
                result['eligible'] = False
                entry['status'] = 'Poor'
                entry['reasons'] = ['Rain is likely during the estimated drying period.']
        evaluated.append((entry, result['eligible']))

    # Only eligible, non-insufficient slots can be recommended.
    ranked = sorted(
        (entry for entry, eligible in evaluated if eligible and entry['status'] != 'Insufficient Data'),
        key=lambda entry: entry['score'],
        reverse=True,
    )
    best = ranked[:4]

    confidence = _confidence(activity_id, slots, period, preferences)

    current = forecast.get('current', {})
    observed = next((item for item in forecast.get('hourly', []) if item.get('is_observed')), None)
    observed_air = air_by_time.get(observed.get('time'), {}) if observed else {}
    current_slot = {**(observed or {}), **observed_air, **current}
    summary = _score_slot(activity_id, current_slot, preferences)

    response: dict[str, Any] = {
        'activity': activity,
        'period': period,
        'time_preference': time_preference,
        'forecast_updated_at': forecast.get('source_updated_at') or forecast.get('timestamp'),
        'source': forecast.get('source'),
        'location': {'latitude': forecast.get('latitude'), 'longitude': forecast.get('longitude'), 'timezone': forecast.get('timezone')},
        'current_conditions': {
            key: current_slot.get(key)
            for key in ('temperature', 'feels_like', 'humidity', 'wind_kph', 'precipitation', 'precipitation_probability', 'condition', 'visibility_km', 'dew_point', 'european_aqi', 'pm2_5', 'pm10', 'uv_index', 'cloud_cover', 'solar_radiation_w_m2', 'sunrise', 'sunset')
        },
        'status': summary['status'],
        'confidence': confidence,
        'reasons': summary['reasons'],
        'windows': best,
        'alternatives': [entry for entry, eligible in evaluated if eligible and entry not in best][:3],
        'limitations': [],
    }

    if activity_id == 'laundry':
        estimate_entry = best[0] if best else evaluated[0][0] if evaluated else None
        estimate_weather = estimate_entry.get('weather') if estimate_entry else None
        if estimate_entry and estimate_weather:
            best_start = best[0].get('time') if best else None
            drying_weather = {
                **estimate_weather,
                'precipitation_probability': estimate_entry.get(
                    'rain_risk_percent',
                    estimate_weather.get('precipitation_probability'),
                ),
            }
            location_suitability = {}
            for indoors in (False, True):
                assessment = _score_slot(
                    'laundry',
                    drying_weather,
                    {**preferences, 'indoor': indoors},
                )
                if not indoors and (estimate_entry.get('rain_risk_percent') or 0) >= 70:
                    assessment['status'] = 'Poor'
                    assessment['eligible'] = False
                location_suitability['indoors' if indoors else 'outdoors'] = {
                    'status': assessment['status'],
                    'eligible': assessment['eligible'],
                    'reason': assessment['reasons'][0],
                }
            response['laundry_estimate'] = {
                'fabric': preferences.get('fabric', 'cotton'),
                'load_kg': preferences.get('load_kg', 5),
                'drying_location': 'indoors' if preferences.get('indoor', False) else 'outdoors',
                'duration_range_hours': estimate_entry.get('duration_range_hours'),
                'best_drying_window': best[0].get('time_window') if best else None,
                'start_washing_at': f"{(_hour(best_start) - 1) % 24:02d}:00" if best_start else None,
                'rain_risk_percent': estimate_entry.get('rain_risk_percent'),
                'assumption': 'A one-hour wash cycle and a normally spaced load; drying-time ranges are heuristic and depend on airflow and sun exposure.',
                'fabric_estimates': [
                    {
                        'fabric': fabric,
                        'duration_range_hours': _drying_range(
                            estimate_weather,
                            {**preferences, 'fabric': fabric},
                        ),
                    }
                    for fabric in ('synthetic', 'cotton', 'wool', 'denim', 'linen', 'mixed', 'custom')
                ] if estimate_weather else [],
                'location_suitability': location_suitability,
            }
        response['limitations'].append('Drying times are approximate ranges; load thickness, garment spacing, sun, and indoor airflow can change actual results.')

    elif activity_id == 'commute':
        response['commute_context'] = {
            'transport_mode': preferences.get('transport_mode', 'walking'),
            'usual_departure_time': preferences.get('usual_departure_time'),
            'user_reported_normal_duration_minutes': preferences.get('normal_travel_duration_minutes'),
            'flexible_departure': preferences.get('flexible_departure', True),
            'route_aware': False,
            'live_traffic_available': False,
        }
        usual = preferences.get('usual_departure_time')
        if usual and ranked:
            usual_window = next((item for item, eligible in evaluated if item.get('time', '')[11:16] == usual), None)
            response['departure_comparison'] = {
                'usual_departure_time': usual,
                'usual_departure_status': usual_window['status'] if usual_window else 'Data unavailable',
                'recommended_departure_window': ranked[0]['time_window'],
                'normal_duration_minutes': preferences.get('normal_travel_duration_minutes'),
            }
        response['limitations'].append('No route or travel-time API is configured. Nearby live traffic, when available, is not route-specific and is not forecast for future departures.')
        response['limitations'].append('Official weather warnings are unavailable from the configured weather provider.')

    elif activity_id == 'condensation':
        response['limitations'].append('Indoor surface temperatures are unknown. This does not confirm condensation, dampness, or mould.')
    elif activity_id == 'home-care':
        response['limitations'].append('Outdoor humidity alone cannot show whether ventilation will lower indoor humidity; use indoor sensor readings where available.')
    else:
        response['limitations'].append('Environmental comfort guidance is not medical advice and does not guarantee personal safety.')

    if activity_id == 'exercise':
        response['activity_context'] = {
            'type': preferences.get('exercise_type', 'walking'),
            'user_planned_duration_minutes': preferences.get('duration_minutes', 30),
            'intensity': preferences.get('intensity', 'moderate'),
        }
    return response