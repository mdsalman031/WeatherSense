from fastapi import APIRouter, HTTPException, Query
from ..services import weather as provider

router=APIRouter()
def unavailable(error: Exception): raise HTTPException(status_code=503, detail=str(error))

@router.get('/geocode')
async def search(query:str=Query(min_length=2, max_length=100)):
    try: return {'results':await provider.geocode(query)}
    except RuntimeError as exc: unavailable(exc)

@router.get('/current')
async def current(latitude:float=Query(..., ge=-90,le=90), longitude:float=Query(...,ge=-180,le=180)):
    try:
        data=await provider.forecast(latitude,longitude)
        return {key:data[key] for key in ('latitude','longitude','timezone','timestamp','source','is_demo','current')}
    except RuntimeError as exc: unavailable(exc)

@router.get('/forecast')
async def get_forecast(latitude:float=Query(...,ge=-90,le=90), longitude:float=Query(...,ge=-180,le=180)):
    try: return await provider.forecast(latitude,longitude)
    except RuntimeError as exc: unavailable(exc)

@router.get('/nearby')
async def get_nearby(latitude:float=Query(...,ge=-90,le=90), longitude:float=Query(...,ge=-180,le=180)):
    try: return {'resolution':'approximately 10 km forecast-grid samples','areas':await provider.nearby(latitude,longitude),'official_alerts_available':False,'traffic_available':False}
    except RuntimeError as exc: unavailable(exc)
