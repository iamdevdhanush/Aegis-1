"""AEGIS v4 — Analytics Router"""

from fastapi import APIRouter, Request
from models.database import get_analytics_overview, get_all_students, get_student_events

router = APIRouter()


@router.get("/analytics/overview")
async def analytics_overview():
    return await get_analytics_overview()


@router.get("/analytics/risk-distribution")
async def risk_distribution():
    students = await get_all_students()
    dist = {"SAFE": 0, "LOW_RISK": 0, "SUSPICIOUS": 0, "HIGH_RISK": 0}
    for s in students:
        level = s.get('risk_level', 'SAFE')
        dist[level] = dist.get(level, 0) + 1
    return dist


@router.get("/analytics/violation-heatmap")
async def violation_heatmap():
    students  = await get_all_students()
    hourly    = {str(h).zfill(2): 0 for h in range(24)}
    for s in students:
        events = await get_student_events(s['student_id'], 200)
        for e in events:
            if e.get('severity') != 'INFO':
                try:
                    from datetime import datetime
                    dt   = datetime.fromisoformat(e['timestamp'].replace('Z', ''))
                    hour = str(dt.hour).zfill(2)
                    hourly[hour] = hourly.get(hour, 0) + 1
                except Exception:
                    pass
    return hourly


@router.get("/exam/live-sessions")
async def live_sessions():
    """Active exam sessions for admin monitoring"""
    students = await get_all_students()
    active   = [s for s in students if s.get('is_active')]
    return {
        "active_count": len(active),
        "sessions": active
    }


@router.get("/exam/analytics")
async def exam_analytics():
    overview = await get_analytics_overview()
    dist = {"SAFE": 0, "LOW_RISK": 0, "SUSPICIOUS": 0, "HIGH_RISK": 0}
    students = await get_all_students()
    for s in students:
        level = s.get('risk_level', 'SAFE')
        dist[level] = dist.get(level, 0) + 1

    # Auto-flag criteria: cheat_prob >= 60 AND violations >= 3
    flagged = [
        s for s in students
        if s.get('cheat_prob', 0) >= 60 and s.get('violations', 0) >= 3
    ]

    return {
        **overview,
        "risk_distribution": dist,
        "flagged_students": [s["student_id"] for s in flagged],
        "flagged_count": len(flagged)
    }
