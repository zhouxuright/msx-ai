"""MSX AI — FastAPI backend: real data aggregation + content APIs + admin config."""
from __future__ import annotations

import asyncio
import hmac
import os
import secrets
import time
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from fastapi import Depends, FastAPI, File, Form, Header, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from .config import (
    ADMIN_KEY,
    ADS_DIR,
    BACKEND_HOST,
    BACKEND_PORT,
    CORS_HEADERS,
    CORS_MAX_AGE,
    CORS_METHODS,
    CORS_ORIGIN_REGEX,
    CORS_ORIGINS,
    FRONTEND_DIST,
    FRONTEND_PORT,
    MEDIA_DIR,
    NEWS_TTL_SECONDS,
    REPOS_TTL_SECONDS,
)
from .content import (
    category_map,
    get_apps_by_category,
    get_category,
    get_featured_apps,
    list_media_files,
    load_ad_config,
    load_apps,
    load_categories,
    load_site_config,
    save_admin_config,
)
from .database import db, init_db, utc_now_iso
from .services.market import get_market_indices
from .services.news import (
    FEEDS,
    HN_SOURCE,
    count_news_by_category,
    ensure_news_fresh,
    fetch_all_news,
    get_news,
    get_ticker,
    last_success,
    news_count,
    source_status,
)
from .services.repos import (
    count_repos_by_category,
    fetch_category_repos,
    get_repos,
    refresh_all_repos,
)

_background_tasks: list[asyncio.Task[Any]] = []


async def _periodic_refresh() -> None:
    """Keep news fresh while the server is running (no fake data, only live refreshes)."""
    while True:
        try:
            await asyncio.sleep(NEWS_TTL_SECONDS)
            await ensure_news_fresh()
            if int(time.time()) % (6 * 3600) < NEWS_TTL_SECONDS + 5:
                await refresh_all_repos()
        except asyncio.CancelledError:
            raise
        except Exception:
            await asyncio.sleep(30)


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    warm = asyncio.create_task(ensure_news_fresh())
    warm_repos = asyncio.create_task(refresh_all_repos())
    loop = asyncio.create_task(_periodic_refresh())
    _background_tasks.extend([warm, warm_repos, loop])
    try:
        yield
    finally:
        for task in _background_tasks:
            task.cancel()
        await asyncio.gather(*_background_tasks, return_exceptions=True)
        _background_tasks.clear()


app = FastAPI(
    title="美善祥 AI · MSX AI API",
    description="真实数据驱动的 AI 应用聚合平台后端：实时资讯、GitHub 开源项目、市场行情、应用目录与内容维护。",
    version="1.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_origin_regex=CORS_ORIGIN_REGEX,
    allow_credentials=True,
    allow_methods=CORS_METHODS,
    allow_headers=CORS_HEADERS,
    expose_headers=["Content-Length", "Content-Type"],
    max_age=CORS_MAX_AGE,
)


@app.middleware("http")
async def no_cache_api(request, call_next):
    response = await call_next(request)
    if request.url.path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-store"
    return response


# ---------------------------------------------------------------------------
# Pydantic models
# ---------------------------------------------------------------------------

class ContactIn(BaseModel):
    name: str = Field(min_length=2, max_length=40)
    contact: str = Field(min_length=5, max_length=100)
    project_type: str = Field(min_length=1, max_length=40)
    budget: str = Field(default="", max_length=40)
    message: str = Field(min_length=10, max_length=1200)


class AdminConfigIn(BaseModel):
    ad: dict[str, Any]
    blank_slots: list[dict[str, Any]]


# ---------------------------------------------------------------------------
# Health & overview
# ---------------------------------------------------------------------------

@app.get("/api/health")
async def health() -> dict[str, Any]:
    with db() as conn:
        counts = {
            "news": conn.execute("SELECT COUNT(*) AS c FROM news").fetchone()["c"],
            "repos": conn.execute("SELECT COUNT(*) AS c FROM repos").fetchone()["c"],
            "contacts": conn.execute("SELECT COUNT(*) AS c FROM contacts").fetchone()["c"],
        }
    return {
        "status": "ok",
        "service": "msx-ai-api",
        "version": "1.1.0",
        "time": utc_now_iso(),
        "database": "sqlite",
        "counts": counts,
        "server": {"host": BACKEND_HOST, "port": BACKEND_PORT},
        "frontend": {"port": FRONTEND_PORT},
        "cors": {
            "allow_origins": CORS_ORIGINS,
            "allow_origin_regex": CORS_ORIGIN_REGEX,
            "allow_credentials": True,
            "allow_methods": CORS_METHODS,
            "allow_headers": CORS_HEADERS,
            "expose_headers": ["Content-Length", "Content-Type"],
            "max_age": CORS_MAX_AGE,
        },
    }


