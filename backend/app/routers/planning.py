"""New planning endpoints for the two independent modules.

These add /planner/daily/* and /planner/commute/* alongside the existing
/planner/generate and /planner/reschedule routes. Nothing existing is removed.
"""
from __future__ import annotations

from fastapi import APIRouter, HTTPException

from ..models_planner import (
    DailyPlanItemUpdate,
    DailyPlanRequest,
    DailyPlanResponse,
    CommutePlanRequest,
    CommuteProfile,
    CommuteRecommendation,
)
from ..services import planner_store
from ..services.daily_planner import (
    ACTIVITY_CATALOG,
    generate_plan,
    get_catalog,
    _format_clock,
    _minutes,
)
from ..services.commute_planner import generate_commute_recommendation

router = APIRouter()


# ── Activity catalog ─────────────────────────────────────────────────────

@router.get("/planner/daily/catalog")
def daily_catalog():
    return {"activities": [a.model_dump() for a in get_catalog()]}


# ── Daily routine ────────────────────────────────────────────────────────

@router.get("/planner/daily/routine")
def get_routine(user_id: str = "local-user"):
    return planner_store.get_routine(user_id)


@router.post("/planner/daily/routine")
def save_routine(payload: dict, user_id: str = "local-user"):
    return planner_store.save_routine(user_id, payload)


# ── Fixed commitments ────────────────────────────────────────────────────

@router.get("/planner/daily/commitments")
def get_commitments(user_id: str = "local-user"):
    return {"commitments": planner_store.get_commitments(user_id)}


@router.post("/planner/daily/commitments")
def save_commitments(payload: dict, user_id: str = "local-user"):
    commitments = payload.get("commitments", [])
    planner_store.save_commitments(user_id, commitments)
    return {"commitments": commitments}


# ── Selected activities ──────────────────────────────────────────────────

@router.get("/planner/daily/activities")
def get_selected_activities(user_id: str = "local-user"):
    return planner_store.get_selected_activities(user_id)


@router.post("/planner/daily/activities")
def save_selected_activities(payload: dict, user_id: str = "local-user"):
    planner_store.save_selected_activities(user_id, payload)
    return payload


# ── Daily plan ───────────────────────────────────────────────────────────

@router.post("/planner/daily/generate", response_model=DailyPlanResponse)
def generate_daily_plan(request: DailyPlanRequest):
    plan = generate_plan(request)
    planner_store.save_daily_plan(request.user_id, request.date, plan.model_dump())
    return plan


@router.get("/planner/daily/plan")
def get_daily_plan(user_id: str = "local-user", date: str = ""):
    if not date:
        raise HTTPException(400, "date query parameter is required")
    plan = planner_store.get_daily_plan(user_id, date)
    if not plan:
        raise HTTPException(404, "No plan found for this date")
    return plan


@router.post("/planner/daily/item/update")
def update_daily_item(request: DailyPlanItemUpdate):
    plan = planner_store.get_daily_plan(request.user_id, request.date)
    if not plan:
        raise HTTPException(404, "No plan found")
    items = plan.get("items", [])
    found = None
    for item in items:
        if item.get("id") == request.item_id:
            found = item
            break
    if found is None:
        raise HTTPException(404, "Item not found")

    if request.action == "complete":
        found["status"] = "completed"
    elif request.action == "skip":
        found["status"] = "skipped"
    elif request.action == "reset":
        found["status"] = "pending"
    elif request.action == "reschedule":
        if not request.new_time:
            raise HTTPException(400, "new_time required for reschedule")
        found["time"] = request.new_time
        end_min = _minutes(request.new_time) + found.get("duration_minutes", 30)
        found["end_time"] = _format_clock(end_min)
        found["user_modified"] = True
        found["reason"] = "Time changed by you after reviewing the plan."
        found.pop("warning", None)
        found.pop("suggested_time", None)
        found["needs_attention"] = False

    items.sort(key=lambda x: x.get("time") or "99:99")
    plan["items"] = items
    planner_store.save_daily_plan(request.user_id, request.date, plan)
    return {"updated": True, "plan": plan}


# ── Commute profiles ─────────────────────────────────────────────────────

@router.get("/planner/commute/profiles")
def get_commute_profiles(user_id: str = "local-user"):
    return {"profiles": planner_store.get_commute_profiles(user_id)}


@router.post("/planner/commute/profiles")
def save_commute_profiles(payload: dict, user_id: str = "local-user"):
    profiles = payload.get("profiles", [])
    planner_store.save_commute_profiles(user_id, profiles)
    return {"profiles": profiles}


# ── Commute recommendations ──────────────────────────────────────────────

@router.post("/planner/commute/generate", response_model=CommuteRecommendation)
def generate_commute(request: CommutePlanRequest):
    rec = generate_commute_recommendation(request)
    planner_store.save_commute_recommendation(
        request.user_id,
        request.profile.id or "unsaved",
        request.date,
        rec.model_dump(),
    )
    return rec


@router.get("/planner/commute/recommendation")
def get_commute_recommendation(
    user_id: str = "local-user", profile_id: str = "", date: str = ""
):
    if not profile_id or not date:
        raise HTTPException(400, "profile_id and date are required")
    rec = planner_store.get_commute_recommendation(user_id, profile_id, date)
    if not rec:
        raise HTTPException(404, "No recommendation found")
    return rec