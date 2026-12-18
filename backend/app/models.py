from datetime import datetime
from pydantic import BaseModel, ConfigDict, Field
from typing import Any, Literal

class WeatherSnapshot(BaseModel):
    temperature: float = Field(ge=-80, le=70)
    humidity: int = Field(ge=0, le=100)
    wind_kph: float = Field(ge=0)
    precipitation_probability: int = Field(ge=0, le=100)
    condition: str = 'Unknown'

class ActivityRequest(BaseModel):
    activity: Literal['laundry','walking','running','cycling','commute','ventilation']
    weather: WeatherSnapshot
    indoor: bool = False
    fabric: Literal['cotton','synthetic','wool','denim','mixed'] = 'cotton'
    congestion_ratio: float | None = Field(default=None, ge=0)

class TrafficFlowRequest(BaseModel):
    lat: float = Field(ge=-90, le=90)
    lon: float = Field(ge=-180, le=180)
    radius_km: float = Field(gt=0, le=100)
    departure_time: datetime | None = None

class ActivityTimeWindowRequest(BaseModel):
    activity_id: Literal['laundry','commute','exercise','morning','home-care','condensation','health','outdoor']
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    period: Literal['today','tomorrow','next_7_days'] = 'today'
    time_preference: Literal['morning','afternoon','evening','any'] = 'any'
    preferences: dict[str, Any] = Field(default_factory=dict)

class ActivityOverviewRequest(BaseModel):
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    period: Literal['today','tomorrow','next_7_days'] = 'today'
    time_preference: Literal['morning','afternoon','evening','any'] = 'any'
    activity_id: Literal['laundry','commute','exercise','morning','home-care','condensation','health','outdoor'] | None = None
    preferences: dict[str, Any] = Field(default_factory=dict)

class ActivityWindowResponse(BaseModel):
    time: str
    time_window: str
    status: Literal['Good','Moderate','Poor','Insufficient Data']
    score: int
    reasons: list[str]
    weather: dict[str, Any]
    duration_range_hours: dict[str, float] | None = None
    rain_risk_percent: int | None = None
    journey_forecast: dict[str, Any] | None = None

class ActivityEvaluationResponse(BaseModel):
    model_config = ConfigDict(extra='allow')
    activity: dict[str, str]
    period: Literal['today','tomorrow','next_7_days']
    time_preference: Literal['morning','afternoon','evening','any']
    forecast_updated_at: str | None = None
    location: dict[str, Any]
    current_conditions: dict[str, Any]
    status: Literal['Good','Moderate','Poor','Insufficient Data']
    confidence: Literal['High','Medium','Low','Insufficient Data']
    reasons: list[str]
    windows: list[ActivityWindowResponse]
    alternatives: list[ActivityWindowResponse]
    limitations: list[str]

class ActivityOverviewResponse(BaseModel):
    forecast_updated_at: str | None = None
    activities: list[ActivityEvaluationResponse]
    selected: ActivityEvaluationResponse | None = None

class SimulationRequest(BaseModel):
    query: str = Field(min_length=3, max_length=500)
    base_weather: WeatherSnapshot
    temperature_change: float = Field(default=0, ge=-30, le=30)
    humidity_change: int = Field(default=0, ge=-100, le=100)
    rain_start_hour: int | None = Field(default=None, ge=0, le=23)

class PlannerProfile(BaseModel):
    wake_time: str = Field(pattern=r'^([01]\d|2[0-3]):[0-5]\d$')
    sleep_time: str = Field(pattern=r'^([01]\d|2[0-3]):[0-5]\d$')
    walking_minutes: int = Field(default=30, ge=10, le=180)
    laundry_needed: bool = False
    mode: Literal['indoor', 'outdoor'] = 'outdoor'

class Commitment(BaseModel):
    title: str = Field(min_length=1, max_length=120)
    start_time: str = Field(pattern=r'^([01]\d|2[0-3]):[0-5]\d$')
    duration_minutes: int = Field(ge=5, le=720)

class HourlyForecast(BaseModel):
    time: str
    temperature: float
    humidity: int = Field(ge=0, le=100)
    wind_kph: float = Field(ge=0)
    precipitation_probability: int = Field(ge=0, le=100)
    condition: str = 'Unknown'
    european_aqi: float | None = None
    pm2_5: float | None = None
    cloud_cover: float | None = Field(default=None, ge=0, le=100)
    solar_radiation_w_m2: float | None = Field(default=None, ge=0)

class PlannerRequest(BaseModel):
    date: str
    profile: PlannerProfile
    commitments: list[Commitment] = []
    hourly: list[HourlyForecast] = Field(min_length=1)
    forecast_fetched_at: datetime | None = None

class RescheduleRequest(BaseModel):
    plan: dict
    item_id: str
    new_time: str = Field(pattern=r'^([01]\d|2[0-3]):[0-5]\d$')

class HealthGuardRequest(BaseModel):
    user_id: str = Field(min_length=1, max_length=100)
    planned_walk_time: str = Field(min_length=4, max_length=40)
    baseline_walk_time: str = Field(min_length=4, max_length=40)
    sensitivity_level: Literal['normal','elderly','cardiac'] = 'normal'
    city: str = Field(min_length=2, max_length=160)
    demo_mode: bool = False

class FamilyNotificationRequest(BaseModel):
    user_id: str = Field(min_length=1, max_length=100)
    risk_result: dict
