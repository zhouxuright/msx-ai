"""Central backend entry point.

Default: http://127.0.0.1:8003 (override with MSX_BACKEND_HOST / MSX_BACKEND_PORT).
Usage:
    python run.py            # production-style start
    python run.py --reload   # development auto-reload
"""
from __future__ import annotations

import sys

import uvicorn

from app.config import BACKEND_HOST, BACKEND_PORT

if __name__ == "__main__":
    reload_enabled = "--reload" in sys.argv
    uvicorn.run(
        "app.main:app",
        host=BACKEND_HOST,
        port=BACKEND_PORT,
        reload=reload_enabled,
        log_level="info",
    )
