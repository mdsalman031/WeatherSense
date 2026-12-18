from fastapi import APIRouter, HTTPException
from ..models import HealthGuardRequest, FamilyNotificationRequest
from ..services.health_guard import evaluate, notify_family
from ..services import store

router=APIRouter()
@router.post('/evaluate')
async def evaluate_guard(request:HealthGuardRequest):
    try: return await evaluate(**request.model_dump())
    except (ValueError,RuntimeError) as exc: raise HTTPException(status_code=503,detail=str(exc))

@router.post('/notify-family')
def notify(request:FamilyNotificationRequest):
    try: return notify_family(request.user_id,request.risk_result)
    except RuntimeError as exc: raise HTTPException(status_code=503,detail=str(exc))

@router.get('/alerts/{user_id}')
def alerts(user_id:str): return {'alerts':store.list_alerts(user_id)}
