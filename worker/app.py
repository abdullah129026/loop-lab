"""FastAPI entry: health, root, and the tick the cron pinger calls.

POST /tick claims and processes one queued iteration or run. It is a
sync endpoint, so FastAPI runs it in a threadpool and /health stays
responsive while a run grinds. Auth is the WORKER_SECRET bearer, never
the LLM key and never the service role key.
"""

import hmac

from fastapi import FastAPI, Header, HTTPException

from . import config, loop
from .db import Supabase

app = FastAPI(title="loop-lab worker")
cfg = config.from_env()


@app.get("/")
def root():
    return {"service": "loop-lab-worker", "status": "ok"}


@app.get("/health")
def health():
    return {
        "status": "ok" if cfg.db_configured else "degraded",
        "db_configured": cfg.db_configured,
        "llm_stub": cfg.use_stub("solver"),
        "model": cfg.solver.model,
        "sandbox": cfg.sandbox_backend(),
    }


@app.post("/tick")
def tick(authorization: str = Header(default="")):
    if not cfg.worker_secret:
        raise HTTPException(status_code=503, detail="WORKER_SECRET not set")
    token = authorization.removeprefix("Bearer ").strip()
    if not hmac.compare_digest(token, cfg.worker_secret):
        raise HTTPException(status_code=401, detail="bad worker secret")
    if not cfg.db_configured:
        raise HTTPException(status_code=503, detail="supabase not configured")
    return loop.tick(Supabase(cfg), cfg)
