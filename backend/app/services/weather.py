"""Open-Meteo provider. All values returned here originate with the provider; no samples."""
from __future__ import annotations
from datetime import datetime, timedelta, timezone
from typing import Any
import asyncio
import httpx

FORECAST_URL = 'https://api.open-meteo.com/v1/forecast'
GEOCODE_URL = 'https://geocoding-api.open-meteo.com/v1/search'
AQ_URL = 'https://air-quality-api.open-meteo.com/v1/air-quality'
_cache: dict[str, tuple[datetime, Any]] = {}

WMO = {0:'Clear sky',1:'Mainly clear',2:'Partly cloudy',3:'Overcast',45:'Fog',48:'Rime fog',51:'Light drizzle',53:'Drizzle',55:'Dense drizzle',61:'Slight rain',63:'Rain',65:'Heavy rain',71:'Light snow',73:'Snow',75:'Heavy snow',80:'Rain showers',81:'Rain showers',82:'Violent rain showers',95:'Thunderstorm',96:'Thunderstorm with hail',99:'Thunderstorm with heavy hail'}

def wind_direction(degrees: float | int | None) -> str:
    if degrees is None: return 'Unavailable'
    directions=['N','NE','E','SE','S','SW','W','NW']
    return directions[round(float(degrees)/45) % 8]

def aqi_label(value: float | int | None) -> str | None:
    if value is None: return None
    n=float(value)
    if n <= 20: return 'Good'
    if n <= 40: return 'Fair'
    if n <= 60: return 'Moderate'
    if n <= 80: return 'Poor'
    if n <= 100: return 'Very poor'
    return 'Extremely poor'

async def _get(url: str, params: dict[str, Any], key: str, ttl_seconds: int=600) -> Any:
    now=datetime.now(timezone.utc)
    cached=_cache.get(key)
    if cached and cached[0] > now: return cached[1]
    try:
        async with httpx.AsyncClient(timeout=12) as client:
            response=await client.get(url, params=params)
            response.raise_for_status()
            result=response.json()
    except httpx.HTTPError as exc:
        raise RuntimeError('The live weather provider is temporarily unavailable.') from exc
    _cache[key]=(now + timedelta(seconds=ttl_seconds),result)
    return result

async def geocode(query: str) -> list[dict[str, Any]]:
    raw=await _get(GEOCODE_URL, {'name':query,'count':8,'language':'en','format':'json'}, f'geo:{query.lower()}', 86400)
    return [{'id':r.get('id'),'name':r['name'],'country':r.get('country'),'admin1':r.get('admin1'),'latitude':r['latitude'],'longitude':r['longitude'],'timezone':r.get('timezone')} for r in raw.get('results',[])]

def _parameters(lat: float, lon: float) -> dict[str, Any]:
    return {'latitude':lat,'longitude':lon,'timezone':'auto','forecast_days':7,'current':'temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m,wind_direction_10m,is_day','hourly':'temperature_2m,relative_humidity_2m,apparent_temperature,precipitation_probability,precipitation,weather_code,visibility,wind_speed_10m,wind_direction_10m,dew_point_2m,uv_index,cloud_cover,shortwave_radiation','daily':'weather_code,temperature_2m_max,temperature_2m_min,apparent_temperature_max,apparent_temperature_min,precipitation_probability_max,precipitation_sum,wind_speed_10m_max,sunrise,sunset,uv_index_max'}

