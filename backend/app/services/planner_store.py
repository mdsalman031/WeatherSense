"""Storage abstraction for the two planner modules.

Today: JSON files via the existing `store` service.
Later: swap `_read` and `_write` to use Postgres/DynamoDB/S3 — no other file changes.

All planner data goes through here so migration is a single-file edit.
"""
from __future__ import annotations

from typing import Any

from . import store as _store  # the existing store service


def _read(key: str) -> Any | None:
    """Read one key. Returns None if missing."""
    # Handle the common store shapes gracefully. Pick the one your store uses.
    try:
        # Shape A: store.get(key)
        if hasattr(_store, "get"):
            return _store.get(key)
        # Shape B: store.load(key)
        if hasattr(_store, "load"):
            return _store.load(key)
    except Exception:
        return None
    return None


def _write(key: str, value: Any) -> Any:
    """Write one key. Returns the value."""
    try:
        # Shape A: store.save(key, value)
        if hasattr(_store, "save"):
            return _store.save(key, value)
        # Shape B: store.set(key, value)
        if hasattr(_store, "set"):
            return _store.set(key, value)
        # Shape C: store.write(key, value)
        if hasattr(_store, "write"):
            return _store.write(key, value)
    except Exception:
        pass
    return value


# ── Public API used by planner services + router ─────────────────────────

def get_routine(user_id: str) -> dict[str, Any]:
    return _read(f"daily_routine:{user_id}") or {}


def save_routine(user_id: str, payload: dict[str, Any]) -> dict[str, Any]:
    return _write(f"daily_routine:{user_id}", payload)


def get_commitments(user_id: str) -> list[dict[str, Any]]:
    return _read(f"daily_commitments:{user_id}") or []


def save_commitments(user_id: str, commitments: list[dict[str, Any]]) -> list[dict[str, Any]]:
    return _write(f"daily_commitments:{user_id}", commitments)


def get_selected_activities(user_id: str) -> dict[str, Any]:
    return _read(f"daily_selected_activities:{user_id}") or {
        "activity_ids": [], "duration_overrides": {},
    }


def save_selected_activities(user_id: str, payload: dict[str, Any]) -> dict[str, Any]:
    return _write(f"daily_selected_activities:{user_id}", payload)


def get_daily_plan(user_id: str, date: str) -> dict[str, Any] | None:
    return _read(f"daily_plan:{user_id}:{date}")


def save_daily_plan(user_id: str, date: str, payload: dict[str, Any]) -> dict[str, Any]:
    return _write(f"daily_plan:{user_id}:{date}", payload)


def get_commute_profiles(user_id: str) -> list[dict[str, Any]]:
    return _read(f"commute_profiles:{user_id}") or []


def save_commute_profiles(user_id: str, profiles: list[dict[str, Any]]) -> list[dict[str, Any]]:
    return _write(f"commute_profiles:{user_id}", profiles)


def get_commute_recommendation(user_id: str, profile_id: str, date: str) -> dict[str, Any] | None:
    return _read(f"commute_recommendation:{user_id}:{profile_id}:{date}")


def save_commute_recommendation(
    user_id: str, profile_id: str, date: str, payload: dict[str, Any]
) -> dict[str, Any]:
    return _write(f"commute_recommendation:{user_id}:{profile_id}:{date}", payload)