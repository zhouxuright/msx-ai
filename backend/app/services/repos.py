"""Live GitHub open-source project discovery for each category."""
from __future__ import annotations

import asyncio
import re
import time
from datetime import datetime, timezone
from typing import Any

import httpx

from ..config import GITHUB_TOKEN, REPOS_TTL_SECONDS, USER_AGENT
from ..content import get_category, load_categories
from ..database import db, record_run, utc_now_iso

_repo_lock = asyncio.Lock()

# Relevance filters applied to live GitHub search results, per category.
# GitHub search matches terms loosely; these keep the open-source list on-topic.
REPO_FILTERS: dict[str, tuple[str, str]] = {
    "finance": (r"financ|trading|quant|invest|hedge|stock|wealth|fintech", r"awesome-|blog|dashboard|marketing|500-ai-agents|curated collection|invoicing|time tracking"),
    "love": (
        r"waifu|girlfriend|boyfriend|ai-companion|ai companion|character|galgame|romance|dating|virtual (partner|girlfriend|boyfriend)",
        r"esp32|hardware|meeting|paperless|menu bar|onlyswitch|coding|research agent|typing|feynman|hermes|awesome-|desktop|papers|reading|dock|tiny",
    ),
    "pet": (
        r"veterinary|canine|feline|pet care|petcare|pet health|animal disease|animal behavior|zoodo|vettrack",
        r"desktop|claude|codex|coding|agent|awesome-|bongo|keyboard|menu|毕业设计|管理系统|blockchain|project-n|vetclaw|connectpet|e-commerce|hospital|clinic",
    ),
    "house": (r"real[\s-]?estate|property|housing|interior|architecture|rental|\bcre\b|estate", r"awesome-|system-design"),
    "psychology": (r"mental|psych|wellbeing|therapy|counsel|emotion|mood", r"system-prompts|system prompts|awesome-|calling-agent|suicide"),
    "design": (
        r"image|design|draw|paint|photo|video|art|comfy|stable|diffusion|canvas|3d",
        r"voice|audio|salesforce|crm|browser|system.?design|newsletter|skill|uncensored|prompt|prompts|library|gta|dlss|fps|upscal",
    ),
    "ads": (r"advertis|adtech|\bads?\b|marketing|paid.media|campaign|recommendation|growth", r"awesome-|copywriter|seo"),
}


def _row_to_repo(row: Any) -> dict[str, Any]:
    return {
        "id": row["id"],
        "full_name": row["full_name"],
        "html_url": row["html_url"],
        "description": row["description"],
        "stars": row["stars"],
        "forks": row["forks"],
        "language": row["language"],
        "topics": [t for t in (row["topics"] or "").split(",") if t],
        "pushed_at": row["pushed_at"],
        "fetched_at": row["fetched_at"],
    }


def get_repos(category: str, limit: int = 6) -> list[dict[str, Any]]:
    with db() as conn:
        rows = conn.execute(
            "SELECT * FROM repos WHERE category = ? ORDER BY stars DESC LIMIT ?", (category, limit)
        ).fetchall()
    return [_row_to_repo(r) for r in rows]


def count_repos_by_category() -> dict[str, int]:
    with db() as conn:
        rows = conn.execute("SELECT category, COUNT(*) AS c FROM repos GROUP BY category").fetchall()
    return {r["category"]: r["c"] for r in rows}


def _last_repo_fetch(category: str) -> datetime | None:
    with db() as conn:
        row = conn.execute(
            "SELECT finished_at FROM fetch_runs WHERE kind = 'repos' AND source = ? AND status = 'ok' ORDER BY id DESC LIMIT 1",
            (category,),
        ).fetchone()
    if not row:
        return None
    try:
        return datetime.fromisoformat(row["finished_at"])
    except Exception:
        return None


def _is_fresh(category: str) -> bool:
    last = _last_repo_fetch(category)
    if not last:
        return False
    return (datetime.now(timezone.utc) - last).total_seconds() < REPOS_TTL_SECONDS


