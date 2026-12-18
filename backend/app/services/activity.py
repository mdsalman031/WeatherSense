"""Adapter that lets legacy callers use the activity heuristics engine.

DEPRECATED: the canonical scorer is activity_engine._score_slot.
This module exists only so existing code paths that pass a WeatherSnapshot
continue to work. New code should call evaluate_activity() directly.
"""
from __future__ import annotations

from typing import Any

from ..models import WeatherSnapshot
from .activity_engine import _drying_range, _score_slot


def evaluate(
    activity: str,
    w: WeatherSnapshot,
    indoor: bool = False,
    fabric: str = 'cotton',
    congestion_ratio: float | None = None,
) -> dict[str, Any]:
    """Map a WeatherSnapshot into a forecast-shaped slot and reuse the heuristics scorer.

    congestion_ratio is accepted for backward compatibility but is NOT used by
    the heuristics engine (traffic is not a weather factor). It is surfaced in
    the reasons list so callers can still see it was supplied.
    """
    slot: dict[str, Any] = w.model_dump() if hasattr(w, 'model_dump') else dict(w)
    preferences: dict[str, Any] = {'indoor': indoor, 'fabric': fabric}

    result = _score_slot(activity, slot, preferences)

    reasons = list(result['reasons'])
    if activity == 'commute' and congestion_ratio is not None:
        if congestion_ratio < 0.5:
            reasons.append('Heavy traffic is likely to slow your commute (user-reported traffic signal).')
        elif congestion_ratio <= 0.8:
            reasons.append('Moderate traffic may add time to your commute (user-reported traffic signal).')
        else:
            reasons.append('Traffic is moving close to free-flow speed (user-reported traffic signal).')

    duration_range = None
    estimated_duration = None
    if activity == 'laundry':
        duration_range = _drying_range(slot, preferences)
        estimated_duration = duration_range['min']
        reasons.append(
            f"Estimated {fabric} drying time {'indoors' if indoor else 'outdoors'}: "
            f"{duration_range['min']}–{duration_range['max']} hours."
        )
        reasons.append('Actual drying varies by load thickness, sun exposure, rack spacing and indoor airflow.')

    label = 'Excellent' if result['score'] >= 80 else 'Suitable' if result['score'] >= 55 else 'Use caution'
    return {
        'activity': activity,
        'suitability': label,
        'score': result['score'],
        'eligible': result['eligible'],
        'estimated_duration_hours': estimated_duration,
        'estimated_duration_range_hours': duration_range,
        'confidence': 'medium',
        'reasons': reasons,
        'weather_factors': slot,
    }