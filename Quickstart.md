# AEGIS v4 — AI Guardrail System
## Quickstart Guide

---

## Prerequisites

- Python 3.10+
- Node.js 18+
- Google Chrome

---

## 1. Backend Setup

```bash
cd AEGIS/backend
pip install -r requirements.txt
python main.py
```

Server starts at **http://localhost:8000**  
API docs at **http://localhost:8000/docs**

**Default admin credentials:** `admin` / `aegis2024`

---

## 2. Admin Portal Setup

```bash
cd AEGIS/admin-portal
npm install
npm run dev
```

Portal available at **http://localhost:3000**

Login with `admin` / `aegis2024`

---

## 3. Chrome Extension Setup

1. Open `chrome://extensions/`
2. Enable **Developer Mode** (top right)
3. Click **Load unpacked**
4. Select the `AEGIS/extension/` folder
5. Pin the AEGIS icon from the 🧩 toolbar

---

## 4. Running Your First Exam

### Step 1 — Create an Exam (Admin Portal)
1. Log in to the admin portal at http://localhost:3000
2. Go to **Exam Manager**
3. Click **+ New Exam**
4. Enter a title and duration
5. Note the auto-generated **Session Code** (e.g. `AB12CD`)

### Step 2 — Student Starts (Chrome Extension)
1. Student clicks the AEGIS extension icon
2. Enters their **Student ID**, **Exam ID**, and **Session Code**
3. Clicks **Validate & Start Exam**
4. Backend validates the session code
5. Monitoring begins — fullscreen enforced, camera/mic active

### Step 3 — Monitor (Admin Portal)
- **Dashboard**: Live feed of violations, student list, NLQ bar
- **Live Monitor**: Real-time grid of all active students
- **Reports**: Per-student integrity reports with evidence
- **Analytics**: Heatmaps, risk distribution, violation breakdown

---

## Architecture

```
AEGIS/
├── backend/           FastAPI + SQLite
│   ├── main.py        App entry + WebSocket
│   ├── routers/       auth, events, exam, students, analytics
│   ├── models/        database.py (SQLite via aiosqlite)
│   └── services/      ai_engine, connection_manager, nlp_query
│
├── admin-portal/      Next.js 14 + TypeScript + Tailwind
│   └── src/app/
│       ├── dashboard/ Live overview + WebSocket feed
│       ├── exams/     Exam creation + session codes
│       ├── live/      Real-time student monitoring grid
│       ├── reports/   Per-student integrity reports
│       └── analytics/ Heatmaps + risk distribution
│
└── extension/         Chrome Extension (Manifest V3)
    ├── background.js  Service worker — session, API, heartbeat
    ├── content.js     Page injection — monitors, overlay UI
    ├── popup.html/js  Extension popup with session auth
    └── manifest.json
```

---

## API Reference

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/auth/admin-login` | Admin authentication |
| POST | `/auth/validate-session` | Validate student session code |
| POST | `/exam/create` | Create exam with session code |
| GET  | `/exam/list` | List all exams |
| POST | `/exam/start-session` | Start student exam session |
| POST | `/exam/end-session` | End student exam session |
| POST | `/events` | Log monitoring event |
| POST | `/events/batch` | Log batch of events |
| POST | `/event/violation` | Log violation event |
| POST | `/event/screenshot` | Store screenshot evidence |
| POST | `/heartbeat` | Session heartbeat |
| GET  | `/students` | List all students |
| GET  | `/students/{id}/report` | Student integrity report |
| GET  | `/analytics/overview` | Platform overview stats |
| GET  | `/exam/live-sessions` | Active sessions |
| WS   | `/ws/{client_id}` | Live admin WebSocket stream |

---

## AI Scoring

**Credibility Score** starts at 100 and decreases on violations:

| Violation | Penalty |
|-----------|---------|
| Face Not Detected | −20 |
| Multiple Faces | −25 |
| Exit Fullscreen | −15 |
| Copy Attempt | −15 |
| Multiple Tabs | −20 |
| Screen Capture | −25 |
| DevTools Open | −20 |
| Tab Switch | −10 |
| Voice Detected | −10 |

**Auto-flagging**: Students are automatically flagged when `cheat_prob ≥ 60%` AND `violations ≥ 3`

---

## NLQ Examples (Admin Dashboard)

```
show high risk students
cheat probability above 60
who switched tabs more than 5 times
show suspicious students
worst students
```
