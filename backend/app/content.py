"""Editorial content and runtime-editable configuration."""
from __future__ import annotations

import json
import os
import re
import threading
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from .config import ADS_DIR, CONTENT_DIR, MEDIA_DIR

_LOCK = threading.RLock()
CATEGORIES_PATH = CONTENT_DIR / "categories.json"
APPS_PATH = CONTENT_DIR / "apps.json"
AD_CONFIG_PATH = CONTENT_DIR / "ad_config.json"
SITE_CONFIG_PATH = CONTENT_DIR / "site_config.json"

ALLOWED_SLOT_PREFIXES = ("/media/", "http://", "https://", "#")


def _read_json(path: Path) -> Any:
    with _LOCK:
        return json.loads(path.read_text(encoding="utf-8"))


def _write_json_atomic(path: Path, data: Any) -> None:
    tmp = path.with_suffix(path.suffix + ".tmp")
    payload = json.dumps(data, ensure_ascii=False, indent=2) + "\n"
    with _LOCK:
        tmp.write_text(payload, encoding="utf-8")
        os.replace(tmp, path)


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


# ---------------------------------------------------------------------------
# Categories & editorial app directory
# ---------------------------------------------------------------------------

def load_categories() -> list[dict[str, Any]]:
    return _read_json(CATEGORIES_PATH)


def get_category(slug: str) -> dict[str, Any] | None:
    for category in load_categories():
        if category["slug"] == slug:
            return category
    return None


def category_map() -> dict[str, dict[str, Any]]:
    return {c["slug"]: c for c in load_categories()}


def load_apps() -> list[dict[str, Any]]:
    return _read_json(APPS_PATH)


def get_apps_by_category(slug: str) -> list[dict[str, Any]]:
    return [a for a in load_apps() if a["category"] == slug]


def get_featured_apps(limit: int = 8) -> list[dict[str, Any]]:
    categories = category_map()
    apps = [a for a in load_apps() if a.get("featured")]
    result = []
    for app in apps[:limit]:
        cat = categories.get(app["category"], {})
        result.append(
            {
                **app,
                "category_name": cat.get("name", ""),
                "category_color": cat.get("color", "#13251e"),
                "category_tint": cat.get("tint", "#f1ece2"),
            }
        )
    return result


# ---------------------------------------------------------------------------
# Runtime configs (ad bar + blank slots) — editable from /admin or on disk
# ---------------------------------------------------------------------------

def load_ad_config() -> dict[str, Any]:
    return _read_json(AD_CONFIG_PATH)


def load_site_config() -> dict[str, Any]:
    return _read_json(SITE_CONFIG_PATH)


def _clean_text(value: Any, field: str, max_len: int, required: bool = False) -> str:
    if value is None:
        value = ""
    if not isinstance(value, str):
        raise ValueError(f"{field} 必须是文本")
    value = value.strip()
    if required and not value:
        raise ValueError(f"{field} 不能为空")
    if len(value) > max_len:
        raise ValueError(f"{field} 不能超过 {max_len} 个字符")
    return value


def _safe_media_url(value: Any, field: str, required: bool = False) -> str:
    value = _clean_text(value, field, 500, required=required)
    if not value:
        return ""
    if not value.startswith(ALLOWED_SLOT_PREFIXES):
        raise ValueError(f"{field} 仅支持 /media/ 路径或 http(s) 链接")
    return value


