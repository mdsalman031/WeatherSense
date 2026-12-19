"""What If? — deterministic scenario simulator routes.

Completely separate from /simulator/chat and /simulator/run in intelligence.py
(those use the LLM client; this module is pure rule-based).
"""
from __future__ import annotations

from typing import Any

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, Field

from ..services import simulation_runner, simulation_store, planner_store, weather as weather_provider
from ..services import weather_snapshot
import asyncio

router = APIRouter()


class Modification(BaseModel):
    parameter: str
    start_time: str
    end_time: str
    value: Any


class SimulationRequest(BaseModel):
    user_id: str = "local-user"
    latitude: float = Field(..., ge=-90, le=90)
    longitude: float = Field(..., ge=-180, le=180)
    date: str
    modifications: list[Modification] = Field(default_factory=list)
    activity_ids: list[str] | None = None
    activity_preferences: dict[str, dict] = Field(default_factory=dict)
    period: str = "today"
    time_preference: str = "any"


class ApplyPlanRequest(BaseModel):
    user_id: str = "local-user"
    simulation_id: str


@router.get("/available-dates")
async def available_dates(latitude: float = Query(..., ge=-90, le=90),
                          longitude: float = Query(..., ge=-180, le=180)):
    """Return the dates the forecast provider covers. Frontend disables
    dates outside this range."""
    try:
        forecast = await weather_provider.forecast(latitude, longitude)
    except RuntimeError as exc:
        raise HTTPException(503, str(exc)) from exc
    return {"dates": weather_snapshot.available_dates(forecast)}


@router.post("/scenario")
def run(request: SimulationRequest):
    try:
        result = simulation_runner.run_simulation(
            user_id=request.user_id,
            latitude=request.latitude,
            longitude=request.longitude,
            date=request.date,
            modifications=[m.model_dump() for m in request.modifications],
            activity_ids=request.activity_ids,
            activity_preferences=request.activity_preferences,
            period=request.period,
            time_preference=request.time_preference,
        )
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(503, str(exc)) from exc
    return result


@router.get("/simulations")
def list_simulations(user_id: str = "local-user"):
    return {"simulations": simulation_store.list_simulations(user_id)}


@router.get("/simulations/{sim_id}")
def get_simulation(sim_id: str, user_id: str = "local-user"):
    sim = simulation_store.get_simulation(user_id, sim_id)
    if not sim:
        raise HTTPException(404, "Simulation not found")
    return sim


@router.post("/apply-plan")
def apply_plan(request: ApplyPlanRequest):
    """Replace the saved daily plan with the simulated one, after confirmation."""
    sim = simulation_store.get_simulation(request.user_id, request.simulation_id)
    if not sim:
        raise HTTPException(404, "Simulation not found")
    simulated_plan = sim.get("simulated_plan")
    if not simulated_plan:
        raise HTTPException(400, "This simulation did not produce a plan.")
    planner_store.save_daily_plan(request.user_id, sim["selected_date"], simulated_plan)
    return {"applied": True, "date": sim["selected_date"]}