@app.get("/api/overview")
async def overview() -> dict[str, Any]:
    statuses = source_status()
    online = sum(1 for s in statuses if s["status"] == "ok")
    total_sources = len(FEEDS) + 1
    with db() as conn:
        repo_total = conn.execute("SELECT COUNT(*) AS c FROM repos").fetchone()["c"]
        latest_repo = conn.execute("SELECT MAX(fetched_at) AS m FROM repos").fetchone()["m"]
        contacts_total = conn.execute("SELECT COUNT(*) AS c FROM contacts").fetchone()["c"]
    site = load_site_config()
    categories = load_categories()
    apps = load_apps()
    return {
        "categories": len(categories),
        "apps": len(apps),
        "featured_apps": sum(1 for a in apps if a.get("featured")),
        "news": news_count(),
        "repos": repo_total,
        "sources_total": total_sources,
        "sources_online": online,
        "last_news_update": last_success(),
        "last_repo_update": latest_repo,
        "blank_slots": len(site.get("blank_slots", [])),
        "contacts_received": contacts_total,
        "generated_at": utc_now_iso(),
    }


@app.get("/api/site")
async def site_config() -> dict[str, Any]:
    site = load_site_config()
    return {
        "brand": site.get("brand", {}),
        "hero": site.get("hero", {}),
        "blank_slots": site.get("blank_slots", []),
        "contact": site.get("contact", {}),
        "footer": site.get("footer", {}),
    }


@app.get("/api/ads")
async def ads_config() -> dict[str, Any]:
    ad = load_ad_config()
    return {**ad, "media_library_count": len(list_media_files())}


# ---------------------------------------------------------------------------
# Categories & apps
# ---------------------------------------------------------------------------

@app.get("/api/categories")
async def categories() -> dict[str, Any]:
    news_counts = count_news_by_category()
    repo_counts = count_repos_by_category()
    apps = load_apps()
    app_counts: dict[str, int] = {}
    for app in apps:
        app_counts[app["category"]] = app_counts.get(app["category"], 0) + 1
    items = []
    for cat in load_categories():
        items.append(
            {
                **cat,
                "app_count": app_counts.get(cat["slug"], 0),
                "news_count": news_counts.get(cat["slug"], 0),
                "repo_count": repo_counts.get(cat["slug"], 0),
            }
        )
    return {"items": items, "total": len(items), "generated_at": utc_now_iso()}


def _category_detail_payload(slug: str) -> dict[str, Any]:
    cat = get_category(slug)
    if not cat:
        raise HTTPException(status_code=404, detail="分类不存在")
    news_counts = count_news_by_category()
    repo_counts = count_repos_by_category()
    apps = get_apps_by_category(slug)
    news = get_news(limit=4, category=slug)
    news_items = [{**item, "matched": True} for item in news["items"]]
    # If a niche category has few direct matches, transparently top up with the latest AI news.
    # Each card carries a `matched` flag so the UI can label "分类相关" vs "最新快讯".
    if len(news_items) < 4:
        seen_ids = {item["id"] for item in news_items}
        general = get_news(limit=30)
        for item in general["items"]:
            if item["id"] in seen_ids:
                continue
            news_items.append({**item, "matched": slug in item["categories"]})
            seen_ids.add(item["id"])
            if len(news_items) >= 4:
                break
    repos = get_repos(slug, limit=6)
    with db() as conn:
        latest_repo = conn.execute("SELECT MAX(fetched_at) AS m FROM repos WHERE category = ?", (slug,)).fetchone()["m"]
    return {
        "category": {
            **cat,
            "app_count": len(apps),
            "news_count": news_counts.get(slug, 0),
            "repo_count": repo_counts.get(slug, 0),
        },
        "apps": apps,
        "news": news_items,
        "news_total": news["total"],
        "news_feed_total": get_news(limit=1)["total"],
        "news_updated_at": news["updated_at"],
        "repos": repos,
        "repos_updated_at": latest_repo,
        "generated_at": utc_now_iso(),
    }


@app.get("/api/categories/{slug}")
async def category_detail(slug: str) -> dict[str, Any]:
    cat = get_category(slug)
    if not cat:
        raise HTTPException(status_code=404, detail="分类不存在")
    # First-run robustness: if live tables are empty (fresh install), fetch real data on demand.
    if news_count() == 0:
        try:
            await fetch_all_news(force=True)
        except Exception:
            pass
    if not get_repos(slug):
        try:
            await fetch_category_repos(slug)
        except Exception:
            pass
    payload = _category_detail_payload(slug)
    if cat.get("market"):
        payload["market"] = await get_market_indices()
    return payload


