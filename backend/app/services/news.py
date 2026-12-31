"""Real-time AI news aggregation from public RSS/Atom feeds and Hacker News."""
from __future__ import annotations

import asyncio
import calendar
import hashlib
import html
import re
import time
from datetime import datetime, timedelta, timezone
from typing import Any

import feedparser
import httpx

from ..config import NEWS_TTL_SECONDS, USER_AGENT
from ..content import load_categories
from ..database import db, kv_get, kv_set, record_run, utc_now_iso

# (key, display name, url, group, language, mode)
# mode="all" -> feed is already AI-specific; mode="filter" -> keep only AI-related stories.
FEEDS: list[tuple[str, str, str, str, str, str]] = [
    ("qbitai", "量子位", "https://www.qbitai.com/feed", "cn", "zh", "all"),
    ("ithome", "IT之家", "https://www.ithome.com/rss/", "cn", "zh", "filter"),
    ("36kr", "36氪", "https://www.36kr.com/feed", "cn", "zh", "filter"),
    ("huxiu", "虎嗅", "https://www.huxiu.com/rss/0.xml", "cn", "zh", "filter"),
    ("ifanr", "爱范儿", "https://www.ifanr.com/feed", "cn", "zh", "filter"),
    ("leiphone", "雷峰网", "https://www.leiphone.com/feed", "cn", "zh", "filter"),
    ("tmtpost", "钛媒体", "https://www.tmtpost.com/rss.xml", "cn", "zh", "filter"),
    ("infoq", "InfoQ", "https://www.infoq.cn/feed", "cn", "zh", "filter"),
    ("oschina", "开源中国", "https://www.oschina.net/news/rss", "cn", "zh", "filter"),
    ("openai", "OpenAI News", "https://openai.com/news/rss.xml", "official", "en", "all"),
    ("googleai", "Google AI Blog", "https://blog.google/technology/ai/rss/", "official", "en", "all"),
    ("deepmind", "Google DeepMind", "https://deepmind.google/blog/rss.xml", "official", "en", "all"),
    ("theverge", "The Verge AI", "https://www.theverge.com/rss/ai-artificial-intelligence/index.xml", "global", "en", "all"),
    ("arstechnica", "Ars Technica AI", "https://arstechnica.com/ai/feed/", "global", "en", "all"),
]

HN_SOURCE = ("hackernews", "Hacker News", "global", "en")

# Matches AI-related headlines in Chinese and English. Uses ASCII lookarounds so "AI助手" also matches.
AI_RE = re.compile(
    r"(?i)("
    r"(?<![A-Za-z])AI(?![A-Za-z])|AIGC|AGI|人工智能|大模型|语言模型|智能体|"
    r"(?<![A-Za-z])Agents?(?![A-Za-z])|生成式|具身智能|机器学习|深度学习|神经网络|算力|"
    r"OpenAI|Anthropic|Claude|ChatGPT|Gemini|DeepSeek|Kimi|豆包|通义|文心|混元|星火|智谱|月之暗面|MiniMax|"
    r"Midjourney|Sora|Copilot|英伟达|NVIDIA|GPU|人形机器人|机器人|自动驾驶|智能驾驶|"
    r"文生图|文生视频|图生视频|数字人|智能硬件|AI眼镜|AI手机|AI\s*PC|AI芯片|"
    r"(?<![A-Za-z])AI\s*(手机|眼镜|硬件|芯片|搜索|编程|视频|音乐|教育|医疗|金融|营销|设计|陪伴|玩具|助手|应用|创业|模型|基础设施|安全)|"
    r"generative\s+AI|artificial\s+intelligence|large\s+language\s+model|machine\s+learning|deep\s+learning|"
    r"neural\s+network|chatbot|humanoid|autonomous\s+driving|text-to-(image|video)|AI\s+(model|agent|chip|hardware|video|image|search|assistant|startup|company)"
    r")"
)

