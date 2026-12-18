from app.services.activity_engine import evaluate_activity


def forecast_slot(**overrides):
    slot = {
        'time': '2030-07-14T08:00',
        'temperature': 24,
        'feels_like': 25,
        'humidity': 55,
        'wind_kph': 10,
        'precipitation_probability': 5,
        'precipitation': 0,
        'visibility_km': 10,
        'dew_point': 14,
        'uv_index': 3,
        'condition': 'Clear sky',
        'is_observed': False,
    }
    return {**slot, **overrides}


def forecast(slots):
    return {
        'timestamp': '2030-07-14T07:00:00+00:00',
        'latitude': 17.4,
        'longitude': 78.5,
        'timezone': 'Asia/Kolkata',
        'current': {
            'temperature': 24,
            'feels_like': 25,
            'humidity': 55,
            'wind_kph': 10,
            'precipitation': 0,
            'precipitation_probability': 5,
            'condition': 'Clear sky',
        },
        'hourly': slots,
        'air_quality_hourly': [
            {'time': slot['time'], 'european_aqi': 30, 'pm2_5': 8}
            for slot in slots
        ],
        'daily': [
            {'date': '2030-07-14', 'sunrise': '2030-07-14T06:00', 'sunset': '2030-07-14T18:30'},
            {'date': '2030-07-15', 'sunrise': '2030-07-15T06:00', 'sunset': '2030-07-15T18:30'},
        ],
    }


def test_drying_estimate_changes_with_fabric_humidity_and_wind():
    data = forecast([forecast_slot()])
    cotton = evaluate_activity('laundry', data)['laundry_estimate']['duration_range_hours']
    denim = evaluate_activity('laundry', data, preferences={'fabric': 'denim'})['laundry_estimate']['duration_range_hours']
    damp = evaluate_activity('laundry', forecast([forecast_slot(humidity=90)]))['laundry_estimate']['duration_range_hours']
    calm = evaluate_activity('laundry', forecast([forecast_slot(wind_kph=0)]))['laundry_estimate']['duration_range_hours']

    assert denim['max'] > cotton['max']
    assert damp['max'] > cotton['max']
    assert calm['max'] > cotton['max']


def test_rain_rejects_outdoor_drying_window():
    result = evaluate_activity(
        'laundry',
        forecast([forecast_slot(precipitation_probability=85)]),
    )

    assert result['windows'] == []
    assert result['alternatives'][0]['status'] == 'Poor'
    assert result['laundry_estimate'] is not None


def test_fog_reduces_commute_suitability_without_estimating_eta():
    clear = evaluate_activity('commute', forecast([forecast_slot()]))
    foggy = evaluate_activity(
        'commute',
        forecast([forecast_slot(condition='Fog', visibility_km=0.4)]),
    )

    assert foggy['windows'][0]['score'] < clear['windows'][0]['score']
    assert foggy['commute_context']['route_aware'] is False
    assert 'journey duration are not estimated' in foggy['limitations'][0]


def test_exercise_air_quality_and_condensation_inputs_are_explained():
    exercise = evaluate_activity(
        'exercise',
        forecast([forecast_slot(uv_index=9, european_aqi=150)]),
        preferences={'exercise_type': 'running', 'intensity': 'high', 'duration_minutes': 45},
    )
    condensation = evaluate_activity('condensation', forecast([forecast_slot()]))

    assert any('Air quality is poor' in reason for reason in exercise['windows'][0]['reasons'])
    assert condensation['confidence'] == 'Insufficient Data'
    assert condensation['status'] == 'Insufficient Data'


def test_ventilation_explains_indoor_humidity_limit():
    result = evaluate_activity('home-care', forecast([forecast_slot()]))

    assert any('Outdoor humidity alone' in reason for reason in result['windows'][0]['reasons'])
