"""
AEGIS v4 — Database Models (SQLite via aiosqlite)
"""

import aiosqlite
import json
import uuid
from datetime import datetime
from typing import Optional, List, Dict, Any

DB_PATH = "aegis.db"

CREATE_SCHEMA = """
CREATE TABLE IF NOT EXISTS admins (
    admin_id    TEXT PRIMARY KEY,
    username    TEXT UNIQUE NOT NULL,
    password    TEXT NOT NULL,
    created_at  TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS exams (
    exam_id         TEXT PRIMARY KEY,
    title           TEXT NOT NULL,
    session_code    TEXT UNIQUE NOT NULL,
    created_by      TEXT,
    status          TEXT DEFAULT 'active',
    scheduled_at    TEXT,
    duration_mins   INTEGER DEFAULT 60,
    created_at      TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS students (
    student_id      TEXT PRIMARY KEY,
    exam_id         TEXT,
    session_code    TEXT,
    name            TEXT,
    integrity_score REAL DEFAULT 100,
    violations      INTEGER DEFAULT 0,
    risk_level      TEXT DEFAULT 'SAFE',
    cheat_prob      REAL DEFAULT 0,
    behavior_risk   REAL DEFAULT 0,
    is_active       INTEGER DEFAULT 0,
    start_time      TEXT,
    end_time        TEXT,
    last_seen       TEXT,
    created_at      TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS events (
    id              TEXT PRIMARY KEY,
    student_id      TEXT,
    exam_id         TEXT,
    event_type      TEXT,
    severity        TEXT DEFAULT 'INFO',
    timestamp       TEXT,
    duration        REAL DEFAULT 0,
    metadata        TEXT DEFAULT '{}',
    screenshot_b64  TEXT,
    created_at      TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (student_id) REFERENCES students(student_id)
);

CREATE TABLE IF NOT EXISTS exam_sessions (
    session_id      TEXT PRIMARY KEY,
    student_id      TEXT,
    exam_id         TEXT,
    start_time      TEXT,
    end_time        TEXT,
    final_score     REAL,
    total_violations INTEGER,
    cheat_prob      REAL,
    duration_ms     REAL,
    status          TEXT DEFAULT 'active'
);

CREATE INDEX IF NOT EXISTS idx_events_student  ON events(student_id);
CREATE INDEX IF NOT EXISTS idx_events_type     ON events(event_type);
CREATE INDEX IF NOT EXISTS idx_events_ts       ON events(timestamp);
CREATE INDEX IF NOT EXISTS idx_students_exam   ON students(exam_id);
"""


async def init_db():
    async with aiosqlite.connect(DB_PATH) as db:
        for stmt in CREATE_SCHEMA.strip().split(';'):
            stmt = stmt.strip()
            if stmt:
                await db.execute(stmt)
        # Seed default admin if not exists
        cur = await db.execute("SELECT COUNT(*) FROM admins")
        row = await cur.fetchone()
        if row[0] == 0:
            await db.execute(
                "INSERT INTO admins (admin_id, username, password) VALUES (?,?,?)",
                (str(uuid.uuid4()), "admin", "aegis2024")
            )
        await db.commit()
    print("[AEGIS DB] Initialised")


# ─── Admin ───────────────────────────────────────────────────────────────────
async def get_admin_by_credentials(username: str, password: str) -> Optional[Dict]:
    async with aiosqlite.connect(DB_PATH) as db:
        db.row_factory = aiosqlite.Row
        cur = await db.execute(
            "SELECT * FROM admins WHERE username=? AND password=?",
            (username, password)
        )
        row = await cur.fetchone()
        return dict(row) if row else None


# ─── Exam ────────────────────────────────────────────────────────────────────
async def create_exam(title: str, session_code: str, created_by: str,
                      duration_mins: int = 60, scheduled_at: str = None) -> Dict:
    exam_id = f"EXM-{uuid.uuid4().hex[:8].upper()}"
    now = datetime.utcnow().isoformat()
    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute(
            """INSERT INTO exams (exam_id, title, session_code, created_by, duration_mins, scheduled_at, created_at)
               VALUES (?,?,?,?,?,?,?)""",
            (exam_id, title, session_code, created_by, duration_mins, scheduled_at, now)
        )
        await db.commit()
    return await get_exam(exam_id)


