"""Explainable, lightweight daily planner driven by supplied live hourly forecasts."""
from __future__ import annotations
from datetime import datetime
from typing import Any
from ..models import PlannerRequest

def _minutes(value:str)->int:
    hour,minute=value[-5:].split(':')
    return int(hour)*60+int(minute)

def _clock(value:str)->str:
    return value[-5:]

def _open_at(time:str, duration:int, commitments:list[dict[str,Any]]) -> bool:
    start=_minutes(_clock(time)); end=start+duration
    for item in commitments:
        cstart=_minutes(item['start_time']); cend=cstart+item['duration_minutes']
        if start<cend and end>cstart: return False
    return True

def _suitable_walk(hour:Any)->bool:
    return 8 <= hour.temperature <= 32 and hour.precipitation_probability < 40 and hour.wind_kph < 28

def _laundry_score(hour:Any)->float:
    # Lower is better; all inputs are supplied by the live hourly forecast.
    return hour.precipitation_probability*2 + hour.humidity*.7 + max(0,18-hour.temperature)*3 + max(0,hour.wind_kph-25)*.5

def generate(request:PlannerRequest)->dict[str,Any]:
    commitments=[c.model_dump() for c in request.commitments]
    occupied=commitments.copy()
    items=[{'id':f'fixed-{i}','time':c['start_time'],'title':c['title'],'duration_minutes':c['duration_minutes'],'fixed':True,'reason':'A commitment you added. It is never moved automatically.'} for i,c in enumerate(commitments)]
    wake=_minutes(request.profile.wake_time); sleep=_minutes(request.profile.sleep_time)
    eligible=[h for h in request.hourly if wake <= _minutes(_clock(h.time)) <= sleep]
    if request.profile.walking_minutes:
        walk=next((h for h in eligible if _suitable_walk(h) and _open_at(_clock(h.time),request.profile.walking_minutes,occupied)),None)
        if walk:
            items.append({'id':'walk','time':_clock(walk.time),'title':'Walk','duration_minutes':request.profile.walking_minutes,'fixed':False,'reason':f"{walk.temperature:g}°C, {walk.precipitation_probability}% rain probability, and {walk.wind_kph:g} km/h wind at this time."})
            occupied.append({'start_time':_clock(walk.time),'duration_minutes':request.profile.walking_minutes})
        else:
            items.append({'id':'walk','time':None,'title':'Walk','duration_minutes':request.profile.walking_minutes,'fixed':False,'needs_attention':True,'reason':'No comfortable, rain-aware slot was found during your available hours. Consider an indoor alternative.'})
    if request.profile.laundry_needed:
        options=[h for h in eligible if h.precipitation_probability < 50 and _open_at(_clock(h.time),30,occupied)]
        laundry=min(options,key=_laundry_score) if options else None
        if laundry:
            items.append({'id':'laundry','time':_clock(laundry.time),'title':'Start laundry','duration_minutes':30,'fixed':False,'reason':f"This is the best available drying start: {laundry.precipitation_probability}% rain probability and {laundry.humidity}% humidity."})
            occupied.append({'start_time':_clock(laundry.time),'duration_minutes':30})
        else:
            items.append({'id':'laundry','time':None,'title':'Start laundry','duration_minutes':30,'fixed':False,'needs_attention':True,'reason':'No low-risk drying window was found. Indoor drying is safer today.'})
    items.sort(key=lambda x: _minutes(x['time']) if x.get('time') else 1441)
    return {'date':request.date,'items':items,'explanation':'Fixed commitments are protected. Flexible activities use your available hours and the supplied live hourly forecast.','generated_at':datetime.now().isoformat()}
