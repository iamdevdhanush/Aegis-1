"""AEGIS v4 — Students Router"""

from fastapi import APIRouter, HTTPException
from models.database import get_all_students, get_student, get_student_events

router = APIRouter()


@router.get("/students")
async def list_students():
    students = await get_all_students()
    return {"students": students, "count": len(students)}


@router.get("/student/session")
async def get_live_sessions():
    """Get all currently active student sessions"""
    students = await get_all_students()
    active = [s for s in students if s.get('is_active')]
    return {"sessions": active, "count": len(active)}


@router.get("/students/{student_id}")
async def get_student_detail(student_id: str):
    student = await get_student(student_id)
    if not student:
        raise HTTPException(404, f"Student {student_id} not found")
    return student


@router.get("/students/{student_id}/events")
async def get_student_event_log(student_id: str, limit: int = 100):
    student = await get_student(student_id)
    if not student:
        raise HTTPException(404, f"Student {student_id} not found")
    events = await get_student_events(student_id, limit)
    return {"student_id": student_id, "events": events, "count": len(events)}


@router.get("/students/{student_id}/screenshots")
async def get_student_screenshots(student_id: str):
    """Get all screenshot evidence for a student"""
    events = await get_student_events(student_id, 500)
    screenshots = [
        {
            "id": e["id"],
            "event_type": e["event_type"],
            "timestamp": e["timestamp"],
            "severity": e["severity"],
            "screenshot_b64": e.get("screenshot_b64")
        }
        for e in events
        if e.get("screenshot_b64")
    ]
    return {"screenshots": screenshots, "count": len(screenshots)}


@router.get("/student/report")
async def get_report_query(student_id: str):
    return await get_integrity_report(student_id)


@router.get("/students/{student_id}/report")
async def get_integrity_report(student_id: str):
    student = await get_student(student_id)
    if not student:
        raise HTTPException(404, f"Student {student_id} not found")

    events     = await get_student_events(student_id, 500)
    violations = [e for e in events if e['severity'] != 'INFO']

    breakdown = {}
    for v in violations:
        breakdown[v['event_type']] = breakdown.get(v['event_type'], 0) + 1

    timeline = [
        {"time": e['timestamp'], "event": e['event_type'], "severity": e['severity']}
        for e in violations[-50:]
    ]

    cheat_prob = student.get('cheat_prob', 0)
    risk_class = (
        "CRITICAL"   if cheat_prob >= 80 else
        "HIGH_RISK"  if cheat_prob >= 60 else
        "SUSPICIOUS" if cheat_prob >= 40 else
        "LOW_RISK"   if cheat_prob >= 20 else
        "CLEAN"
    )

    # Generate AI summary text
    summary_lines = []
    if breakdown.get('TAB_SWITCH', 0) >= 3:
        summary_lines.append(f"Student switched tabs {breakdown['TAB_SWITCH']} times during the exam.")
    if breakdown.get('FACE_NOT_DETECTED', 0) >= 2:
        summary_lines.append(f"Face was absent from camera on {breakdown['FACE_NOT_DETECTED']} occasions.")
    if breakdown.get('VOICE_DETECTED', 0):
        summary_lines.append("Sustained voice activity was detected.")
    if breakdown.get('MULTIPLE_FACE_DETECTED', 0):
        summary_lines.append("Multiple faces were detected, suggesting possible assistance.")
    if breakdown.get('COPY_ATTEMPT', 0):
        summary_lines.append("Copy/paste attempts were logged.")
    if not summary_lines:
        summary_lines.append("No significant violations detected during this session.")

    recommendation = (
        "Manual review strongly recommended." if cheat_prob >= 60
        else "Flag for spot check review." if cheat_prob >= 40
        else "No action required."
    )

    return {
        "student_id":           student_id,
        "exam_id":              student.get('exam_id'),
        "integrity_score":      student.get('integrity_score', 100),
        "cheating_probability": cheat_prob,
        "behavior_risk":        student.get('behavior_risk', 0),
        "risk_classification":  risk_class,
        "total_violations":     len(violations),
        "violation_breakdown":  breakdown,
        "session_timeline":     timeline,
        "summary":              " ".join(summary_lines),
        "recommendation":       recommendation,
        "generated_at":         __import__('datetime').datetime.utcnow().isoformat()
    }
