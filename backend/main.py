"""
CodeMedic Standalone FastAPI Reference Service
----------------------------------------------
Mirrors the Express + Python AST + Isolated Sandbox architecture for standalone Python deployment.
In the unified AI Studio runtime, Express (server.ts) orchestrates backend/analyzer.py directly on port 3000.
"""

from typing import List, Optional
import json
import subprocess
import sys

try:
    from fastapi import FastAPI, HTTPException
    from pydantic import BaseModel, Field
except ImportError:
    FastAPI = None  # type: ignore


if FastAPI is not None:
    app = FastAPI(title="CodeMedic API", version="1.0.0")

    class AnalyzeRequest(BaseModel):
        code: str = Field(..., min_length=1, max_length=50000)
        language: str = "python"

    @app.get("/api/health")
    def health() -> dict:
        return {"status": "ok", "engine": "python-ast"}

    @app.post("/api/analyze")
    def analyze(req: AnalyzeRequest) -> dict:
        if req.language != "python":
            raise HTTPException(status_code=400, detail="Standalone Python analyzer supports python.")
        proc = subprocess.run(
            [sys.executable, "-I", "backend/analyzer.py"],
            input=json.dumps({"code": req.code}),
            text=True,
            capture_output=True,
            timeout=3,
        )
        if proc.returncode != 0:
            raise HTTPException(status_code=500, detail=proc.stderr)
        return json.loads(proc.stdout)
