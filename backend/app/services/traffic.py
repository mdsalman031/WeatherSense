from __future__ import annotations

from datetime import datetime, timedelta, timezone
import math
import os
from typing import Any

import httpx

FLOW_URL = 'https://api.tomtom.com/traffic/services/4/flowSegmentData/absolute/10/json'
CACHE_TTL = timedelta(minutes=10)
_cache: dict[tuple[float, float, str], tuple[datetime, dict[str, Any]]] = {}


def _traffic_result(current_speed: float, free_flow_speed: float) -> dict[str, Any]:
    if (
        not math.isfinite(current_speed)
        or not math.isfinite(free_flow_speed)
        or current_speed < 0
        or free_flow_speed <= 0
    ):
        raise RuntimeError('TomTom returned invalid traffic speeds.')

    congestion_ratio = current_speed / free_flow_speed
    if congestion_ratio < 0.5:
        risk_level = 'high'
        reasons = ['Heavy traffic is likely to slow your commute.']
    elif congestion_ratio <= 0.8:
        risk_level = 'moderate'
        reasons = ['Moderate traffic may add time to your commute.']
    else:
        risk_level = 'low'
        reasons = ['Traffic is moving close to free-flow speed.']

    return {
        'current_speed_kmph': current_speed,
        'free_flow_speed_kmph': free_flow_speed,
        'congestion_ratio': round(congestion_ratio, 3),
        'traffic_risk_level': risk_level,
        'data_source': 'tomtom',
        'reasons': reasons,
    }


async def _request_flow(lat: float, lon: float, api_key: str) -> dict[str, Any]:
    try:
        async with httpx.AsyncClient(timeout=12) as client:
            response = await client.get(
                FLOW_URL,
                params={'key': api_key, 'point': f'{lat},{lon}', 'unit': 'KMPH'},
            )
            response.raise_for_status()
            return response.json()
    except httpx.HTTPError as exc:
        raise RuntimeError('The live traffic provider is temporarily unavailable.') from exc


async def get_flow(
    lat: float,
    lon: float,
    departure_time: datetime | None = None,
    allow_mock: bool = True,
) -> dict[str, Any]:
    now = datetime.now(timezone.utc)
    if departure_time is not None:
        departure = departure_time
        if departure.tzinfo is None:
            departure = departure.replace(tzinfo=timezone.utc)
        if departure - now > timedelta(hours=2):
            return {
                'current_speed_kmph': None,
                'free_flow_speed_kmph': None,
                'congestion_ratio': None,
                'traffic_risk_level': 'unavailable',
                'reasons': ['Traffic data is only requested for commutes within the next two hours.'],
            }

    api_key = os.getenv('TOMTOM_API_KEY')
    if not api_key and not allow_mock:
        return {
            'current_speed_kmph': None,
            'free_flow_speed_kmph': None,
            'congestion_ratio': None,
            'traffic_risk_level': 'unavailable',
            'data_source': 'unavailable',
            'reasons': ['Live traffic is unavailable because TOMTOM_API_KEY is not configured.'],
        }

    cache_key = (round(lat, 3), round(lon, 3), 'live' if api_key else 'demo')
    cached = _cache.get(cache_key)
    if cached is not None and cached[0] > now:
        return cached[1]

    if not api_key:
        result = _traffic_result(35, 50)
        result['data_source'] = 'demo'
        result['reasons'].append('Demo traffic data is shown because TOMTOM_API_KEY is not configured.')
    else:
        try:
            payload = await _request_flow(lat, lon, api_key)
            segment = payload['flowSegmentData']
            result = _traffic_result(
                float(segment['currentSpeed']),
                float(segment['freeFlowSpeed']),
            )
        except (KeyError, TypeError, ValueError) as exc:
            raise RuntimeError('The live traffic provider returned an invalid response.') from exc

    _cache[cache_key] = (now + CACHE_TTL, result)
    return result
