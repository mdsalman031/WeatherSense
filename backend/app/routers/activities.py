from fastapi import APIRouter, HTTPException

from ..models import (
    ActivityEvaluationResponse,
    ActivityOverviewRequest,
    ActivityOverviewResponse,
    ActivityTimeWindowRequest,
)
from ..services import weather as weather_provider
from ..services import traffic as traffic_provider
from ..services.activity_engine import ACTIVITIES, evaluate_activity

router = APIRouter()


@router.get('')
def list_activities():
    return {'activities': ACTIVITIES}


@router.get('/{activity_id}')
def get_activity(activity_id: str):
    activity = next((item for item in ACTIVITIES if item['id'] == activity_id), None)
    if activity is None:
        raise HTTPException(status_code=404, detail='Activity not found.')
    return activity


@router.post('/overview', response_model=ActivityOverviewResponse)
async def activity_overview(request: ActivityOverviewRequest):
    try:
        forecast = await weather_provider.forecast(request.latitude, request.longitude)
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    selected = evaluate_activity(
        request.activity_id,
        forecast,
        request.period,
        request.time_preference,
        request.preferences,
    ) if request.activity_id else None
    if selected and request.activity_id == 'commute':
        try:
            traffic_flow = await traffic_provider.get_flow(
                request.latitude,
                request.longitude,
                allow_mock=False,
            )
        except RuntimeError as exc:
            traffic_flow = {
                'current_speed_kmph': None,
                'free_flow_speed_kmph': None,
                'congestion_ratio': None,
                'traffic_risk_level': 'unavailable',
                'data_source': 'unavailable',
                'reasons': [str(exc)],
            }
        selected['traffic_flow'] = traffic_flow
        selected['commute_context']['live_traffic_available'] = traffic_flow['data_source'] == 'tomtom'
    return {
        'forecast_updated_at': forecast.get('timestamp'),
        'activities': [
            evaluate_activity(item['id'], forecast, request.period, request.time_preference)
            for item in ACTIVITIES
        ],
        'selected': selected,
    }


async def _evaluate(request: ActivityTimeWindowRequest, expected_id: str | None = None):
    if expected_id is not None and request.activity_id != expected_id:
        raise HTTPException(status_code=422, detail=f'This endpoint requires activity_id="{expected_id}".')
    try:
        forecast = await weather_provider.forecast(request.latitude, request.longitude)
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    return evaluate_activity(
        request.activity_id,
        forecast,
        request.period,
        request.time_preference,
        request.preferences,
    )


@router.post('/time-windows', response_model=ActivityEvaluationResponse)
async def activity_time_windows(request: ActivityTimeWindowRequest):
    return await _evaluate(request)


@router.post('/laundry/estimate', response_model=ActivityEvaluationResponse)
async def laundry_estimate(request: ActivityTimeWindowRequest):
    return await _evaluate(request, 'laundry')


@router.post('/commute/evaluate', response_model=ActivityEvaluationResponse)
async def commute_evaluate(request: ActivityTimeWindowRequest):
    return await _evaluate(request, 'commute')


@router.post('/exercise/evaluate', response_model=ActivityEvaluationResponse)
async def exercise_evaluate(request: ActivityTimeWindowRequest):
    return await _evaluate(request, 'exercise')


@router.post('/home-comfort/evaluate', response_model=ActivityEvaluationResponse)
async def home_comfort_evaluate(request: ActivityTimeWindowRequest):
    return await _evaluate(request, 'home-care')


@router.post('/condensation/evaluate', response_model=ActivityEvaluationResponse)
async def condensation_evaluate(request: ActivityTimeWindowRequest):
    return await _evaluate(request, 'condensation')


@router.post('/health-comfort/evaluate', response_model=ActivityEvaluationResponse)
async def health_comfort_evaluate(request: ActivityTimeWindowRequest):
    return await _evaluate(request, 'health')
