"""Models for the two independent planning modules.

These are additive — nothing in models.py is modified. Existing
PlannerRequest / RescheduleRequest continue to work unchanged.
"""
from __future__ import annotations

from datetime import time
from typing import Literal, Optional

from pydantic import BaseModel, Field, field_validator


# ─────────────────────────────────────────────────────────────────────────
# Daily Activity Planner
# ─────────────────────────────────────────────────────────────────────────

class PersonalBlock(BaseModel):
    """A personal time block (breakfast, lunch, dinner, or custom)."""
    label: str = Field(..., min_length=1, max_length=60)
    start_time: str = Field(..., pattern=r"^\d{2}:\d{2}$")
    end_time: str = Field(..., pattern=r"^\d{2}:\d{2}$")

    @field_validator("end_time")
    @classmethod
    def _end_after_start(cls, v, info):
        start = info.data.get("start_time")
        if start and v <= start:
            raise ValueError("end_time must be after start_time")
        return v


class DailyRoutine(BaseModel):
    wake_time: str = Field(..., pattern=r"^\d{2}:\d{2}$")
    sleep_time: str = Field(..., pattern=r"^\d{2}:\d{2}$")
    breakfast_time: Optional[str] = Field(None, pattern=r"^\d{2}:\d{2}$")
    lunch_time: Optional[str] = Field(None, pattern=r"^\d{2}:\d{2}$")
    dinner_time: Optional[str] = Field(None, pattern=r"^\d{2}:\d{2}$")
    personal_blocks: list[PersonalBlock] = Field(default_factory=list)


class FixedCommitment(BaseModel):
    id: Optional[str] = None
    name: str = Field(..., min_length=1, max_length=120)
    start_time: str = Field(..., pattern=r"^\d{2}:\d{2}$")
    end_time: str = Field(..., pattern=r"^\d{2}:\d{2}$")
    days_of_week: list[Literal["mon", "tue", "wed", "thu", "fri", "sat", "sun"]] = Field(default_factory=list)
    location: Optional[str] = None
    description: Optional[str] = None

    @field_validator("end_time")
    @classmethod
    def _end_after_start(cls, v, info):
        start = info.data.get("start_time")
        if start and v <= start:
            raise ValueError("end_time must be after start_time")
        return v

    @field_validator("days_of_week")
    @classmethod
    def _dedupe_days(cls, v):
        seen = []
        for d in v:
            if d not in seen:
                seen.append(d)
        return seen


class ActivityConfig(BaseModel):
    """A single selectable activity. Defaults live in the catalog, not here."""
    id: str
    name: str
    category: Literal["fitness", "household", "responsibilities", "personal"]
    duration_minutes: int = Field(ge=5, le=240)
    indoor: bool
    weather_sensitive: bool = True
    preferred_conditions: Optional[str] = None
    preferred_windows: list[str] = Field(default_factory=list)


class SelectedActivities(BaseModel):
    activity_ids: list[str] = Field(default_factory=list)
    duration_overrides: dict[str, int] = Field(default_factory=dict)


class DailyPlanRequest(BaseModel):
    user_id: str = "local-user"
    date: str  # YYYY-MM-DD
    routine: DailyRoutine
    commitments: list[FixedCommitment] = Field(default_factory=list)
    selected_activities: SelectedActivities
    hourly: list[dict] = Field(default_factory=list)
    forecast_fetched_at: Optional[str] = None


class DailyPlanItem(BaseModel):
    id: str
    time: Optional[str] = None
    end_time: Optional[str] = None
    title: str
    activity_id: Optional[str] = None
    duration_minutes: int
    fixed: bool = False
    reason: str = ""
    factors: list[str] = Field(default_factory=list)
    score: Optional[float] = None
    needs_attention: bool = False
    warning: Optional[str] = None
    suggested_time: Optional[str] = None
    status: Literal["pending", "completed", "skipped"] = "pending"
    user_modified: bool = False


class DailyPlanResponse(BaseModel):
    date: str
    items: list[DailyPlanItem]
    explanation: str
    generated_at: str
    forecast_fetched_at: Optional[str] = None
    stale_forecast: bool = False


class DailyPlanItemUpdate(BaseModel):
    user_id: str = "local-user"
    date: str
    item_id: str
    action: Literal["reschedule", "complete", "skip", "reset"]
    new_time: Optional[str] = None


# ─────────────────────────────────────────────────────────────────────────
# Smart Commute Planner
# ─────────────────────────────────────────────────────────────────────────

TravelMode = Literal["walking", "bicycle", "motorcycle", "car", "public_transport"]


class CommuteProfile(BaseModel):
    id: Optional[str] = None
    name: str = Field(..., min_length=1, max_length=120)
    origin: str = Field(..., min_length=1, max_length=120)
    destination: str = Field(..., min_length=1, max_length=120)
    travel_mode: TravelMode
    duration_minutes: int = Field(ge=5, le=360)
    arrival_buffer_minutes: int = Field(0, ge=0, le=120)
    # Outbound: fixed arrival deadline. Return: fixed departure floor.
    direction: Literal["outbound", "return"]
    required_time: str = Field(..., pattern=r"^\d{2}:\d{2}$")  # arrival (outbound) or departure (return)
    days_of_week: list[Literal["mon", "tue", "wed", "thu", "fri", "sat", "sun"]] = Field(default_factory=list)
    notes: Optional[str] = None


class CommutePlanRequest(BaseModel):
    user_id: str = "local-user"
    date: str
    profile: CommuteProfile
    hourly: list[dict] = Field(default_factory=list)
    forecast_fetched_at: Optional[str] = None


class CommuteWindow(BaseModel):
    departure_start: str
    departure_end: str
    arrival_estimate: str
    duration_minutes: int
    score: float
    status: Literal["Good", "Moderate", "Poor"]
    explanation: str
    factors: list[str] = Field(default_factory=list)


class CommuteRecommendation(BaseModel):
    profile_id: str
    profile_name: str
    direction: Literal["outbound", "return"]
    best: Optional[CommuteWindow] = None
    alternatives: list[CommuteWindow] = Field(default_factory=list)
    required_time: str
    note: str = ""
    generated_at: str
    forecast_fetched_at: Optional[str] = None
    stale_forecast: bool = False
    route_weather_note: str = (
        "Recommendations are based on location-level forecast data; "
        "route-specific weather is not available."
    )