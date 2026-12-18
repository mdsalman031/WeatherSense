"""Small replaceable SQLite repository for local profiles, routines and plans."""
import json, sqlite3
from pathlib import Path
from typing import Any

DB_PATH=Path(__file__).resolve().parents[2] / 'winterwise.db'
def _connection():
    con=sqlite3.connect(DB_PATH); con.row_factory=sqlite3.Row
    con.execute('CREATE TABLE IF NOT EXISTS records (kind TEXT PRIMARY KEY, payload TEXT NOT NULL)')
    con.execute('CREATE TABLE IF NOT EXISTS health_guard_profiles (user_id TEXT PRIMARY KEY, baseline_walk_time TEXT NOT NULL, sensitivity_level TEXT NOT NULL, created_at TEXT NOT NULL)')
    con.execute('CREATE TABLE IF NOT EXISTS alert_log (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL, risk_level TEXT NOT NULL, message TEXT NOT NULL, delivery_mode TEXT NOT NULL, created_at TEXT NOT NULL)')
    return con
def get(kind:str)->dict[str,Any] | None:
    with _connection() as con:
        row=con.execute('SELECT payload FROM records WHERE kind=?',(kind,)).fetchone()
        return json.loads(row['payload']) if row else None
def save(kind:str,payload:dict[str,Any])->dict[str,Any]:
    with _connection() as con:
        con.execute('INSERT INTO records(kind,payload) VALUES(?,?) ON CONFLICT(kind) DO UPDATE SET payload=excluded.payload',(kind,json.dumps(payload)))
    return payload

def save_health_profile(user_id:str, baseline_walk_time:str, sensitivity_level:str)->None:
    from datetime import datetime, timezone
    with _connection() as con:
        con.execute('INSERT INTO health_guard_profiles(user_id,baseline_walk_time,sensitivity_level,created_at) VALUES(?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET baseline_walk_time=excluded.baseline_walk_time,sensitivity_level=excluded.sensitivity_level,created_at=excluded.created_at',(user_id,baseline_walk_time,sensitivity_level,datetime.now(timezone.utc).isoformat()))

def log_alert(user_id:str, risk_level:str, message:str, delivery_mode:str)->dict[str,Any]:
    from datetime import datetime, timezone
    created_at=datetime.now(timezone.utc).isoformat()
    with _connection() as con:
        con.execute('INSERT INTO alert_log(user_id,risk_level,message,delivery_mode,created_at) VALUES(?,?,?,?,?)',(user_id,risk_level,message,delivery_mode,created_at))
    return {'user_id':user_id,'risk_level':risk_level,'message':message,'delivery_mode':delivery_mode,'created_at':created_at}

def list_alerts(user_id:str)->list[dict[str,Any]]:
    with _connection() as con:
        rows=con.execute('SELECT user_id,risk_level,message,delivery_mode,created_at FROM alert_log WHERE user_id=? ORDER BY id DESC LIMIT 50',(user_id,)).fetchall()
        return [dict(row) for row in rows]
