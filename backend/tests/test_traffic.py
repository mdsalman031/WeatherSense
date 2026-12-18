import asyncio
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient

from app.services import traffic


def test_mock_traffic_is_cached_without_api_key(monkeypatch):
    monkeypatch.delenv('TOMTOM_API_KEY', raising=False)
    traffic._cache.clear()

    result = asyncio.run(traffic.get_flow(12.9716, 77.5946))

    assert result['congestion_ratio'] == 0.7
    assert result['current_speed_kmph'] == 35
    assert result['free_flow_speed_kmph'] == 50
    assert result['traffic_risk_level'] == 'moderate'
    assert 'demo traffic data' in result['reasons'][-1].lower()


def test_live_traffic_uses_tomtom_response_and_location_cache(monkeypatch):
    monkeypatch.setenv('TOMTOM_API_KEY', 'test-key')
    traffic._cache.clear()
    calls = []

    async def fake_request_flow(lat, lon, api_key):
        calls.append((lat, lon, api_key))
        return {'flowSegmentData': {'currentSpeed': 20, 'freeFlowSpeed': 60}}

    monkeypatch.setattr(traffic, '_request_flow', fake_request_flow)
    first = asyncio.run(traffic.get_flow(12.9716, 77.5946))
    second = asyncio.run(traffic.get_flow(12.9716, 77.5946))

    assert first['congestion_ratio'] == pytest.approx(1 / 3, abs=0.001)
    assert first['traffic_risk_level'] == 'high'
    assert second == first
    assert calls == [(12.9716, 77.5946, 'test-key')]


def test_future_commute_skips_live_traffic_request(monkeypatch):
    monkeypatch.setenv('TOMTOM_API_KEY', 'test-key')

    async def fail_if_called(lat, lon, api_key):
        pytest.fail(f'TomTom must not be called for this future commute: {lat}, {lon}, {api_key}.')

    monkeypatch.setattr(traffic, '_request_flow', fail_if_called)
    departure = datetime.now(timezone.utc) + timedelta(hours=3)

    result = asyncio.run(traffic.get_flow(12.9716, 77.5946, departure))

    assert result['traffic_risk_level'] == 'unavailable'
    assert result['congestion_ratio'] is None


def test_traffic_flow_endpoint_accepts_location_request(monkeypatch):
    from app.main import app

    monkeypatch.delenv('TOMTOM_API_KEY', raising=False)
    traffic._cache.clear()
    response = TestClient(app).post(
        '/api/traffic/flow',
        json={'lat': 12.9716, 'lon': 77.5946, 'radius_km': 10},
    )

    assert response.status_code == 200
    assert response.json()['congestion_ratio'] == 0.7