@app.post("/api/categories/{slug}/refresh")
async def category_refresh(slug: str) -> dict[str, Any]:
    cat = get_category(slug)
    if not cat:
        raise HTTPException(status_code=404, detail="分类不存在")
    repo_result = await fetch_category_repos(slug, force=True)
    news_result = await fetch_all_news(force=True)
    payload = _category_detail_payload(slug)
    if cat.get("market"):
        payload["market"] = await get_market_indices(force=True)
    payload["refresh"] = {
        "repos": {k: repo_result.get(k) for k in ("fetched", "updated", "error")},
        "news": {k: news_result.get(k) for k in ("fetched", "inserted", "updated", "sources_ok", "sources_failed", "duration_ms")},
    }
    return payload


@app.get("/api/apps")
async def apps_list(category: str | None = None, limit: int = Query(default=60, ge=1, le=100)) -> dict[str, Any]:
    categories = category_map()
    apps = load_apps()
    if category:
        apps = [a for a in apps if a["category"] == category]
    items = []
    for app in apps[:limit]:
        cat = categories.get(app["category"], {})
        items.append(
            {
                **app,
                "category_name": cat.get("name", ""),
                "category_color": cat.get("color", "#13251e"),
                "category_tint": cat.get("tint", "#f1ece2"),
            }
        )
    return {"items": items, "total": len(items), "generated_at": utc_now_iso()}


@app.get("/api/apps/featured")
async def apps_featured(limit: int = Query(default=8, ge=1, le=20)) -> dict[str, Any]:
    items = get_featured_apps(limit)
    return {"items": items, "total": len(items), "generated_at": utc_now_iso()}


# ---------------------------------------------------------------------------
# News & market
# ---------------------------------------------------------------------------

@app.get("/api/news")
async def news_list(
    limit: int = Query(default=12, ge=1, le=60),
    offset: int = Query(default=0, ge=0),
    group: str = Query(default="all"),
    category: str | None = None,
    q: str | None = None,
) -> dict[str, Any]:
    if group not in {"all", "cn", "global", "official"}:
        group = "all"
    data = get_news(limit=limit, offset=offset, group=group, category=category, q=q)
    data["sources"] = source_status()
    return data


@app.get("/api/news/ticker")
async def news_ticker(limit: int = Query(default=12, ge=1, le=24)) -> dict[str, Any]:
    return {"items": get_ticker(limit), "updated_at": last_success() or utc_now_iso()}


@app.post("/api/news/refresh")
async def news_refresh() -> dict[str, Any]:
    result = await fetch_all_news(force=False)
    return {**result, "news_total": news_count(), "sources": source_status()}


@app.get("/api/market/indices")
async def market_indices(force: bool = False) -> dict[str, Any]:
    return await get_market_indices(force=force)


# ---------------------------------------------------------------------------
# Contact
# ---------------------------------------------------------------------------

@app.post("/api/contact")
async def create_contact(payload: ContactIn) -> dict[str, Any]:
    name = payload.name.strip()
    contact = payload.contact.strip()
    project_type = payload.project_type.strip()
    budget = payload.budget.strip()
    message = payload.message.strip()
    if len(name) < 2:
        raise HTTPException(status_code=422, detail="请填写至少 2 个字符的称呼")
    if len(contact) < 5:
        raise HTTPException(status_code=422, detail="请填写有效的联系方式（邮箱、手机或微信号）")
    if len(message) < 10:
        raise HTTPException(status_code=422, detail="请用至少 10 个字描述你的需求")

    created_at = utc_now_iso()
    now_local = datetime.now()
    ticket_no = ""
    for _ in range(5):
        candidate = f"MSX-{now_local.strftime('%Y%m%d')}-{secrets.token_hex(2).upper()}"
        with db() as conn:
            exists = conn.execute("SELECT 1 FROM contacts WHERE ticket_no = ?", (candidate,)).fetchone()
        if not exists:
            ticket_no = candidate
            break
    if not ticket_no:
        ticket_no = f"MSX-{now_local.strftime('%Y%m%d')}-{secrets.token_hex(3).upper()}"

    with db() as conn:
        conn.execute(
            "INSERT INTO contacts(ticket_no, name, contact, project_type, budget, message, status, created_at) "
            "VALUES(?, ?, ?, ?, ?, ?, 'received', ?)",
            (ticket_no, name, contact, project_type, budget, message, created_at),
        )
    site = load_site_config()
    return {
        "ticket_no": ticket_no,
        "status": "received",
        "status_label": "需求已受理",
        "created_at": created_at,
        "name": name,
        "project_type": project_type,
        "response_time": site.get("contact", {}).get("response_time", "1 个工作日内"),
    }