TAG_RE = re.compile(r"<[^>]+>")
WS_RE = re.compile(r"\s+")
SCRIPT_RE = re.compile(r"(?is)<(script|style)[^>]*>.*?</\1>")
NORM_RE = re.compile(r"[^0-9a-z\u4e00-\u9fff]+")

MAX_PER_FILTER_FEED = 42
MAX_PER_ALL_FEED = 16
PRUNE_DAYS = 60

_fetch_lock = asyncio.Lock()
_last_refresh_mono = 0.0
_last_refresh_result: dict[str, Any] | None = None


def _clean_text(value: Any, limit: int = 220) -> str:
    if not value:
        return ""
    text = str(value)
    text = SCRIPT_RE.sub(" ", text)
    text = TAG_RE.sub(" ", text)
    text = html.unescape(text)
    text = html.unescape(text)
    text = WS_RE.sub(" ", text).strip()
    if len(text) > limit:
        text = text[:limit].rstrip(" ,.;:，。；：") + "…"
    return text


def _norm_title(title: str) -> str:
    return NORM_RE.sub("", title.lower())[:120]


def _guid(source_key: str, title: str, link: str) -> str:
    basis = _norm_title(title) or link
    digest = hashlib.sha1(basis.encode("utf-8", errors="ignore")).hexdigest()[:20]
    return f"{source_key}:{digest}"


def _struct_to_iso(struct: Any) -> str | None:
    if not struct:
        return None
    try:
        ts = calendar.timegm(struct)
        # Some Chinese feeds (e.g. InfoQ) label Beijing time as GMT. If a "published" time is
        # clearly in the future, treat it as UTC+8 mislabeled and normalize it.
        if ts > time.time() + 3600:
            ts -= 8 * 3600
        return datetime.fromtimestamp(ts, tz=timezone.utc).isoformat(timespec="seconds")
    except Exception:
        return None


def _keyword_patterns(words: list[str]) -> list[re.Pattern[str]]:
    patterns = []
    for kw in words:
        kw_l = kw.lower().strip()
        if not kw_l:
            continue
        if re.fullmatch(r"[a-z0-9 .\-]+", kw_l):
            escaped = re.escape(kw_l).replace(r"\ ", r"[\s\-]+")
            patterns.append(re.compile(rf"(?<![a-z0-9]){escaped}(?![a-z0-9])", re.I))
        else:
            patterns.append(re.compile(re.escape(kw_l), re.I))
    return patterns


def _compile_category_patterns() -> list[tuple[str, list[re.Pattern[str]], list[re.Pattern[str]]]]:
    compiled: list[tuple[str, list[re.Pattern[str]], list[re.Pattern[str]]]] = []
    for cat in load_categories():
        compiled.append(
            (
                cat["slug"],
                _keyword_patterns(cat.get("keywords", [])),
                _keyword_patterns(cat.get("strong_keywords", [])),
            )
        )
    return compiled


_CATEGORY_PATTERNS = _compile_category_patterns()


def classify_categories(title: str, summary: str) -> list[str]:
    """Tag a story by title keywords, or by high-signal phrases in the summary.

    Title matching keeps recall; strong summary phrases add recall for niche categories
    without letting incidental words (e.g. "rent", "信息流") create noisy tags.
    """
    tags = []
    for slug, title_patterns, strong_patterns in _CATEGORY_PATTERNS:
        if any(p.search(title) for p in title_patterns) or any(p.search(summary) for p in strong_patterns):
            tags.append(slug)
    return tags


def _extract_image(entry: Any) -> str:
    try:
        media = entry.get("media_content") or []
        for item in media:
            url = item.get("url")
            if url and str(url).startswith("http"):
                return str(url)
        thumbs = entry.get("media_thumbnail") or []
        for item in thumbs:
            url = item.get("url")
            if url and str(url).startswith("http"):
                return str(url)
    except Exception:
        pass
    return ""


