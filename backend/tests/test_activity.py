from app.models import WeatherSnapshot
from app.services.activity import evaluate

def test_rain_reduces_outdoor_score():
    dry=WeatherSnapshot(temperature=22,humidity=55,wind_kph=8,precipitation_probability=5)
    wet=WeatherSnapshot(temperature=22,humidity=55,wind_kph=8,precipitation_probability=80)
    assert evaluate('walking',dry)['score'] > evaluate('walking',wet)['score']

def test_humidity_lengthens_laundry_estimate():
    dry=WeatherSnapshot(temperature=22,humidity=45,wind_kph=8,precipitation_probability=5)
    damp=WeatherSnapshot(temperature=22,humidity=85,wind_kph=8,precipitation_probability=5)
    assert evaluate('laundry',damp)['estimated_duration_hours'] > evaluate('laundry',dry)['estimated_duration_hours']

def test_commute_score_uses_congestion_thresholds():
    weather=WeatherSnapshot(temperature=22,humidity=55,wind_kph=8,precipitation_probability=5)
    high=evaluate('commute',weather,congestion_ratio=0.3)
    moderate=evaluate('commute',weather,congestion_ratio=0.5)
    moderate_upper=evaluate('commute',weather,congestion_ratio=0.8)
    low=evaluate('commute',weather,congestion_ratio=0.801)
    assert high['score'] < moderate['score'] < low['score']
    assert moderate['score'] == moderate_upper['score']
    assert any('Heavy traffic' in reason for reason in high['reasons'])