def validate_ad_config(payload: dict[str, Any]) -> dict[str, Any]:
    if not isinstance(payload, dict):
        raise ValueError("广告栏配置格式不正确")
    videos_raw = payload.get("videos")
    if not isinstance(videos_raw, list) or not videos_raw:
        raise ValueError("至少保留 1 条广告视频素材")
    if len(videos_raw) > 8:
        raise ValueError("广告视频素材最多 8 条")
    videos = []
    seen_ids: set[str] = set()
    for idx, item in enumerate(videos_raw, start=1):
        if not isinstance(item, dict):
            raise ValueError(f"第 {idx} 条视频素材格式不正确")
        video_id = _clean_text(item.get("id") or f"video-{idx}", f"第 {idx} 条视频 ID", 40, required=True)
        video_id = re.sub(r"[^a-zA-Z0-9_-]", "-", video_id)
        if video_id in seen_ids:
            raise ValueError(f"视频素材 ID 重复：{video_id}")
        seen_ids.add(video_id)
        src = _safe_media_url(item.get("src"), f"第 {idx} 条视频地址", required=True)
        if src.startswith("/media/") and not src.lower().split("?")[0].endswith((".mp4", ".webm")):
            raise ValueError(f"第 {idx} 条视频素材需为 MP4 或 WebM 格式")
        videos.append(
            {
                "id": video_id,
                "title": _clean_text(item.get("title"), f"第 {idx} 条视频标题", 30, required=True),
                "caption": _clean_text(item.get("caption"), f"第 {idx} 条视频说明", 50),
                "src": src,
                "poster": _safe_media_url(item.get("poster"), f"第 {idx} 条视频封面"),
                "alt": _clean_text(item.get("alt"), f"第 {idx} 条视频替代文本", 80),
            }
        )

    highlights_raw = payload.get("highlights") or []
    if not isinstance(highlights_raw, list):
        raise ValueError("课程亮点必须是列表")
    highlights = [_clean_text(h, "课程亮点", 20, required=True) for h in highlights_raw[:6]]
    slot_raw = payload.get("slot") or {}
    if not isinstance(slot_raw, dict):
        raise ValueError("按钮留白位格式不正确")
    href = _clean_text(slot_raw.get("href") or "#contact", "按钮链接", 500)
    if not href.startswith(ALLOWED_SLOT_PREFIXES) and not href.startswith("/"):
        raise ValueError("按钮链接仅支持站内锚点、/ 路径或 http(s) 链接")

    return {
        "badge": _clean_text(payload.get("badge"), "广告标识", 30, required=True),
        "eyebrow": _clean_text(payload.get("eyebrow"), "眉题", 60),
        "title": _clean_text(payload.get("title"), "广告标题", 40, required=True),
        "subtitle": _clean_text(payload.get("subtitle"), "副标题", 80, required=True),
        "description": _clean_text(payload.get("description"), "广告描述", 400),
        "highlights": highlights,
        "slot": {
            "label": _clean_text(slot_raw.get("label"), "按钮留白位文案", 24, required=True),
            "href": href,
            "hint": _clean_text(slot_raw.get("hint"), "按钮留白位提示", 60),
            "project_type": _clean_text(slot_raw.get("project_type"), "按钮关联需求类型", 40),
        },
        "videos": videos,
        "updated_at": now_iso(),
    }


def validate_blank_slots(payload: Any) -> list[dict[str, Any]]:
    if not isinstance(payload, list):
        raise ValueError("留白位配置必须是列表")
    if len(payload) > 8:
        raise ValueError("分类留白位最多 8 个")
    slots = []
    seen: set[str] = set()
    for idx, item in enumerate(payload, start=1):
        if not isinstance(item, dict):
            raise ValueError(f"第 {idx} 个留白位格式不正确")
        slot_id = _clean_text(item.get("id") or f"slot-{idx + 7:02d}", f"第 {idx} 个留白位 ID", 40, required=True)
        if slot_id in seen:
            raise ValueError(f"留白位 ID 重复：{slot_id}")
        seen.add(slot_id)
        href = _clean_text(item.get("href") or "#contact", f"第 {idx} 个留白位链接", 500)
        if not href.startswith(ALLOWED_SLOT_PREFIXES) and not href.startswith("/"):
            raise ValueError(f"第 {idx} 个留白位链接格式不正确")
        slots.append(
            {
                "id": slot_id,
                "label": _clean_text(item.get("label"), f"第 {idx} 个留白位标签", 20, required=True),
                "title": _clean_text(item.get("title"), f"第 {idx} 个留白位标题", 30, required=True),
                "description": _clean_text(item.get("description"), f"第 {idx} 个留白位说明", 80, required=True),
                "cta": _clean_text(item.get("cta"), f"第 {idx} 个留白位按钮", 16, required=True),
                "href": href,
                "project_type": _clean_text(item.get("project_type"), f"第 {idx} 个留白位需求类型", 40),
            }
        )
    return slots


def save_admin_config(ad_payload: dict[str, Any], blank_slots_payload: Any) -> dict[str, Any]:
    with _LOCK:
        ad = validate_ad_config(ad_payload)
        slots = validate_blank_slots(blank_slots_payload)
        site = load_site_config()
        site["blank_slots"] = slots
        _write_json_atomic(AD_CONFIG_PATH, ad)
        _write_json_atomic(SITE_CONFIG_PATH, site)
    return {"ad": ad, "blank_slots": slots, "site": site}


def list_media_files() -> list[dict[str, Any]]:
    items = []
    for path in sorted(ADS_DIR.glob("*")):
        if not path.is_file() or path.suffix.lower() not in {".mp4", ".webm", ".jpg", ".jpeg", ".png", ".webp"}:
            continue
        if path.name.startswith("."):
            continue
        rel = path.relative_to(MEDIA_DIR).as_posix()
        items.append(
            {
                "name": path.name,
                "url": f"/media/{rel}",
                "size": path.stat().st_size,
                "modified_at": datetime.fromtimestamp(path.stat().st_mtime, timezone.utc).isoformat(timespec="seconds"),
                "kind": "video" if path.suffix.lower() in {".mp4", ".webm"} else "image",
            }
        )
    return items


def media_dir() -> Path:
    return ADS_DIR