async def _fetch_feed(
    client: httpx.AsyncClient,
    source: tuple[str, str, str, str, str, str],
) -> tuple[str, str, str, list[dict[str, Any]], str | None, int]:
    key, name, url, group, lang, mode = source
    started = time.perf_counter()
    try:
        response = await client.get(url)
        if response.status_code >= 400:
            raise RuntimeError(f"HTTP {response.status_code}")
        parsed = feedparser.parse(response.content)
        entries = parsed.entries or []
        if not entries and getattr(parsed, "bozo", False):
            raise RuntimeError("feed 解析失败")
        now_iso = utc_now_iso()
        items: list[dict[str, Any]] = []
        limit = MAX_PER_ALL_FEED if mode == "all" else MAX_PER_FILTER_FEED
        for entry in entries:
            title = _clean_text(entry.get("title"), 160)
            link = str(entry.get("link") or "").strip()
            if not title or not link.startswith("http"):
                continue
            summary = _clean_text(entry.get("summary") or entry.get("description"), 220)
            if not summary and entry.get("content"):
                try:
                    summary = _clean_text(entry["content"][0].get("value"), 220)
                except Exception:
                    summary = ""
            if mode == "filter" and not AI_RE.search(f"{title} {summary}"):
                continue
            published = (
                _struct_to_iso(entry.get("published_parsed"))
                or _struct_to_iso(entry.get("updated_parsed"))
                or now_iso
            )
            cats = classify_categories(title, summary)
            items.append(
                {
                    "guid": _guid(key, title, link),
                    "title": title,
                    "link": link,
                    "summary": summary,
                    "source_key": key,
                    "source_name": name,
                    "source_group": group,
                    "language": lang,
                    "published_at": published,
                    "fetched_at": now_iso,
                    "categories": ",".join(cats),
                }
            )
            if len(items) >= limit:
                break
        duration_ms = int((time.perf_counter() - started) * 1000)
        return key, name, group, items, None, duration_ms
    except Exception as exc:  # network errors are reported, never fabricated
        duration_ms = int((time.perf_counter() - started) * 1000)
        return key, name, group, [], f"{type(exc).__name__}: {str(exc)[:160]}", duration_ms


async def _fetch_hackernews(client: httpx.AsyncClient) -> tuple[str, str, str, list[dict[str, Any]], str | None, int]:
    key, name, group, lang = HN_SOURCE
    started = time.perf_counter()
    try:
        response = await client.get(
            "https://hn.algolia.com/api/v1/search_by_date",
            params={"query": "AI", "tags": "story", "hitsPerPage": 40},
        )
        if response.status_code >= 400:
            raise RuntimeError(f"HTTP {response.status_code}")
        hits = response.json().get("hits", [])
        now_iso = utc_now_iso()
        items = []
        for hit in hits:
            title = _clean_text(hit.get("title"), 160)
            if not title or not AI_RE.search(title):
                continue
            link = hit.get("url") or f"https://news.ycombinator.com/item?id={hit.get('objectID')}"
            points = int(hit.get("points") or 0)
            comments = int(hit.get("num_comments") or 0)
            summary = f"Hacker News 社区讨论 · {points} points · {comments} comments"
            ts = hit.get("created_at_i")
            published = (
                datetime.fromtimestamp(int(ts), tz=timezone.utc).isoformat(timespec="seconds")
                if ts
                else now_iso
            )
            items.append(
                {
                    "guid": _guid(key, title, link),
                    "title": title,
                    "link": link,
                    "summary": summary,
                    "source_key": key,
                    "source_name": name,
                    "source_group": group,
                    "language": lang,
                    "published_at": published,
                    "fetched_at": now_iso,
                    "categories": ",".join(classify_categories(title, summary)),
                }
            )
            if len(items) >= 12:
                break
        duration_ms = int((time.perf_counter() - started) * 1000)
        return key, name, group, items, None, duration_ms
    except Exception as exc:
        duration_ms = int((time.perf_counter() - started) * 1000)
        return key, name, group, [], f"{type(exc).__name__}: {str(exc)[:160]}", duration_ms


