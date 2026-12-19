"""End-to-end What If simulation orchestrator.

Flow:
  baseline forecast (from provider)
    → slice to selected date
    → build hypothetical (apply modifications)
    → evaluate activities on BOTH (same preferences)
    → regenerate daily plan on hypothetical (using saved routine/commitments/activities)
    → compare
    → persist
"""
from __future__ import annotations

from typing import Any

from . import weather_snapshot
from . import scenario_engine
from . import simulation_compare
from . import simulation_store
from . import planner_store
from .activity_engine import ACTIVITIES, evaluate_activity
from .daily_planner import generate_plan
from ..models_planner import (
    DailyPlanRequest,
    DailyRoutine,
    FixedCommitment,
    SelectedActivities,
)


def run_simulation(
    user_id: str,
    latitude: float,
    longitude: float,
    date: str,
    modifications: list[dict[str, Any]],
    activity_ids: list[str] | None = None,
    activity_preferences: dict[str, dict] | None = None,
    period: str = "today",
    time_preference: str = "any",
) -> dict[str, Any]:
    """Run the full simulation. Returns a response dict ready for the frontend."""
    # 1. Fetch real forecast (cached by provider if within 10 min)
    from . import weather as weather_provider
    import asyncio
    forecast = asyncio.run(weather_provider.forecast(latitude, longitude))

    # 2. Slice to selected date — if unavailable, error out
    baseline = weather_snapshot.slice_forecast_for_date(forecast, date)
    if not baseline:
        available = weather_snapshot.available_dates(forecast)
        raise ValueError(
            f"No forecast data available for {date}. "
            f"Available dates: {', '.join(available)}."
        )

    # 3. Build hypothetical
    simulated = scenario_engine.build_hypothetical(baseline, modifications)

    # 4. Evaluate activities — same preferences on both, same preference set
    activity_ids = activity_ids or [a["id"] for a in ACTIVITIES]
    prefs = activity_preferences or {}

    original_results: dict[str, dict] = {}
    simulated_results: dict[str, dict] = {}
    for aid in activity_ids:
        try:
            original_results[aid] = evaluate_activity(
                aid, baseline, period=period, time_preference=time_preference,
                preferences=prefs.get(aid, {}),
            )
            simulated_results[aid] = evaluate_activity(
                aid, simulated, period=period, time_preference=time_preference,
                preferences=prefs.get(aid, {}),
            )
        except ValueError:
            continue

    activity_rows = simulation_compare.compare_activities(original_results, simulated_results)

    # 5. Regenerate daily plan on the hypothetical forecast
    original_plan = planner_store.get_daily_plan(user_id, date)
    routine_raw = planner_store.get_routine(user_id)
    commitments_raw = planner_store.get_commitments(user_id)
    selected_activities = planner_store.get_selected_activities(user_id)

    simulated_plan_dict: dict[str, Any] | None = None
    plan_diff: dict[str, Any] = {"has_original": False, "rows": [], "note": ""}

    if routine_raw and routine_raw.get("wake_time") and routine_raw.get("sleep_time"):
        try:
            routine = DailyRoutine(**routine_raw)
            commitments = [FixedCommitment(**c) for c in commitments_raw]
            sel = SelectedActivities(**selected_activities)
        except Exception as exc:
            plan_diff = {
                "has_original": False,
                "rows": [],
                "note": f"Could not regenerate plan: {exc}",
            }
        else:
            # Convert the hourly slice to the shape daily_planner expects
            hourly_for_planner = [
                {
                    "time": h.get("time"),
                    "temperature": h.get("temperature"),
                    "humidity": h.get("humidity"),
                    "wind_kph": h.get("wind_kph"),
                    "precipitation_probability": h.get("precipitation_probability"),
                    "precipitation": h.get("precipitation"),
                    "condition": h.get("condition"),
                    "visibility_km": h.get("visibility_km"),
                    "european_aqi": h.get("european_aqi"),
                    "pm2_5": h.get("pm2_5"),
                    "cloud_cover": h.get("cloud_cover"),
                    "solar_radiation_w_m2": h.get("solar_radiation_w_m2"),
                }
                for h in simulated.get("hourly", [])
            ]
            req = DailyPlanRequest(
                user_id=user_id,
                date=date,
                routine=routine,
                commitments=commitments,
                selected_activities=sel,
                hourly=hourly_for_planner,
                forecast_fetched_at=forecast.get("timestamp"),
            )
            plan_resp = generate_plan(req)
            simulated_plan_dict = plan_resp.model_dump()
            plan_diff = simulation_compare.compare_plans(original_plan, simulated_plan_dict)

    # 6. Weather diff
    weather_rows = simulation_compare.weather_diff(baseline, simulated)

    # 7. Summary
    summary = simulation_compare.build_summary(date, modifications, activity_rows, plan_diff)

    # 8. Persist (does not modify original plan or forecast)
    sim_id = simulation_store.save_simulation(
        user_id=user_id,
        selected_date=date,
        modifications=modifications,
        baseline=baseline,
        simulated_weather=simulated,
        activity_results={
            "original": original_results,
            "simulated": simulated_results,
            "diff": activity_rows,
        },
        original_plan=original_plan,
        simulated_plan=simulated_plan_dict,
        summary=summary,
    )

    return {
        "id": sim_id,
        "date": date,
        "modifications": modifications,
        "summary": summary,
        "weather_diff": weather_rows,
        "activity_diffs": activity_rows,
        "plan_diff": plan_diff,
        "simulated_plan": simulated_plan_dict,
        "original_plan_exists": original_plan is not None,
    }