async def forecast(lat: float, lon: float) -> dict[str, Any]:
    weather_task=_get(FORECAST_URL,_parameters(lat,lon),f'forecast:{lat:.3f}:{lon:.3f}',600)
    air_task=_get(AQ_URL,{'latitude':lat,'longitude':lon,'current':'european_aqi,pm2_5,pm10,uv_index','hourly':'european_aqi,pm2_5','timezone':'auto'},f'aq:{lat:.3f}:{lon:.3f}',600)
    weather, air=await asyncio.gather(weather_task,air_task, return_exceptions=True)
    if isinstance(weather,Exception): raise weather
    if isinstance(air,Exception): air={}
    current=weather['current']; daily=weather['daily']; air_current=air.get('current',{}) if isinstance(air,dict) else {}
    air_hourly=air.get('hourly',{}) if isinstance(air,dict) else {}
    return {'latitude':lat,'longitude':lon,'timezone':weather.get('timezone'),'timezone_abbreviation':weather.get('timezone_abbreviation'),'timestamp':datetime.now(timezone.utc).isoformat(),'source_updated_at':current.get('time'),'source':{'weather':'Open-Meteo Forecast API','air_quality':'Open-Meteo Air Quality API' if air_current else None},'is_demo':False,'current':{'temperature':current.get('temperature_2m'),'feels_like':current.get('apparent_temperature'),'humidity':current.get('relative_humidity_2m'),'wind_kph':current.get('wind_speed_10m'),'wind_direction':wind_direction(current.get('wind_direction_10m')),'wind_direction_degrees':current.get('wind_direction_10m'),'precipitation':current.get('precipitation'),'condition':WMO.get(current.get('weather_code'),'Unknown'),'weather_code':current.get('weather_code'),'is_day':bool(current.get('is_day')),'air_quality':aqi_label(air_current.get('european_aqi')),'european_aqi':air_current.get('european_aqi'),'pm2_5':air_current.get('pm2_5'),'pm10':air_current.get('pm10'),'uv_index':air_current.get('uv_index'),'sunrise':daily['sunrise'][0] if daily.get('sunrise') else None,'sunset':daily['sunset'][0] if daily.get('sunset') else None},'hourly':_hourly(weather),'air_quality_hourly':[{'time':time,'european_aqi':air_hourly.get('european_aqi',[None]*len(air_hourly.get('time',[])))[i],'pm2_5':air_hourly.get('pm2_5',[None]*len(air_hourly.get('time',[])))[i]} for i,time in enumerate(air_hourly.get('time',[]))],'daily':_daily(weather)}

def _hourly(data: dict[str,Any]) -> list[dict[str,Any]]:
    hourly=data['hourly']; now=data.get('current',{}).get('time','')
    return [{'time':t,'temperature':hourly['temperature_2m'][i],'feels_like':hourly['apparent_temperature'][i],'humidity':hourly['relative_humidity_2m'][i],'precipitation_probability':hourly['precipitation_probability'][i],'precipitation':hourly['precipitation'][i],'visibility_km':round(hourly['visibility'][i]/1000,1) if hourly['visibility'][i] is not None else None,'wind_kph':hourly['wind_speed_10m'][i],'wind_direction':wind_direction(hourly['wind_direction_10m'][i]),'dew_point':hourly['dew_point_2m'][i],'uv_index':hourly['uv_index'][i],'cloud_cover':hourly.get('cloud_cover',[None]*len(hourly['time']))[i],'solar_radiation_w_m2':hourly.get('shortwave_radiation',[None]*len(hourly['time']))[i],'condition':WMO.get(hourly['weather_code'][i],'Unknown'),'weather_code':hourly['weather_code'][i],'is_observed':t<=now} for i,t in enumerate(hourly['time'])]

def _daily(data:dict[str,Any]) -> list[dict[str,Any]]:
    daily=data['daily']
    return [{'date':date,'condition':WMO.get(daily['weather_code'][i],'Unknown'),'weather_code':daily['weather_code'][i],'temperature_min':daily['temperature_2m_min'][i],'temperature_max':daily['temperature_2m_max'][i],'feels_like_min':daily['apparent_temperature_min'][i],'feels_like_max':daily['apparent_temperature_max'][i],'precipitation_probability':daily['precipitation_probability_max'][i],'precipitation_sum':daily['precipitation_sum'][i],'wind_kph':daily['wind_speed_10m_max'][i],'sunrise':daily['sunrise'][i],'sunset':daily['sunset'][i],'uv_index_max':daily['uv_index_max'][i]} for i,date in enumerate(daily['time'])]

async def nearby(lat:float,lon:float) -> list[dict[str,Any]]:
    offsets=[('North',.09,0),('North-east',.06,.07),('East',0,.1),('South-east',-.07,.07),('South',-.09,0),('South-west',-.06,-.07),('West',0,-.1),('North-west',.06,-.07)]
    results=await asyncio.gather(*(forecast(lat+dy,lon+dx) for _,dy,dx in offsets), return_exceptions=True)
    areas=[]
    for (name,dy,dx),result in zip(offsets,results):
        if isinstance(result,Exception): continue
        c=result['current']; areas.append({'name':name,'latitude':round(lat+dy,4),'longitude':round(lon+dx,4),'temperature':c['temperature'],'condition':c['condition'],'wind_kph':c['wind_kph'],'air_quality':c['air_quality'],'visibility_km':next((x['visibility_km'] for x in result['hourly'] if x['is_observed'] and x['visibility_km'] is not None),None),'rain_probability':next((x['precipitation_probability'] for x in result['hourly'] if x['is_observed']),None)})
    return areas
