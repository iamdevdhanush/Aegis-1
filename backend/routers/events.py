"""AEGIS v4 — Events Router"""

from fastapi import APIRouter, Request, HTTPException
from pydantic import BaseModel
from typing import Optional, Dict, Any, List
from datetime import datetime
import uuid

from models.database import insert_event, update_student_scores, get_student, upsert_student
from services.ai_engine import AIEngine

router = APIRouter()


class EventPayload(BaseModel):
    student_id: str
    exam_id:    str
    event_type: str
    timestamp:  Optional[str]  = None
    duration:   Optional[float] = 0
    metadata:   Optional[Dict[str, Any]] = {}
    screenshot_b64: Optional[str] = None


class BatchPayload(BaseModel):
    events: List[EventPayload]


class HeartbeatPayload(BaseModel):
    studentId:           str
    examId:              Optional[str] = None
    integrityScore:      Optional[float] = 100
    cheatingProbability: Optional[float] = 0
    behaviorRiskScore:   Optional[float] = 0
    violations:          Optional[int] = 0
    counters:            Optional[Dict[str, Any]] = {}
    ts:                  Optional[str] = None


class ScreenshotPayload(BaseModel):
    student_id:    str
    exam_id:       str
    event_type:    str
    screenshot_b64: str
    timestamp:     Optional[str] = None
    metadata:      Optional[Dict[str, Any]] = {}


SEVERITY_HIGH   = {
    'MULTIPLE_TABS', 'MULTIPLE_FACE_DETECTED', 'COPY_ATTEMPT', 'PAGE_REFRESH',
    'CAMERA_DISABLED', 'EXIT_FULLSCREEN', 'FACE_NOT_DETECTED',
    'SCREEN_CAPTURE_ATTEMPT', 'DEVTOOLS_OPEN', 'OVERLAY_EXTENSION_DETECTED'
}
SEVERITY_MEDIUM = {
    'TAB_SWITCH', 'WINDOW_BLUR', 'VOICE_DETECTED', 'KEYBOARD_SHORTCUT',
    'PASTE_ATTEMPT', 'BEHAVIOR_ANOMALY', 'IDLE', 'WINDOW_RESIZE', 'MIC_DISABLED'
}


def classify_severity(event_type: str) -> str:
    if event_type in SEVERITY_HIGH:   return 'HIGH'
    if event_type in SEVERITY_MEDIUM: return 'MEDIUM'
    if event_type in {'EXAM_STARTED', 'EXAM_ENDED', 'CAMERA_STARTED', 'MIC_STARTED'}: return 'INFO'
    return 'LOW'


@router.post("/events")
async def receive_event(payload: EventPayload, request: Request):
    manager   = request.app.state.manager
    ai_engine = request.app.state.ai_engine

    severity = classify_severity(payload.event_type)
    event_id = f"EVT-{uuid.uuid4().hex[:8].upper()}"
    ts       = payload.timestamp or datetime.utcnow().isoformat()

    event_doc = {
        "id":             event_id,
        "student_id":     payload.student_id,
        "exam_id":        payload.exam_id,
        "event_type":     payload.event_type,
        "severity":       severity,
        "timestamp":      ts,
        "duration":       payload.duration,
        "metadata":       payload.metadata or {},
        "screenshot_b64": payload.screenshot_b64
    }

    await insert_event(event_doc)

    # Update AI scores on violations
    student = await get_student(payload.student_id)
    if student and severity != 'INFO':
        scores = ai_engine.compute_scores(student)
        await update_student_scores(
            payload.student_id,
            scores['integrity_score'],
            student.get('violations', 0) + 1,
            scores['risk_level'],
            scores['cheating_probability'],
            scores['behavior_risk_score']
        )
        student = await get_student(payload.student_id)

    # Broadcast to admin dashboard
    broadcast_doc = {k: v for k, v in event_doc.items() if k != 'screenshot_b64'}
    await manager.broadcast({
        "type":    "NEW_EVENT",
        "event":   broadcast_doc,
        "student": student
    })

    return {"ok": True, "id": event_id, "severity": severity}


@router.post("/events/batch")
async def receive_batch(payload: BatchPayload, request: Request):
    manager   = request.app.state.manager
    ai_engine = request.app.state.ai_engine
    results   = []

    for ev in payload.events:
        severity = classify_severity(ev.event_type)
        doc = {
            "id":         f"EVT-{uuid.uuid4().hex[:8].upper()}",
            "student_id": ev.student_id,
            "exam_id":    ev.exam_id,
            "event_type": ev.event_type,
            "severity":   severity,
            "timestamp":  ev.timestamp or datetime.utcnow().isoformat(),
            "duration":   ev.duration,
            "metadata":   ev.metadata or {},
            "screenshot_b64": ev.screenshot_b64
        }
        await insert_event(doc)
        results.append(doc['id'])

    await manager.broadcast({"type": "BATCH_EVENTS", "count": len(results)})
    return {"ok": True, "processed": len(results), "ids": results}


@router.post("/event/violation")
async def violation_event(payload: EventPayload, request: Request):
    """Alias for /events — named endpoint for violation logging"""
    return await receive_event(payload, request)


@router.post("/event/screenshot")
async def screenshot_event(payload: ScreenshotPayload, request: Request):
    """Dedicated screenshot evidence endpoint"""
    manager = request.app.state.manager
    event_id = f"EVT-SS-{uuid.uuid4().hex[:8].upper()}"
    severity = classify_severity(payload.event_type)

    doc = {
        "id":             event_id,
        "student_id":     payload.student_id,
        "exam_id":        payload.exam_id,
        "event_type":     payload.event_type,
        "severity":       severity,
        "timestamp":      payload.timestamp or datetime.utcnow().isoformat(),
        "duration":       0,
        "metadata":       payload.metadata or {},
        "screenshot_b64": payload.screenshot_b64
    }
    await insert_event(doc)
    await manager.broadcast({
        "type": "SCREENSHOT_CAPTURED",
        "event_id": event_id,
        "student_id": payload.student_id,
        "event_type": payload.event_type
    })
    return {"ok": True, "id": event_id}


@router.post("/event/audio")
async def audio_event(payload: EventPayload, request: Request):
    """Audio/voice activity event"""
    return await receive_event(payload, request)


@router.post("/event/gaze")
async def gaze_event(payload: EventPayload, request: Request):
    """Gaze tracking event"""
    return await receive_event(payload, request)


@router.post("/heartbeat")
async def heartbeat(payload: HeartbeatPayload, request: Request):
    manager = request.app.state.manager

    student = await get_student(payload.studentId)
    if student:
        await update_student_scores(
            payload.studentId,
            payload.integrityScore or student['integrity_score'],
            payload.violations or student.get('violations', 0),
            student.get('risk_level', 'SAFE'),
            payload.cheatingProbability or student['cheat_prob'],
            payload.behaviorRiskScore or student.get('behavior_risk', 0)
        )
        await manager.broadcast({
            "type":      "HEARTBEAT",
            "studentId": payload.studentId,
            "score":     payload.integrityScore,
            "cheatProb": payload.cheatingProbability,
            "ts":        payload.ts
        })

    return {"ok": True}