@app.get("/api/contact/{ticket_no}")
async def contact_status(ticket_no: str) -> dict[str, Any]:
    with db() as conn:
        row = conn.execute("SELECT * FROM contacts WHERE ticket_no = ?", (ticket_no,)).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="未找到该需求编号")
    return {
        "ticket_no": row["ticket_no"],
        "status": row["status"],
        "status_label": "需求已受理",
        "project_type": row["project_type"],
        "created_at": row["created_at"],
    }


# ---------------------------------------------------------------------------
# Admin: replace ad bar content / blank slots / media assets
# ---------------------------------------------------------------------------

def require_admin(x_admin_key: str = Header(default="", alias="X-Admin-Key")) -> None:
    if not ADMIN_KEY or not hmac.compare_digest(x_admin_key, ADMIN_KEY):
        raise HTTPException(status_code=401, detail="维护密钥不正确")


def _admin_payload() -> dict[str, Any]:
    return {
        "ad": load_ad_config(),
        "blank_slots": load_site_config().get("blank_slots", []),
        "media": list_media_files(),
        "site": load_site_config(),
    }


@app.get("/api/admin/config", dependencies=[Depends(require_admin)])
async def admin_get_config() -> dict[str, Any]:
    return _admin_payload()


@app.put("/api/admin/config", dependencies=[Depends(require_admin)])
async def admin_put_config(payload: AdminConfigIn) -> dict[str, Any]:
    try:
        save_admin_config(payload.ad, payload.blank_slots)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return _admin_payload()


VIDEO_EXT = {".mp4", ".webm"}
IMAGE_EXT = {".jpg", ".jpeg", ".png", ".webp"}
MAX_VIDEO_BYTES = 80 * 1024 * 1024
MAX_IMAGE_BYTES = 8 * 1024 * 1024


@app.post("/api/admin/upload", dependencies=[Depends(require_admin)])
async def admin_upload(file: UploadFile = File(...), kind: str = Form(default="video")) -> dict[str, Any]:
    if kind not in {"video", "image"}:
        raise HTTPException(status_code=400, detail="素材类型仅支持 video 或 image")
    original = Path(file.filename or "upload").name
    ext = Path(original).suffix.lower()
    allowed = VIDEO_EXT if kind == "video" else IMAGE_EXT
    limit = MAX_VIDEO_BYTES if kind == "video" else MAX_IMAGE_BYTES
    if ext not in allowed:
        allowed_label = "MP4 / WebM" if kind == "video" else "JPG / PNG / WebP"
        raise HTTPException(status_code=400, detail=f"文件格式不支持，请上传 {allowed_label}")
    chunks: list[bytes] = []
    total = 0
    while True:
        chunk = await file.read(1024 * 1024)
        if not chunk:
            break
        total += len(chunk)
        if total > limit:
            raise HTTPException(status_code=413, detail=f"文件过大，单个文件不能超过 {limit // (1024 * 1024)}MB")
        chunks.append(chunk)
    if total == 0:
        raise HTTPException(status_code=400, detail="文件内容为空")
    ADS_DIR.mkdir(parents=True, exist_ok=True)
    filename = f"upload-{int(time.time())}-{secrets.token_hex(4)}{ext}"
    target = ADS_DIR / filename
    target.write_bytes(b"".join(chunks))
    rel = target.relative_to(MEDIA_DIR).as_posix()
    return {
        "url": f"/media/{rel}",
        "name": filename,
        "original_name": original,
        "size": total,
        "kind": kind,
        "modified_at": datetime.fromtimestamp(target.stat().st_mtime, timezone.utc).isoformat(timespec="seconds"),
    }


# ---------------------------------------------------------------------------
# Static media + SPA hosting
# ---------------------------------------------------------------------------

app.mount("/media", StaticFiles(directory=str(MEDIA_DIR)), name="media")

if FRONTEND_DIST.exists() and (FRONTEND_DIST / "index.html").exists():
    assets_dir = FRONTEND_DIST / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    async def spa_fallback(full_path: str):
        if full_path.startswith("api/") or full_path == "api":
            return JSONResponse({"detail": "Not Found"}, status_code=404)
        candidate = (FRONTEND_DIST / full_path).resolve()
        try:
            candidate.relative_to(FRONTEND_DIST.resolve())
            if full_path and candidate.is_file():
                return FileResponse(candidate)
        except ValueError:
            pass
        return FileResponse(FRONTEND_DIST / "index.html")
