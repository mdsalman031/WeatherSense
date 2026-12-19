"""Storage for simulations. Uses planner_store → local JSON now, Postgres later.

Suggested Postgres schema when you migrate:

  weather_simulations
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    selected_date DATE NOT NULL,
    created_at TIMESTAMPTZ NOT NULL
  weather_simulation_modifications
    id TEXT PRIMARY KEY,
    simulation_id TEXT REFERENCES weather_simulations(id) ON DELETE CASCADE,
    parameter_name TEXT, start_time TEXT, end_time TEXT,
    simulated_value JSONB, unit TEXT
  weather_simulation_results
    simulation_id TEXT PRIMARY KEY REFERENCES weather_simulations(id) ON DELETE CASCADE,
    original_forecast_snapshot JSONB,
    simulated_forecast JSONB,
    activity_prediction_results JSONB,
    original_plan_snapshot JSONB,
    simulated_plan JSONB

For local JSON storage today: one key per simulation, plus an index list.
"""
from __future__ import annotations

import uuid
from datetime import datetime, timezone

from . import planner_store as _store


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def save_simulation(
    user_id: str,
    selected_date: str,
    modifications: list[dict],
    baseline: dict,
    simulated_weather: dict,
    activity_results: dict,
    original_plan: dict | None,
    simulated_plan: dict,
    summary: str,
) -> str:
    sim_id = str(uuid.uuid4())
    payload = {
        "id": sim_id,
        "user_id": user_id,
        "selected_date": selected_date,
        "created_at": _now(),
        "modifications": modifications,
        "baseline_snapshot": baseline,
        "simulated_weather": simulated_weather,
        "activity_results": activity_results,
        "original_plan_snapshot": original_plan,
        "simulated_plan": simulated_plan,
        "summary": summary,
    }
    _store._write(f"weather_simulation:{user_id}:{sim_id}", payload)
    # Maintain a per-user index (most recent first)
    index = _store._read(f"weather_simulations_index:{user_id}") or []
    index.insert(0, {
        "id": sim_id,
        "selected_date": selected_date,
        "created_at": payload["created_at"],
        "summary": summary,
    })
    _store._write(f"weather_simulations_index:{user_id}", index[:20])
    return sim_id


def list_simulations(user_id: str) -> list[dict]:
    return _store._read(f"weather_simulations_index:{user_id}") or []


def get_simulation(user_id: str, sim_id: str) -> dict | None:
    return _store._read(f"weather_simulation:{user_id}:{sim_id}")