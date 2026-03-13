# ◈ AEGIS v4 — AI Guardrail System

> AI-powered exam integrity platform: Chrome Extension + FastAPI backend + Next.js Admin Portal

---

## What's New in v4

| Feature | v3 | v4 |
|---------|----|----|
| Session code validation | ✗ | ✅ Students must enter session code |
| Admin authentication | ✗ | ✅ Login page with JWT-style tokens |
| Exam creation with codes | ✗ | ✅ Auto-generated 6-char session codes |
| Screenshot evidence storage | ✗ | ✅ Base64 evidence in DB |
| Next.js admin portal | ✗ | ✅ Full 5-page TypeScript portal |
| Auto-flagging | ✗ | ✅ cheat_prob ≥ 60 AND violations ≥ 3 |
| Named violation endpoints | ✗ | ✅ /event/violation, /event/screenshot |
| Live monitoring grid | ✗ | ✅ Card grid with risk badges |
| AI report summaries | ✗ | ✅ Narrative text generation |
| Heartbeat type safety | ✗ | ✅ Pydantic model (no crash) |

---

## Stack

**Backend**: FastAPI · SQLite (aiosqlite) · WebSockets · Python 3.10+

**Admin Portal**: Next.js 14 · TypeScript · TailwindCSS · Chart.js

**Extension**: Chrome MV3 · Spatial NMS face detection · Web Audio API

---

See `Quickstart.md` for setup instructions.