async def get_exam(exam_id: str) -> Optional[Dict]:
    async with aiosqlite.connect(DB_PATH) as db:
        db.row_factory = aiosqlite.Row
        cur = await db.execute("SELECT * FROM exams WHERE exam_id=?", (exam_id,))
        row = await cur.fetchone()
        return dict(row) if row else None


async def get_exam_by_session_code(session_code: str) -> Optional[Dict]:
    async with aiosqlite.connect(DB_PATH) as db:
        db.row_factory = aiosqlite.Row
        cur = await db.execute("SELECT * FROM exams WHERE session_code=? AND status='active'", (session_code,))
        row = await cur.fetchone()
        return dict(row) if row else None


async def get_all_exams() -> List[Dict]:
    async with aiosqlite.connect(DB_PATH) as db:
        db.row_factory = aiosqlite.Row
        cur = await db.execute("SELECT * FROM exams ORDER BY created_at DESC")
        rows = await cur.fetchall()
        return [dict(r) for r in rows]


async def update_exam_status(exam_id: str, status: str):
    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute("UPDATE exams SET status=? WHERE exam_id=?", (status, exam_id))
        await db.commit()


# ─── Student ─────────────────────────────────────────────────────────────────
async def upsert_student(student_id: str, exam_id: str, session_code: str = None, name: str = None) -> Dict:
    async with aiosqlite.connect(DB_PATH) as db:
        db.row_factory = aiosqlite.Row
        existing = await db.execute("SELECT * FROM students WHERE student_id=?", (student_id,))
        row = await existing.fetchone()
        now = datetime.utcnow().isoformat()
        if row:
            await db.execute(
                "UPDATE students SET exam_id=?, is_active=1, last_seen=?, start_time=? WHERE student_id=?",
                (exam_id, now, now, student_id)
            )
        else:
            await db.execute(
                """INSERT INTO students (student_id, exam_id, session_code, name, is_active, start_time, last_seen)
                   VALUES (?,?,?,?,1,?,?)""",
                (student_id, exam_id, session_code, name or student_id, now, now)
            )
        await db.commit()
    return await get_student(student_id)


async def get_student(student_id: str) -> Optional[Dict]:
    async with aiosqlite.connect(DB_PATH) as db:
        db.row_factory = aiosqlite.Row
        cur = await db.execute("SELECT * FROM students WHERE student_id=?", (student_id,))
        row = await cur.fetchone()
        return dict(row) if row else None


async def get_all_students() -> List[Dict]:
    async with aiosqlite.connect(DB_PATH) as db:
        db.row_factory = aiosqlite.Row
        cur = await db.execute("SELECT * FROM students ORDER BY last_seen DESC")
        rows = await cur.fetchall()
        return [dict(r) for r in rows]


async def get_students_by_exam(exam_id: str) -> List[Dict]:
    async with aiosqlite.connect(DB_PATH) as db:
        db.row_factory = aiosqlite.Row
        cur = await db.execute("SELECT * FROM students WHERE exam_id=? ORDER BY last_seen DESC", (exam_id,))
        rows = await cur.fetchall()
        return [dict(r) for r in rows]


async def update_student_scores(student_id: str, score: float, violations: int,
                                risk_level: str, cheat_prob: float, behavior_risk: float):
    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute(
            """UPDATE students SET integrity_score=?, violations=?, risk_level=?,
               cheat_prob=?, behavior_risk=?, last_seen=? WHERE student_id=?""",
            (score, violations, risk_level, cheat_prob, behavior_risk,
             datetime.utcnow().isoformat(), student_id)
        )
        await db.commit()