async def fetch_category_repos(category_slug: str, force: bool = False) -> dict[str, Any]:
    category = get_category(category_slug)
    if not category:
        raise KeyError(category_slug)
    if not force and _is_fresh(category_slug) and get_repos(category_slug):
        return {"category": category_slug, "fetched": 0, "updated": False, "repos": get_repos(category_slug)}

    async with _repo_lock:
        if not force and _is_fresh(category_slug) and get_repos(category_slug):
            return {"category": category_slug, "fetched": 0, "updated": False, "repos": get_repos(category_slug)}
        started_at = utc_now_iso()
        t0 = time.perf_counter()
        headers = {
            "User-Agent": USER_AGENT,
            "Accept": "application/vnd.github+json",
            "X-GitHub-Api-Version": "2022-11-28",
        }
        if GITHUB_TOKEN:
            headers["Authorization"] = f"Bearer {GITHUB_TOKEN}"
        params = {
            "q": category.get("github_query", f"{category_slug} ai stars:>20"),
            "sort": "stars",
            "order": "desc",
            "per_page": 30,
        }
        include_pat, exclude_pat = REPO_FILTERS.get(category_slug, (r".", r"^$"))
        include_re = re.compile(include_pat, re.I)
        exclude_re = re.compile(exclude_pat, re.I)
        error: str | None = None
        items: list[dict[str, Any]] = []
        try:
            async with httpx.AsyncClient(timeout=httpx.Timeout(20.0, connect=8.0), headers=headers, follow_redirects=True, verify=False) as client:
                response = await client.get("https://api.github.com/search/repositories", params=params)
            if response.status_code == 403 or response.status_code == 429:
                reset = response.headers.get("X-RateLimit-Reset")
                raise RuntimeError(f"GitHub API 限流（HTTP {response.status_code}），稍后自动恢复")
            if response.status_code >= 400:
                raise RuntimeError(f"GitHub API HTTP {response.status_code}")
            payload = response.json()
            now_iso = utc_now_iso()
            for repo in payload.get("items", []):
                if repo.get("archived"):
                    continue
                desc = (repo.get("description") or "").strip()
                if not desc:
                    continue
                haystack = f"{repo.get('full_name', '')} {desc} {' '.join(repo.get('topics') or [])}"
                if not include_re.search(haystack) or exclude_re.search(haystack):
                    continue
                items.append(
                    {
                        "category": category_slug,
                        "github_id": repo.get("id"),
                        "full_name": repo.get("full_name") or "",
                        "html_url": repo.get("html_url") or "",
                        "description": desc[:280],
                        "stars": int(repo.get("stargazers_count") or 0),
                        "forks": int(repo.get("forks_count") or 0),
                        "language": repo.get("language") or "",
                        "topics": ",".join((repo.get("topics") or [])[:6]),
                        "pushed_at": repo.get("pushed_at") or "",
                        "fetched_at": now_iso,
                    }
                )
                if len(items) >= 8:
                    break
        except Exception as exc:
            error = f"{type(exc).__name__}: {str(exc)[:160]}"

        duration_ms = int((time.perf_counter() - t0) * 1000)
        if error:
            record_run("repos", category_slug, category["name"], "error", 0, error, duration_ms, started_at)
            return {
                "category": category_slug,
                "fetched": 0,
                "updated": False,
                "error": error,
                "repos": get_repos(category_slug),
            }

        with db() as conn:
            conn.execute("DELETE FROM repos WHERE category = ?", (category_slug,))
            for item in items:
                conn.execute(
                    """
                    INSERT INTO repos(category, github_id, full_name, html_url, description, stars, forks,
                                      language, topics, pushed_at, fetched_at)
                    VALUES(:category, :github_id, :full_name, :html_url, :description, :stars, :forks,
                           :language, :topics, :pushed_at, :fetched_at)
                    ON CONFLICT(category, full_name) DO UPDATE SET
                        stars = excluded.stars, forks = excluded.forks, description = excluded.description,
                        html_url = excluded.html_url, pushed_at = excluded.pushed_at, fetched_at = excluded.fetched_at
                    """,
                    item,
                )
        record_run("repos", category_slug, category["name"], "ok", len(items), "", duration_ms, started_at)
        return {"category": category_slug, "fetched": len(items), "updated": True, "repos": get_repos(category_slug)}


async def refresh_all_repos(force: bool = False) -> list[dict[str, Any]]:
    results = []
    for cat in load_categories():
        if not force and _is_fresh(cat["slug"]) and get_repos(cat["slug"]):
            results.append({"category": cat["slug"], "fetched": 0, "updated": False, "repos": get_repos(cat["slug"])})
            continue
        result = await fetch_category_repos(cat["slug"], force=force)
        results.append(result)
        # Be gentle with the unauthenticated Search API (10 requests / minute).
        await asyncio.sleep(0.8)
    return results