def _upsert_items(all_items: list[dict[str, Any]]) -> tuple[int, int]:
    inserted = 0
    updated = 0
    with db() as conn:
        existing = {row["guid"] for row in conn.execute("SELECT guid FROM news").fetchall()}
        for item in all_items:
            if item["guid"] in existing:
                updated += 1
            else:
                inserted += 1
                existing.add(item["guid"])
            conn.execute(
                """
                INSERT INTO news(guid, title, link, summary, source_key, source_name, source_group,
                                 language, published_at, fetched_at, categories)
                VALUES(:guid, :title, :link, :summary, :source_key, :source_name, :source_group,
                       :language, :published_at, :fetched_at, :categories)
                ON CONFLICT(guid) DO UPDATE SET
                    title = excluded.title,
                    link = excluded.link,
                    summary = excluded.summary,
                    source_name = excluded.source_name,
                    source_group = excluded.source_group,
                    published_at = excluded.published_at,
                    fetched_at = excluded.fetched_at,
                    categories = excluded.categories
                """,
                item,
            )
        cutoff = (datetime.now(timezone.utc) - timedelta(days=PRUNE_DAYS)).isoformat(timespec="seconds")
        conn.execute("DELETE FROM news WHERE published_at < ?", (cutoff,))
    return inserted, updated


async def fetch_all_news(force: bool = False) -> dict[str, Any]:
    global _last_refresh_mono, _last_refresh_result
    async with _fetch_lock:
        if not force and _last_refresh_result and (time.monotonic() - _last_refresh_mono) < 8:
            return {**_last_refresh_result, "skipped": True}
        started_at = utc_now_iso()
        t0 = time.perf_counter()
        timeout = httpx.Timeout(20.0, connect=8.0)
        limits = httpx.Limits(max_connections=8, max_keepalive_connections=4)
        headers = {"User-Agent": USER_AGENT, "Accept": "application/rss+xml, application/atom+xml, application/xml, application/json, */*"}
        async with httpx.AsyncClient(timeout=timeout, follow_redirects=True, headers=headers, limits=limits, verify=False) as client:
            sem = asyncio.Semaphore(6)

            async def guarded(coro):
                async with sem:
                    return await coro

            tasks = [guarded(_fetch_feed(client, feed)) for feed in FEEDS]
            tasks.append(guarded(_fetch_hackernews(client)))
            results = await asyncio.gather(*tasks)

        all_items: list[dict[str, Any]] = []
        failed_sources: list[dict[str, str]] = []
        ok_sources = 0
        for key, name, group, items, error, duration_ms in results:
            if error:
                failed_sources.append({"key": key, "name": name, "error": error})
                record_run("news", key, name, "error", 0, error, duration_ms, started_at)
            else:
                ok_sources += 1
                all_items.extend(items)
                record_run("news", key, name, "ok", len(items), "", duration_ms, started_at)

        # Newest first, stable ordering for equal timestamps
        all_items.sort(key=lambda x: x["published_at"], reverse=True)
        inserted, updated = _upsert_items(all_items)
        finished_at = utc_now_iso()
        if ok_sources:
            kv_set("news_last_success", finished_at)
        result = {
            "fetched": len(all_items),
            "inserted": inserted,
            "updated": updated,
            "sources_ok": ok_sources,
            "sources_failed": failed_sources,
            "duration_ms": int((time.perf_counter() - t0) * 1000),
            "updated_at": finished_at,
            "skipped": False,
        }
        _last_refresh_mono = time.monotonic()
        _last_refresh_result = result
        return result


