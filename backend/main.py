"""
AEGIS v4 — FastAPI Backend
AI-powered exam integrity monitoring platform
"""

from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
import uvicorn
import json
from datetime import datetime

from routers import events, students, analytics, exam, auth
from services.connection_manager import ConnectionManager
from services.ai_engine import AIEngine
from models.database import init_db

app = FastAPI(
    title="AEGIS — AI Guardrail System",
    description="AI-powered exam integrity monitoring platform v4",
    version="4.0.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

manager   = ConnectionManager()
ai_engine = AIEngine()

app.state.manager   = manager
app.state.ai_engine = ai_engine

app.include_router(auth.router,      tags=["Auth"])
app.include_router(events.router,    tags=["Events"])
app.include_router(students.router,  tags=["Students"])
app.include_router(analytics.router, tags=["Analytics"])
app.include_router(exam.router,      tags=["Exam"])


@app.on_event("startup")
async def startup():
    await init_db()
    print("[AEGIS] Backend v4.0.0 started")


@app.get("/")
async def root():
    return {"system": "AEGIS", "version": "4.0.0", "status": "operational"}


@app.get("/health")
async def health():
    return {"status": "ok", "timestamp": datetime.utcnow().isoformat()}


@app.websocket("/ws/{client_id}")
async def websocket_endpoint(websocket: WebSocket, client_id: str):
    await manager.connect(websocket, client_id)
    try:
        while True:
            data = await websocket.receive_text()
            msg  = json.loads(data)

            if msg.get("type") == "NLP_QUERY":
                from services.nlp_query import NLPQueryEngine
                from models.database import get_all_students
                engine   = NLPQueryEngine()
                parsed   = engine.parse(msg.get("query", ""))
                stus     = await get_all_students()
                result   = engine.execute(parsed, stus)
                await websocket.send_json({"type": "NLP_RESULT", "result": result})

            elif msg.get("type") == "PING":
                await websocket.send_json({"type": "PONG", "ts": datetime.utcnow().isoformat()})

    except WebSocketDisconnect:
        manager.disconnect(client_id)
    except Exception as e:
        print(f"[WS Error] {client_id}: {e}")
        manager.disconnect(client_id)


if __name__ == "__main__":
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
