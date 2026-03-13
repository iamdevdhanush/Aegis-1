"""AEGIS v4 — Auth Router"""

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from datetime import datetime
import uuid

from models.database import get_admin_by_credentials, get_exam_by_session_code

router = APIRouter()


class AdminLogin(BaseModel):
    username: str
    password: str


class ValidateSession(BaseModel):
    exam_id: str
    session_code: str
    student_id: str


@router.post("/auth/admin-login")
async def admin_login(payload: AdminLogin):
    admin = await get_admin_by_credentials(payload.username, payload.password)
    if not admin:
        raise HTTPException(401, "Invalid credentials")
    token = f"AEGIS-{uuid.uuid4().hex}"
    return {
        "ok": True,
        "token": token,
        "admin": {"username": admin["username"], "admin_id": admin["admin_id"]}
    }


@router.post("/auth/validate-session")
async def validate_session(payload: ValidateSession):
    """Validate exam session code before extension starts monitoring"""
    exam = await get_exam_by_session_code(payload.session_code)
    if not exam:
        raise HTTPException(404, "Invalid session code or exam not found")
    if exam["exam_id"] != payload.exam_id and payload.exam_id:
        raise HTTPException(400, "Exam ID does not match session code")
    token = f"STU-{uuid.uuid4().hex[:16]}"
    return {
        "ok": True,
        "token": token,
        "exam": {
            "exam_id": exam["exam_id"],
            "title": exam["title"],
            "duration_mins": exam["duration_mins"]
        }
    }
