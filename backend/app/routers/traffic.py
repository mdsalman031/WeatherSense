from fastapi import APIRouter, HTTPException

from ..models import TrafficFlowRequest
from ..services.traffic import get_flow

router = APIRouter()


@router.post('/flow')
async def traffic_flow(request: TrafficFlowRequest):
    try:
        return await get_flow(request.lat, request.lon, request.departure_time)
    except RuntimeError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
