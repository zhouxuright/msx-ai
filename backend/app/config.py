"""Application settings and paths for MSX AI backend."""
from __future__ import annotations

import os
from pathlib import Path


def _load_dotenv(path: Path) -> None:
    """Tiny .env loader so the project has no extra dependency."""
    if not path.exists():
        return
    for raw in path.read_text(encoding="utf-8", errors="ignore").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        key = key.strip()
        value = value.strip().strip('"').strip("'")
        if key and key not in os.environ:
            os.environ[key] = value


BASE_DIR = Path(__file__).resolve().parent.parent
_load_dotenv(BASE_DIR / ".env")

CONTENT_DIR = BASE_DIR / "content"
MEDIA_DIR = BASE_DIR / "media"
ADS_DIR = MEDIA_DIR / "ads"
DATA_DIR = BASE_DIR / "data"
DB_PATH = Path(os.getenv("MSX_DB_PATH", str(DATA_DIR / "msx.db")))
FRONTEND_DIST = BASE_DIR.parent / "frontend" / "dist"

ADMIN_KEY = os.getenv("MSX_ADMIN_KEY", "msx-admin-2026")
NEWS_TTL_SECONDS = int(os.getenv("MSX_NEWS_TTL", "600"))
REPOS_TTL_SECONDS = int(os.getenv("MSX_REPO_TTL", "86400"))
MARKET_TTL_SECONDS = int(os.getenv("MSX_MARKET_TTL", "60"))
GITHUB_TOKEN = os.getenv("GITHUB_TOKEN", "").strip()

# ---------------------------------------------------------------------------
# Service ports
#   Frontend (Vite dev / preview): 5176
#   Backend  (FastAPI / Uvicorn):  8003
# Keep frontend/vite.config.ts and start scripts in sync with these defaults.
# ---------------------------------------------------------------------------
FRONTEND_PORT = int(os.getenv("MSX_FRONTEND_PORT", "5176"))
BACKEND_HOST = os.getenv("MSX_BACKEND_HOST", "127.0.0.1").strip() or "127.0.0.1"
BACKEND_PORT = int(os.getenv("MSX_BACKEND_PORT", "8003"))

# ---------------------------------------------------------------------------
# CORS
#   Local development origins are always allowed; production frontend origins
#   can be added with a comma-separated MSX_CORS_ORIGINS list.
#   The default regex additionally allows localhost / loopback / private-LAN
#   origins on any port (useful for testing from another device on the LAN).
#   Set MSX_CORS_ORIGIN_REGEX= (empty) in production to disable that regex.
# ---------------------------------------------------------------------------
CORS_METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"]
CORS_HEADERS = ["Accept", "Authorization", "Content-Type", "X-Admin-Key"]
CORS_MAX_AGE = int(os.getenv("MSX_CORS_MAX_AGE", "600"))


def _split_env_list(raw: str) -> list[str]:
    return [item.strip().rstrip("/") for item in raw.split(",") if item.strip()]


DEFAULT_CORS_ORIGINS = [
    f"http://localhost:{FRONTEND_PORT}",
    f"http://127.0.0.1:{FRONTEND_PORT}",
    f"http://localhost:{BACKEND_PORT}",
    f"http://127.0.0.1:{BACKEND_PORT}",
]
CORS_ORIGINS = list(
    dict.fromkeys(DEFAULT_CORS_ORIGINS + _split_env_list(os.getenv("MSX_CORS_ORIGINS", "")))
)

DEFAULT_CORS_ORIGIN_REGEX = (
    r"^https?://(localhost|127\.0\.0\.1|"
    r"10\.\d{1,3}\.\d{1,3}\.\d{1,3}|"
    r"192\.168\.\d{1,3}\.\d{1,3}|"
    r"172\.(?:1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})"
    r"(:\d+)?$"
)
_raw_cors_regex = os.getenv("MSX_CORS_ORIGIN_REGEX")
CORS_ORIGIN_REGEX: str | None = (
    _raw_cors_regex.strip() if _raw_cors_regex is not None else DEFAULT_CORS_ORIGIN_REGEX
)
if not CORS_ORIGIN_REGEX:
    CORS_ORIGIN_REGEX = None

USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/131.0 Safari/537.36 MSX-AI-Aggregator/1.0"
)

for _directory in (CONTENT_DIR, MEDIA_DIR, ADS_DIR, DATA_DIR):
    _directory.mkdir(parents=True, exist_ok=True)