def _row_to_item(row: Any) -> dict[str, Any]:
    return {
        "id": row["id"],
        "title": row["title"],
        "link": row["link"],
        "summary": row["summary"],
        "source": row["source_name"],
        "source_key": row["source_key"],
        "source_group": row["source_group"],
        "language": row["language"],
        "published_at": row["published_at"],
        "fetched_at": row["fetched_at"],
        "categories": [c for c in (row["categories"] or "").split(",") if c],
    }


def get_news(
    limit: int = 12,
    offset: int = 0,
    group: str = "all",
    category: str | None = None,
    q: str | None = None,
) -> dict[str, Any]:
    limit = max(1, min(limit, 60))
    offset = max(0, offset)
    where = ["1 = 1"]
    params: dict[str, Any] = {}
    if group in {"cn", "global", "official"}:
        where.append("source_group = :group")
        params["group"] = group
    if category:
        where.append("(',' || categories || ',') LIKE :cat")
        params["cat"] = f"%,{category},%"
    if q:
        where.append("(title LIKE :q OR summary LIKE :q)")
        params["q"] = f"%{q.strip()}%"
    clause = " AND ".join(where)
    with db() as conn:
        total = conn.execute(f"SELECT COUNT(*) AS c FROM news WHERE {clause}", params).fetchone()["c"]
        rows = conn.execute(
            f"SELECT * FROM news WHERE {clause} ORDER BY published_at DESC, id DESC LIMIT :limit OFFSET :offset",
            {**params, "limit": limit, "offset": offset},
        ).fetchall()
        counts = {
            row["source_group"]: row["c"]
            for row in conn.execute("SELECT source_group, COUNT(*) AS c FROM news GROUP BY source_group").fetchall()
        }
        max_fetched = conn.execute("SELECT MAX(fetched_at) AS m FROM news").fetchone()["m"]
    return {
        "items": [_row_to_item(r) for r in rows],
        "total": total,
        "limit": limit,
        "offset": offset,
        "group": group,
        "group_counts": {"all": sum(counts.values()), **counts},
        "updated_at": kv_get("news_last_success") or max_fetched or utc_now_iso(),
    }


def get_ticker(limit: int = 12) -> list[dict[str, Any]]:
    limit = max(1, min(limit, 24))
    with db() as conn:
        rows = conn.execute(
            "SELECT * FROM news ORDER BY published_at DESC, id DESC LIMIT ?", (limit,)
        ).fetchall()
    return [_row_to_item(r) for r in rows]


def count_news_by_category() -> dict[str, int]:
    counts: dict[str, int] = {}
    with db() as conn:
        rows = conn.execute("SELECT categories FROM news").fetchall()
    for row in rows:
        for slug in (row["categories"] or "").split(","):
            if slug:
                counts[slug] = counts.get(slug, 0) + 1
    return counts


def news_count() -> int:
    with db() as conn:
        return conn.execute("SELECT COUNT(*) AS c FROM news").fetchone()["c"]


def last_success() -> str | None:
    return kv_get("news_last_success")


def source_status() -> list[dict[str, Any]]:
    """Latest run per news source, including sources that failed."""
    with db() as conn:
        rows = conn.execute(
            """
            SELECT f.source, f.source_name, f.status, f.items, f.message, f.duration_ms, f.finished_at
            FROM fetch_runs f
            JOIN (
                SELECT source, MAX(id) AS max_id FROM fetch_runs WHERE kind = 'news' GROUP BY source
            ) latest ON latest.max_id = f.id
            ORDER BY f.source_name
            """
        ).fetchall()
    return [dict(r) for r in rows]


async def ensure_news_fresh() -> None:
    last = last_success()
    stale = True
    if last and news_count() > 0:
        try:
            age = (datetime.now(timezone.utc) - datetime.fromisoformat(last)).total_seconds()
            stale = age > NEWS_TTL_SECONDS
        except Exception:
            stale = True
    if stale:
        try:
            await fetch_all_news()
        except Exception as exc:  # pragma: no cover - defensive
            record_run("news", "aggregator", "聚合器", "error", 0, str(exc), 0, utc_now_iso())
