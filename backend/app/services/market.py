"""Live market indices (real quotes from Tencent Finance, cached briefly in SQLite)."""
from __future__ import annotations

import json
import re
import time
from datetime import datetime, timezone
from typing import Any

import httpx

from ..config import MARKET_TTL_SECONDS, USER_AGENT
from ..database import kv_get, kv_set, record_run, utc_now_iso

SYMBOLS: list[tuple[str, str, str, str]] = [
    ("s_sh000001", "上证指数", "A股", "CNY"),
    ("s_sz399001", "深证成指", "A股", "CNY"),
    ("s_sz399006", "创业板指", "A股", "CNY"),
    ("s_hkHSI", "恒生指数", "港股", "HKD"),
    ("s_usIXIC", "纳斯达克", "美股", "USD"),
]
KV_KEY = "market_indices_v1"
LINE_RE = re.compile(r'v_([a-zA-Z0-9_]+)="([^"]*)"')


def _cached() -> dict[str, Any] | None:
    raw = kv_get(KV_KEY)
    if not raw:
        return None
    try:
        return json.loads(raw)
    except Exception:
        return None


async def get_market_indices(force: bool = False) -> dict[str, Any]:
    cached = _cached()
    if cached and not force:
        try:
            age = (datetime.now(timezone.utc) - datetime.fromisoformat(cached["updated_at"])).total_seconds()
            if age < MARKET_TTL_SECONDS:
                return {**cached, "stale": False, "cached": True}
        except Exception:
            pass

    started_at = utc_now_iso()
    t0 = time.perf_counter()
    codes = ",".join(sym for sym, _, _, _ in SYMBOLS)
    url = f"https://qt.gtimg.cn/q={codes}"
    try:
        async with httpx.AsyncClient(timeout=httpx.Timeout(10.0, connect=5.0), headers={"User-Agent": USER_AGENT, "Referer": "https://gu.qq.com/"}, verify=False) as client:
            response = await client.get(url)
        if response.status_code >= 400:
            raise RuntimeError(f"HTTP {response.status_code}")
        text = response.content.decode("gbk", errors="ignore")
        mapping = {m.group(1): m.group(2) for m in LINE_RE.finditer(text)}
        meta = {sym: (name, market, currency) for sym, name, market, currency in SYMBOLS}
        items: list[dict[str, Any]] = []
        for sym, name, market, currency in SYMBOLS:
            raw = mapping.get(sym)
            if not raw:
                continue
            parts = raw.split("~")
            if len(parts) < 6:
                continue
            try:
                price = float(parts[3])
                change = float(parts[4])
                change_pct = float(parts[5])
            except ValueError:
                continue
            items.append(
                {
                    "symbol": sym,
                    "code": parts[2],
                    "name": parts[1] or meta[sym][0],
                    "price": price,
                    "change": change,
                    "change_pct": change_pct,
                    "market": market,
                    "currency": currency,
                }
            )
        if not items:
            raise RuntimeError("行情数据为空")
        payload = {
            "items": items,
            "updated_at": utc_now_iso(),
            "source": "腾讯行情",
            "source_url": "https://gu.qq.com/",
        }
        kv_set(KV_KEY, json.dumps(payload, ensure_ascii=False))
        record_run("market", "tencent", "腾讯行情", "ok", len(items), "", int((time.perf_counter() - t0) * 1000), started_at)
        return {**payload, "stale": False, "cached": False}
    except Exception as exc:
        error = f"{type(exc).__name__}: {str(exc)[:140]}"
        record_run("market", "tencent", "腾讯行情", "error", 0, error, int((time.perf_counter() - t0) * 1000), started_at)
        if cached:
            return {**cached, "stale": True, "cached": True}
        return {"items": [], "updated_at": None, "source": "腾讯行情", "source_url": "https://gu.qq.com/", "stale": True, "cached": False, "error": error}
