import asyncio
from fastapi.testclient import TestClient
from app.main import app
from app.services import health_guard

client=TestClient(app)

def forecast(temp=12, aqi=20, baseline_temp=None, later_temp=None):
    baseline_temp=temp if baseline_temp is None else baseline_temp
    later_temp=temp if later_temp is None else later_temp
    times=['2026-01-15T04:00','2026-01-15T05:00','2026-01-15T06:00','2026-01-15T07:00','2026-01-15T08:00']
    temps=[temp,temp,baseline_temp,later_temp,later_temp]
    return {'current':{'european_aqi':aqi,'pm2_5':aqi},'hourly':[{'time':time,'temperature':temps[i],'humidity':65,'wind_kph':6,'precipitation_probability':5,'condition':'Clear'} for i,time in enumerate(times)],'air_quality_hourly':[{'time':time,'european_aqi':aqi,'pm2_5':aqi} for time in times]}

def install_weather(monkeypatch, data):
    async def geo(city): return [{'name':city,'latitude':12.9,'longitude':77.6}]
    async def weather_data(lat, lon): return data
    monkeypatch.setattr(health_guard.weather,'geocode',geo)
    monkeypatch.setattr(health_guard.weather,'forecast',weather_data)

def payload():
    return {'user_id':'test-user','planned_walk_time':'06:00','baseline_walk_time':'06:00','sensitivity_level':'normal','city':'Test City'}

def test_health_guard_low_risk(monkeypatch):
    install_weather(monkeypatch,forecast(temp=15,aqi=20))
    response=client.post('/api/health-guard/evaluate',json=payload())
    assert response.status_code==200
    assert response.json()['risk_level']=='low'

def test_health_guard_high_cold_and_aqi(monkeypatch):
    install_weather(monkeypatch,forecast(temp=3,aqi=250))
    response=client.post('/api/health-guard/evaluate',json=payload())
    body=response.json()
    assert response.status_code==200
    assert body['risk_level']=='high'
    assert body['risk_score']>=70

def test_health_guard_critical_freezing_and_temperature_drop(monkeypatch):
    install_weather(monkeypatch,forecast(temp=-1,aqi=30,baseline_temp=7,later_temp=-1))
    response=client.post('/api/health-guard/evaluate',json=payload())
    body=response.json()
    assert response.status_code==200
    assert body['risk_level']=='critical'
    assert body['risk_score']>=85

def test_sns_publish_when_topic_configured(monkeypatch):
    published=[]
    class FakeClient:
        def publish(self, **kwargs): published.append(kwargs); return {'MessageId':'test-message'}
    class FakeBoto:
        def client(self, name): assert name=='sns'; return FakeClient()
    monkeypatch.setenv('SNS_TOPIC_ARN','arn:aws:sns:ap-south-1:123456789012:winterwise')
    monkeypatch.setattr(health_guard,'boto3',FakeBoto())
    response=health_guard.notify_family('test-user',{'risk_level':'high','risk_score':75,'reasons':['Cold air and poor AQI.']})
    assert response['sent'] is True
    assert response['alert']['delivery_mode']=='sns'
    assert published and published[0]['TopicArn'].startswith('arn:aws:sns:')
