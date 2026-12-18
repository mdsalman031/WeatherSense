from fastapi import APIRouter
from ..models import ActivityRequest, SimulationRequest, WeatherSnapshot, PlannerRequest, RescheduleRequest
from ..services.activity import evaluate
from ..services import store
from ..services.planner import generate
from ..services.groq_client import explain_simulation

router=APIRouter()
@router.post('/activities/evaluate')
def activity(request:ActivityRequest): return evaluate(request.activity,request.weather,request.indoor,request.fabric,request.congestion_ratio)
@router.post('/activities/estimate')
def estimate(request:ActivityRequest): return evaluate(request.activity,request.weather,request.indoor,request.fabric,request.congestion_ratio)
@router.post('/planner/generate')
def planner(request:PlannerRequest):
    plan=generate(request)
    store.save('latest_plan',plan)
    return plan

@router.post('/planner/reschedule')
def reschedule(request:RescheduleRequest):
    plan=request.plan.copy(); changed=False
    for item in plan.get('items',[]):
        if item.get('id') != request.item_id:
            continue
        can_reschedule = not item.get('fixed') or item.get('warning') or item.get('needs_attention')
        if can_reschedule:
            item['time'] = request.new_time
            item['reason'] = 'Time changed by you after reviewing the planner suggestion.'
            item.pop('warning', None)
            item.pop('suggested_time', None)
            item.pop('needs_attention', None)
            item['factors'] = []
            changed = True
    if not changed: return {'updated':False,'plan':plan,'message':'That activity cannot be rescheduled.'}
    plan['items'].sort(key=lambda x:x.get('time') or '99:99')
    store.save('latest_plan',plan)
    return {'updated':True,'plan':plan}
@router.get('/profile')
def get_profile(): return store.get('profile') or {}
@router.post('/profile')
def save_profile(payload:dict): return store.save('profile',payload)
@router.get('/routines')
def get_routines(): return store.get('routines') or {'activities':[],'commitments':[]}
@router.post('/routines')
def save_routines(payload:dict): return store.save('routines',payload)
@router.post('/simulator/run')
def simulate(request:SimulationRequest):
    base=request.base_weather
    hypothetical=WeatherSnapshot(temperature=base.temperature+request.temperature_change,humidity=max(0,min(100,base.humidity+request.humidity_change)),wind_kph=base.wind_kph,precipitation_probability=max(base.precipitation_probability,70) if request.rain_start_hour is not None else base.precipitation_probability,condition='Hypothetical')
    return {'hypothetical':True,'query':request.query,'changed_forecast':hypothetical,'affected_activities':[evaluate('laundry',hypothetical),evaluate('walking',hypothetical)],'explanation':'This calculation is based on a copied forecast and does not change actual conditions.'}
@router.post('/simulator/chat')
async def chat(request:SimulationRequest):
    """Lightweight, explainable parser for common what-if phrasing."""
    import re
    query=request.query.lower()
    temperature=request.temperature_change
    humidity=request.humidity_change
    rain=request.rain_start_hour
    temp_match=re.search(r'(?:drops?|colder|decreases?)\s*(?:by)?\s*(\d+(?:\.\d+)?)',query)
    if temp_match: temperature=-abs(float(temp_match.group(1)))
    temp_up=re.search(r'(?:rises?|warmer|increases?)\s*(?:by)?\s*(\d+(?:\.\d+)?)',query)
    if temp_up: temperature=abs(float(temp_up.group(1)))
    humid_match=re.search(r'humidity\s+(?:increases?\s+to|reaches?|is)\s*(\d+)',query)
    if humid_match: humidity=int(humid_match.group(1))-68
    rain_match=re.search(r'rain\s+(?:starts?|begin(?:s)?)\s+(?:at)?\s*(\d{1,2})',query)
    if rain_match: rain=int(rain_match.group(1))
    response=simulate(SimulationRequest(query=request.query,base_weather=request.base_weather,temperature_change=temperature,humidity_change=humidity,rain_start_hour=rain))
    try:
        response['assistant_reply']=await explain_simulation(request.query,response)
    except RuntimeError as exc:
        from fastapi import HTTPException
        raise HTTPException(status_code=503,detail=str(exc))
    return response
@router.get('/map/layers')
def map_layers(): return {'layers':['temperature','precipitation_probability','visibility','wind','official_alerts'],'official_alerts_available':False,'message':'No configured official-alert provider for this location.'}
