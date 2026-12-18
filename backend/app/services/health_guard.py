"""Cold Wave Health Protection.

AWS SNS is used only for family notifications. EventBridge can optionally invoke
this evaluation daily in a deployed environment; it is deliberately not needed
for local development or the on-demand UI flow.
"""
from __future__ import annotations
import os
from datetime import datetime
from typing import Any
try:
    import boto3
except ImportError:  # keeps local API usable until optional AWS dependency is installed
    boto3=None
from . import store, weather

def _clock(value:str)->str: return value[-5:]
def _minutes(value:str)->int:
    h,m=_clock(value).split(':'); return int(h)*60+int(m)

def _nearest(hours:list[dict[str,Any]], target:str)->int:
    target_minutes=_minutes(target)
    return min(range(len(hours)),key=lambda i:abs(_minutes(hours[i]['time'])-target_minutes))

def _level(score:int)->str:
    if score>=85:return 'critical'
    if score>=70:return 'high'
    if score>=40:return 'moderate'
    return 'low'

async def evaluate(user_id:str, planned_walk_time:str, baseline_walk_time:str, sensitivity_level:str, city:str, demo_mode:bool=False)->dict[str,Any]:
    places=await weather.geocode(city)
    if not places: raise ValueError('City not found. Try a more specific city name.')
    place=places[0]
    forecast=await weather.forecast(place['latitude'],place['longitude'])  # provider cache prevents duplicate weather calls
    hours=forecast['hourly']
    if not hours: raise ValueError('Hourly forecast is unavailable for this city.')
    planned_index=_nearest(hours,planned_walk_time)
    window=hours[max(0,planned_index-2):min(len(hours),planned_index+3)]
    minimum_temp=min(x['temperature'] for x in window if x['temperature'] is not None)
    baseline_index=_nearest(hours,baseline_walk_time)
    later=hours[min(len(hours)-1,baseline_index+2)]
    baseline_temp=hours[baseline_index]['temperature']
    drop=max(0,baseline_temp-later['temperature'])
    air_by_time={x['time']:x for x in forecast.get('air_quality_hourly',[])}
    air_values=[air_by_time.get(x['time'],{}).get('european_aqi') for x in window]
    pm_values=[air_by_time.get(x['time'],{}).get('pm2_5') for x in window]
    aqi=max((x for x in air_values if x is not None),default=forecast['current'].get('european_aqi') or 0)
    pm25=max((x for x in pm_values if x is not None),default=forecast['current'].get('pm2_5') or 0)
    if demo_mode:
        minimum_temp=-2; aqi=380; pm25=380; drop=max(drop,5)
    score=0; reasons=[]
    if minimum_temp<0: score+=60; reasons.append(f'Freezing conditions are expected near the walk window (minimum {minimum_temp:g}°C).')
    elif minimum_temp<5: score+=45; reasons.append(f'Cold-wave temperature near the walk window: {minimum_temp:g}°C.')
    elif minimum_temp<10: score+=25; reasons.append(f'Cool temperature near the walk window: {minimum_temp:g}°C.')
    if aqi>300: score+=35; reasons.append(f'Very poor air quality is projected (AQI {aqi:g}; PM2.5 {pm25:g}).')
    elif aqi>200: score+=25; reasons.append(f'Poor air quality is projected (AQI {aqi:g}; PM2.5 {pm25:g}).')
    elif aqi>100: score+=10; reasons.append(f'Air quality is elevated (AQI {aqi:g}).')
    if drop>6: score+=35; reasons.append(f'Temperature falls {drop:g}°C within two hours of the baseline walk time.')
    elif drop>4: score+=20; reasons.append(f'Temperature falls {drop:g}°C within two hours of the baseline walk time.')
    if sensitivity_level=='elderly': score+=10; reasons.append('Extra caution is applied for an older adult.')
    if sensitivity_level=='cardiac': score+=20; reasons.append('Extra caution is applied for cardiovascular sensitivity.')
    if minimum_temp<5 and (aqi>200 or drop>4): score=max(score,70)
    if minimum_temp<0 and drop>6: score=max(score,85)
    score=min(100,int(score)); risk_level=_level(score)
    if not reasons: reasons=['No cold-wave, sharp temperature-drop, or elevated-air-quality trigger was found in this forecast window.']
    better=[x for x in hours[planned_index+1:] if x['temperature']>=5 and (air_by_time.get(x['time'],{}).get('european_aqi') or 0)<200]
    alternative={'start':_clock(better[0]['time']),'end':_clock(better[min(1,len(better)-1)]['time'])} if better else None
    delay=180 if risk_level=='critical' else 120 if risk_level=='high' else 60 if risk_level=='moderate' else 0
    store.save_health_profile(user_id,baseline_walk_time,sensitivity_level)
    return {'risk_score':score,'risk_level':risk_level,'reasons':reasons,'recommended_delay_minutes':delay,'alternative_window':alternative,'city':place['name'],'is_demo':demo_mode,'forecast_factors':{'minimum_temperature_c':minimum_temp,'temperature_drop_c':drop,'aqi':aqi,'pm2_5':pm25}}

def notify_family(user_id:str, risk_result:dict[str,Any])->dict[str,Any]:
    level=str(risk_result.get('risk_level','unknown'))
    message=f"WinterWise family alert: {user_id}'s planned walk has {level} cold-wave health risk (score {risk_result.get('risk_score','—')}/100). " + ' '.join(risk_result.get('reasons',[])[:2])
    arn=os.getenv('SNS_TOPIC_ARN')
    if arn:
        if boto3 is None: raise RuntimeError('boto3 is required for configured SNS alerts.')
        result=boto3.client('sns').publish(TopicArn=arn,Message=message,Subject='WinterWise Cold Wave Alert')
        delivery='sns'; message_id=result.get('MessageId')
    else:
        print(f'[WinterWise SNS mock] {message}')
        delivery='mock'; message_id='local-demo'
    alert=store.log_alert(user_id,level,message,delivery)
    return {'sent':True,'message_id':message_id,'alert':alert}
