from ..models import WeatherSnapshot

def evaluate(activity: str, w: WeatherSnapshot, indoor: bool=False, fabric: str='cotton', congestion_ratio: float | None=None):
    reasons, score = [], 80
    if w.precipitation_probability >= 50 and not indoor:
        score -= 32; reasons.append('Elevated rain probability reduces outdoor suitability.')
    if w.temperature < 10 and activity in {'walking','running','cycling'}:
        score -= 18; reasons.append('Cool temperatures call for a warm layer.')
    if w.wind_kph > 25:
        score -= 12; reasons.append('Strong wind may reduce comfort.')
    if activity == 'commute' and congestion_ratio is not None:
        if congestion_ratio < 0.5:
            score -= 25; reasons.append('Heavy traffic is likely to slow your commute.')
        elif congestion_ratio <= 0.8:
            score -= 12; reasons.append('Moderate traffic may add time to your commute.')
        else:
            score -= 3; reasons.append('Traffic is moving close to free-flow speed.')
    if activity == 'laundry':
        fabric_factor={'synthetic':.78,'cotton':1,'mixed':1.05,'wool':1.28,'denim':1.42}.get(fabric,1)
        duration = round(max(1.5, (5 + (w.humidity-55)/18 - (w.temperature-20)/10 - w.wind_kph/25) * fabric_factor), 1)
        if indoor: duration = round(duration * 1.5, 1)
        setting='indoors' if indoor else 'outdoors'
        reasons += [f'Estimated {fabric} drying time {setting}: {duration}–{duration + 1.5:.1f} hours.', 'Actual drying varies by load thickness, sun exposure, rack spacing and indoor airflow.']
    else: duration = None
    score = max(0, min(100, score))
    label = 'Excellent' if score >= 80 else 'Suitable' if score >= 55 else 'Use caution'
    duration_range = {'min': duration, 'max': round(duration + 1.5, 1)} if duration is not None else None
    return {'activity': activity, 'suitability':label, 'score':score, 'estimated_duration_hours':duration, 'estimated_duration_range_hours':duration_range, 'confidence':'medium', 'reasons':reasons, 'weather_factors':w.model_dump()}
