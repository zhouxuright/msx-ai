"""Warm SQLite with real data from live sources (news, GitHub repos, market quotes)."""
from __future__ import annotations

import asyncio
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from app.database import db, init_db  # noqa: E402
from app.services.market import get_market_indices  # noqa: E402
from app.services.news import count_news_by_category, fetch_all_news, get_news, news_count, source_status  # noqa: E402
from app.services.repos import count_repos_by_category, refresh_all_repos  # noqa: E402


async def main() -> None:
    init_db()
    print("[1/3] Fetching live news ...")
    news_result = await fetch_all_news(force=True)
    print(json.dumps(news_result, ensure_ascii=False, indent=2))
    print("news rows:", news_count())
    print("category counts:", count_news_by_category())
    print("source status:")
    for s in source_status():
        print("  ", s["source_name"], s["status"], s["items"], s["message"][:80])
    print("latest 5:")
    for item in get_news(limit=5)["items"]:
        print("  ", item["published_at"], "|", item["source"], "|", item["title"][:70], "|", item["categories"])

    print("\n[2/3] Fetching GitHub repos ...")
    repo_results = await refresh_all_repos(force=True)
    for r in repo_results:
        print("  ", r["category"], "fetched", r.get("fetched"), "error", r.get("error"), "top:", [x["full_name"] for x in r.get("repos", [])[:4]])
    print("repo counts:", count_repos_by_category())

    print("\n[3/3] Fetching market indices ...")
    market = await get_market_indices(force=True)
    for item in market.get("items", []):
        print("  ", item["name"], item["price"], item["change_pct"], "%")

    with db() as conn:
        print("\nDB counts:", {t: conn.execute(f"SELECT COUNT(*) AS c FROM {t}").fetchone()["c"] for t in ("news", "repos", "fetch_runs", "contacts")})


if __name__ == "__main__":
    asyncio.run(main())