async def deactivate_student(student_id: str):
    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute(
            "UPDATE students SET is_active=0, end_time=? WHERE student_id=?",
            (datetime.utcnow().isoformat(), student_id)
        )
        await db.commit()


# ─── Events ──────────────────────────────────────────────────────────────────
async def insert_event(event: Dict) -> Dict:
    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute(
            """INSERT INTO events (id, student_id, exam_id, event_type, severity,
               timestamp, duration, metadata, screenshot_b64)
               VALUES (?,?,?,?,?,?,?,?,?)""",
            (
                event.get('id', f"EVT-{uuid.uuid4().hex[:8].upper()}"),
                event['student_id'],
                event.get('exam_id', ''),
                event['event_type'],
                event.get('severity', 'INFO'),
                event.get('timestamp', datetime.utcnow().isoformat()),
                event.get('duration', 0),
                json.dumps(event.get('metadata', {})),
                event.get('screenshot_b64')
            )
        )
        await db.commit()
    return event


async def get_student_events(student_id: str, limit: int = 200) -> List[Dict]:
    async with aiosqlite.connect(DB_PATH) as db:
        db.row_factory = aiosqlite.Row
        cur = await db.execute(
            "SELECT * FROM events WHERE student_id=? ORDER BY timestamp DESC LIMIT ?",
            (student_id, limit)
        )
        rows = await cur.fetchall()
        result = []
        for r in rows:
            d = dict(r)
            d['metadata'] = json.loads(d.get('metadata', '{}') or '{}')
            result.append(d)
        return result


async def get_events_filtered(filters: Dict) -> List[Dict]:
    conditions, params = [], []
    if filters.get('event_type'):
        conditions.append("event_type = ?")
        params.append(filters['event_type'])
    if filters.get('severity'):
        conditions.append("severity = ?")
        params.append(filters['severity'])
    if filters.get('student_id'):
        conditions.append("student_id = ?")
        params.append(filters['student_id'])
    where = ("WHERE " + " AND ".join(conditions)) if conditions else ""
    async with aiosqlite.connect(DB_PATH) as db:
        db.row_factory = aiosqlite.Row
        cur = await db.execute(
            f"SELECT * FROM events {where} ORDER BY timestamp DESC LIMIT 500", params
        )
        rows = await cur.fetchall()
        return [dict(r) for r in rows]


async def get_analytics_overview() -> Dict:
    async with aiosqlite.connect(DB_PATH) as db:
        db.row_factory = aiosqlite.Row

        cur = await db.execute("SELECT COUNT(*) as c FROM students")
        total_students = (await cur.fetchone())['c']

        cur = await db.execute("SELECT COUNT(*) as c FROM students WHERE is_active=1")
        active_students = (await cur.fetchone())['c']

        cur = await db.execute("SELECT COUNT(*) as c FROM students WHERE risk_level IN ('HIGH_RISK','SUSPICIOUS')")
        high_risk = (await cur.fetchone())['c']

        cur = await db.execute("SELECT COUNT(*) as c FROM events WHERE severity != 'INFO'")
        total_violations = (await cur.fetchone())['c']

        cur = await db.execute(
            """SELECT event_type, COUNT(*) as cnt FROM events
               WHERE severity != 'INFO' GROUP BY event_type ORDER BY cnt DESC LIMIT 10"""
        )
        breakdown = {r['event_type']: r['cnt'] for r in await cur.fetchall()}

        cur = await db.execute("SELECT AVG(cheat_prob) as avg FROM students WHERE is_active=1")
        avg_cheat = (await cur.fetchone())['avg'] or 0

        cur = await db.execute("SELECT COUNT(*) as c FROM exams WHERE status='active'")
        active_exams = (await cur.fetchone())['c']

        return {
            "total_students":     total_students,
            "active_students":    active_students,
            "high_risk_count":    high_risk,
            "total_violations":   total_violations,
            "avg_cheat_prob":     round(avg_cheat, 1),
            "violation_breakdown": breakdown,
            "active_exams":       active_exams
        }
