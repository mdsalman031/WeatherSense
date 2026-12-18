from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient

from app.models import Commitment, HourlyForecast, PlannerProfile, PlannerRequest
from app.main import app
from app.services.planner import _laundry_score, _walk_score, generate


client = TestClient(app)


def _hour(
    time: str,
    temperature: float,
    aqi: float | None,
    rain: int = 0,
    wind: float = 5,
    **kwargs,
) -> HourlyForecast:
    return HourlyForecast(
        time=f'2026-12-18T{time}:00',
        temperature=temperature,
        humidity=45,
        wind_kph=wind,
        precipitation_probability=rain,
        european_aqi=aqi,
        **kwargs,
    )


def test_walk_score_accounts_for_cold_and_heavy_air_pollution():
    cold_polluted = _hour('09:00', 9, 350)
    comfortable = _hour('10:00', 16, 120)

    assert _walk_score(cold_polluted) < 30
    assert _walk_score(comfortable) > 70


def test_fixed_walk_gets_warning_and_suggestion_without_moving():
    request = PlannerRequest(
        date='2026-12-18',
        profile=PlannerProfile(
            wake_time='06:00',
            sleep_time='12:00',
            walking_minutes=10,
        ),
        commitments=[
            Commitment(title='Walk with a friend', start_time='06:30', duration_minutes=30),
        ],
        hourly=[
            _hour('06:00', 3, 380),
            _hour('08:00', 15, 120),
            _hour('09:00', 16, 120),
            _hour('10:00', 20, 80),
        ],
    )

    plan = generate(request)
    fixed_walk = next(item for item in plan['items'] if item['fixed'])

    assert fixed_walk['time'] == '06:30'
    assert fixed_walk['warning']
    assert fixed_walk['suggested_time']


def test_indoor_laundry_has_stronger_air_quality_penalty():
    hour = _hour('10:00', 18, 350, cloud_cover=90, solar_radiation_w_m2=0)

    assert _laundry_score(hour, 'indoor') > _laundry_score(hour, 'outdoor')


def test_stale_forecast_flag_uses_fetch_timestamp():
    request = PlannerRequest(
        date='2026-12-18',
        profile=PlannerProfile(wake_time='06:00', sleep_time='12:00', walking_minutes=10),
        hourly=[_hour('10:00', 16, 120)],
        forecast_fetched_at=datetime.now(timezone.utc) - timedelta(minutes=45),
    )

    assert generate(request)['stale_forecast'] is True


def test_fix_can_explicitly_reschedule_a_flagged_fixed_commitment():
    response = client.post(
        '/api/planner/reschedule',
        json={
            'plan': {
                'items': [{
                    'id': 'fixed-0',
                    'time': '06:30',
                    'title': 'Walk',
                    'duration_minutes': 30,
                    'fixed': True,
                    'warning': 'Poor air quality.',
                    'suggested_time': '09:00',
                    'needs_attention': True,
                }],
            },
            'item_id': 'fixed-0',
            'new_time': '09:00',
        },
    )

    assert response.status_code == 200
    result = response.json()
    assert result['updated'] is True
    assert result['plan']['items'][0]['time'] == '09:00'
    assert result['plan']['items'][0]['fixed'] is True
    assert 'warning' not in result['plan']['items'][0]
