"""AEGIS v4 — Exam Router"""

from fastapi import APIRouter, Request, HTTPException
from pydantic import BaseModel
from typing import Optional
from datetime import datetime
import random
import string

from models.database import (
    upsert_student, deactivate_student, insert_event,
    create_exam, get_all_exams, get_exam, update_exam_status,
    get_students_by_exam
)

router = APIRouter()


def generate_session_code(length: int = 6) -> str:
    return ''.join(random.choices(string.ascii_uppercase + string.digits, k=length))


class ExamCreate(BaseModel):
    title: str
    duration_mins: Optional[int] = 60
    scheduled_at: Optional[str] = None
    created_by: Optional[str] = "admin"


class ExamStart(BaseModel):
    student_id: str
    exam_id: str
    session_code: Optional[str] = None
    student_name: Optional[str] = None
    timestamp: Optional[str] = None


class ExamEnd(BaseModel):
    student_id: str
    exam_id: str
    final_score: Optional[float] = 100
    total_violations: Optional[int] = 0
    cheating_probability: Optional[float] = 0
    duration_ms: Optional[float] = 0


@router.post("/exam/create")
async def exam_create(payload: ExamCreate, request: Request):
    """Create a new exam with auto-generated session code"""
    session_code = generate_session_code()
    exam = await create_exam(
        title=payload.title,
        session_code=session_code,
        created_by=payload.created_by,
        duration_mins=payload.duration_mins,
        scheduled_at=payload.scheduled_at
    )
    return {"ok": True, "exam": exam}


@router.get("/exam/list")
async def exam_list():
    exams = await get_all_exams()
    # Annotate with student counts
    result = []
    for e in exams:
        students = await get_students_by_exam(e["exam_id"])
        result.append({
            **e,
            "student_count": len(students),
            "active_students": sum(1 for s in students if s["is_active"])
        })
    return {"exams": result, "count": len(result)}


@router.get("/exam/{exam_id}")
async def exam_detail(exam_id: str):
    exam = await get_exam(exam_id)
    if not exam:
        raise HTTPException(404, f"Exam {exam_id} not found")
    students = await get_students_by_exam(exam_id)
    return {"exam": exam, "students": students}


@router.post("/exam/start-session")
async def exam_start(payload: ExamStart, request: Request):
    manager = request.app.state.manager
    student = await upsert_student(
        payload.student_id,
        payload.exam_id,
        payload.session_code,
        payload.student_name
    )

    await insert_event({
        "id": f"EVT-START-{payload.student_id}",
        "student_id": payload.student_id,
        "exam_id": payload.exam_id,
        "event_type": "EXAM_STARTED",
        "severity": "INFO",
        "timestamp": payload.timestamp or datetime.utcnow().isoformat(),
        "metadata": {"session_code": payload.session_code}
    })

    await manager.broadcast({
        "type": "STUDENT_JOINED",
        "student": student,
        "timestamp": datetime.utcnow().isoformat()
    })

    return {"ok": True, "student": student}


# Keep legacy endpoint alias
@router.post("/exam/start")
async def exam_start_legacy(payload: ExamStart, request: Request):
    return await exam_start(payload, request)


@router.post("/exam/end-session")
async def exam_end(payload: ExamEnd, request: Request):
    manager = request.app.state.manager

    await insert_event({
        "id": f"EVT-END-{payload.student_id}",
        "student_id": payload.student_id,
        "exam_id": payload.exam_id,
        "event_type": "EXAM_ENDED",
        "severity": "INFO",
        "timestamp": datetime.utcnow().isoformat(),
        "metadata": {
            "final_score": payload.final_score,
            "total_violations": payload.total_violations,
            "cheating_probability": payload.cheating_probability,
            "duration_ms": payload.duration_ms
        }
    })

    await deactivate_student(payload.student_id)

    await manager.broadcast({
        "type": "STUDENT_LEFT",
        "student_id": payload.student_id,
        "final_score": payload.final_score,
        "cheat_prob": payload.cheating_probability
    })

    return {"ok": True}


# Keep legacy
@router.post("/exam/end")
async def exam_end_legacy(payload: ExamEnd, request: Request):
    return await exam_end(payload, request)


@router.patch("/exam/{exam_id}/status")
async def update_status(exam_id: str, status: str):
    await update_exam_status(exam_id, status)
    return {"ok": True}
