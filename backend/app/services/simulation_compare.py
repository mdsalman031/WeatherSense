"""Compare original and simulated forecasts, activity results, and plans."""
from __future__ import annotations

from typing import Any


def _best_window(result: dict[str, Any]) -> dict[str, Any] | None:
    windows = result.get("windows") or []
    return windows[0] if windows else None


def _window_label(window: dict[str, Any] | None) -> str | None:
    if not window:
        return None
    return window.get("time_window")


def compare_activities(
    original_results: dict[str, dict[str, Any]],
    simulated_results: dict[str, dict[str, Any]],
) -> list[dict[str, Any]]:
    """Return one row per activity with the change classification."""
    rows = []
    all_ids = list(original_results.keys())
    for aid in all_ids:
        orig = original_results.get(aid) or {}
        sim = simulated_results.get(aid) or {}

        orig_best = _best_window(orig)
        sim_best = _best_window(sim)

        orig_status = (orig_best or {}).get("status") or orig.get("status") or "Unavailable"
        sim_status = (sim_best or {}).get("status") or sim.get("status") or "Unavailable"

        orig_time = _window_label(orig_best)
        sim_time = _window_label(sim_best)

        # Classify
        status_rank = {"Good": 3, "Moderate": 2, "Poor": 1, "Unavailable": 0, "Insufficient Data": 0}

        change = "unchanged"
        if orig_time is None and sim_time is not None:
            change = "newly_suitable"
        elif orig_time is not None and sim_time is None:
            change = "no_longer_suitable"
        elif status_rank.get(sim_status, 0) > status_rank.get(orig_status, 0):
            change = "improved"
        elif status_rank.get(sim_status, 0) < status_rank.get(orig_status, 0):
            change = "worsened"
        elif sim_time != orig_time:
            change = "moved"

        rows.append({
            "activity_id": aid,
            "activity_name": (sim.get("activity") or orig.get("activity") or {}).get("name", aid),
            "original_status": orig_status,
            "original_time": orig_time,
            "simulated_status": sim_status,
            "simulated_time": sim_time,
            "change": change,
            "original_reason": ((orig_best or {}).get("reasons") or [None])[0],
            "simulated_reason": ((sim_best or {}).get("reasons") or [None])[0],
            "original_score": (orig_best or {}).get("score"),
            "simulated_score": (sim_best or {}).get("score"),
        })
    return rows


def compare_plans(
    original_plan: dict[str, Any] | None,
    simulated_plan: dict[str, Any],
) -> dict[str, Any]:
    """Diff the original plan (if any) against the simulated plan."""
    if not original_plan:
        return {
            "has_original": False,
            "rows": [],
            "note": "No saved daily plan for this date. Only activity recommendations are compared.",
        }

    orig_by_id = {it["id"]: it for it in original_plan.get("items", [])}
    sim_by_id = {it["id"]: it for it in simulated_plan.get("items", [])}

    all_ids = list(dict.fromkeys([*orig_by_id.keys(), *sim_by_id.keys()]))
    rows = []
    for iid in all_ids:
        o = orig_by_id.get(iid)
        s = sim_by_id.get(iid)
        if o and s:
            otime = o.get("time")
            stime = s.get("time")
            if otime == stime:
                change = "unchanged"
            elif stime is None:
                change = "no_longer_scheduled"
            elif otime is None:
                change = "newly_scheduled"
            else:
                change = "moved"
            rows.append({
                "id": iid,
                "title": (s or o).get("title", iid),
                "fixed": bool((s or o).get("fixed")),
                "original_time": otime,
                "simulated_time": stime,
                "change": change,
            })
        elif o and not s:
            rows.append({
                "id": iid,
                "title": o.get("title", iid),
                "fixed": bool(o.get("fixed")),
                "original_time": o.get("time"),
                "simulated_time": None,
                "change": "removed",
            })
        elif s and not o:
            rows.append({
                "id": iid,
                "title": s.get("title", iid),
                "fixed": bool(s.get("fixed")),
                "original_time": None,
                "simulated_time": s.get("time"),
                "change": "added",
            })

    return {
        "has_original": True,
        "rows": rows,
        "changed_count": sum(1 for r in rows if r["change"] != "unchanged"),
    }


def weather_diff(
    baseline: dict[str, Any],
    simulated: dict[str, Any],
) -> list[dict[str, Any]]:
    """Return hourly rows comparing key weather fields."""
    orig_by_time = {h.get("time"): h for h in baseline.get("hourly", [])}
    sim_by_time = {h.get("time"): h for h in simulated.get("hourly", [])}

    rows = []
    for iso in sorted(set(orig_by_time.keys()) & set(sim_by_time.keys())):
        o = orig_by_time[iso]
        s = sim_by_time[iso]
        rows.append({
            "time": iso,
            "original": {
                "temperature": o.get("temperature"),
                "humidity": o.get("humidity"),
                "wind_kph": o.get("wind_kph"),
                "cloud_cover": o.get("cloud_cover"),
                "precipitation_probability": o.get("precipitation_probability"),
                "precipitation": o.get("precipitation"),
                "visibility_km": o.get("visibility_km"),
                "condition": o.get("condition"),
            },
            "simulated": {
                "temperature": s.get("temperature"),
                "humidity": s.get("humidity"),
                "wind_kph": s.get("wind_kph"),
                "cloud_cover": s.get("cloud_cover"),
                "precipitation_probability": s.get("precipitation_probability"),
                "precipitation": s.get("precipitation"),
                "visibility_km": s.get("visibility_km"),
                "condition": s.get("condition"),
            },
        })
    return rows


def build_summary(
    date: str,
    modifications: list[dict[str, Any]],
    activity_rows: list[dict[str, Any]],
    plan_diff: dict[str, Any],
) -> str:
    """Deterministic summary from actual diffs — no LLM, no hardcoded text."""
    changed = [a for a in activity_rows if a["change"] != "unchanged"]
    improved = [a for a in activity_rows if a["change"] in ("improved", "newly_suitable")]
    worsened = [a for a in activity_rows if a["change"] in ("worsened", "no_longer_suitable")]
    moved = [a for a in activity_rows if a["change"] == "moved"]

    parts = [f"Simulated {date} with {len(modifications)} weather modification{'s' if len(modifications) != 1 else ''}."]
    if improved:
        names = ", ".join(a["activity_name"] for a in improved[:3])
        parts.append(f"Improved: {names}.")
    if worsened:
        names = ", ".join(a["activity_name"] for a in worsened[:3])
        parts.append(f"Worsened or no longer suitable: {names}.")
    if moved:
        names = ", ".join(a["activity_name"] for a in moved[:3])
        parts.append(f"Time changed: {names}.")
    if not changed:
        parts.append("No activity recommendations changed.")
    elif plan_diff.get("has_original"):
        parts.append(f"{plan_diff.get('changed_count', 0)} plan items would move.")
    return " ".join(parts)