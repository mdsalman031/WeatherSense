from fastapi import APIRouter, HTTPException, Query
from ..services import weather as provider
import httpx
from pydantic import BaseModel
FORECAST_URL = "https://api.open-meteo.com/v1/forecast"
class CountryRequest(BaseModel):
    locations: list[dict]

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


@router.get("/map")
async def get_map_weather(
    south: float = Query(..., ge=-90, le=90),
    west: float = Query(..., ge=-180, le=180),
    north: float = Query(..., ge=-90, le=90),
    east: float = Query(..., ge=-180, le=180),
    grid: int = Query(7, ge=3, le=12)
):
    if south >= north or west >= east:
        raise HTTPException(status_code=400, detail="Invalid map bounds")

    latitudes = [
        south + (north - south) * i / (grid - 1)
        for i in range(grid)
    ]
    longitudes = [
        west + (east - west) * i / (grid - 1)
        for i in range(grid)
    ]

    points = [
        (lat, lon)
        for lat in latitudes
        for lon in longitudes
    ]

    try:
        params = {
            "latitude": ",".join(str(round(lat, 5)) for lat, _ in points),
            "longitude": ",".join(str(round(lon, 5)) for _, lon in points),
            "current": ",".join([
                "temperature_2m",
                "relative_humidity_2m",
                "apparent_temperature",
                "precipitation",
                "rain",
                "showers",
                "snowfall",
                "weather_code",
                "cloud_cover",
                "wind_speed_10m",
                "wind_direction_10m",
                "wind_gusts_10m",
                "uv_index",
                "is_day"
            ]),
            "hourly": "precipitation_probability,visibility",
            "forecast_days": 1,
            "timezone": "auto"
        }

        async with httpx.AsyncClient(timeout=30) as client:
            response = await client.get(FORECAST_URL, params=params)
            response.raise_for_status()
            data = response.json()

        locations = data if isinstance(data, list) else [data]

        results = []

        for i, location in enumerate(locations):
            current_data = location.get("current", {})
            hourly = location.get("hourly", {})

            results.append({
                "latitude": location["latitude"],
                "longitude": location["longitude"],
                "temperature": current_data.get("temperature_2m"),
                "feels_like": current_data.get("apparent_temperature"),
                "humidity": current_data.get("relative_humidity_2m"),
                "precipitation": current_data.get("precipitation"),
                "rain": current_data.get("rain"),
                "showers": current_data.get("showers"),
                "snowfall": current_data.get("snowfall"),
                "precipitation_probability": (
                    hourly.get("precipitation_probability", [None])[0]
                ),
                "visibility": hourly.get("visibility", [None])[0],
                "cloud_cover": current_data.get("cloud_cover"),
                "wind_speed": current_data.get("wind_speed_10m"),
                "wind_direction": current_data.get("wind_direction_10m"),
                "wind_gusts": current_data.get("wind_gusts_10m"),
                "uv_index": current_data.get("uv_index"),
                "weather_code": current_data.get("weather_code"),
                "is_day": current_data.get("is_day")
            })

        return {
            "bounds": {
                "south": south,
                "west": west,
                "north": north,
                "east": east
            },
            "grid_size": grid,
            "total_points": len(results),
            "points": results,
            "source": "Open-Meteo Forecast API"
        }

    except (httpx.HTTPError, KeyError, ValueError) as exc:
        unavailable(exc)

@router.post("/world")
async def world_weather(payload: CountryRequest):
    locations = payload.locations[:250]
    if not locations:
        raise HTTPException(status_code=400, detail="No country locations supplied")

    try:
        params = {
            "latitude": ",".join(str(x["latitude"]) for x in locations),
            "longitude": ",".join(str(x["longitude"]) for x in locations),
            "current": ",".join([
                "temperature_2m",
                "apparent_temperature",
                "relative_humidity_2m",
                "precipitation",
                "weather_code",
                "wind_speed_10m",
                "wind_gusts_10m",
                "cloud_cover",
                "uv_index"
            ]),
            "timezone": "UTC"
        }

        async with httpx.AsyncClient(timeout=60) as client:
            response = await client.get(
                "https://api.open-meteo.com/v1/forecast",
                params=params
            )
            response.raise_for_status()
            data = response.json()

        results = data if isinstance(data, list) else [data]
        return {
            "countries": [
                {
                    "id": locations[i]["id"],
                    "name": locations[i]["name"],
                    "latitude": item["latitude"],
                    "longitude": item["longitude"],
                    "current": item.get("current", {})
                }
                for i, item in enumerate(results)
                if i < len(locations)
            ]
        }
    except (httpx.HTTPError, KeyError, ValueError) as exc:
        unavailable(exc)
