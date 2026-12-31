"""End-to-end API + CORS smoke test. Requires the FastAPI server on 127.0.0.1:8003.

Run:
    backend/.venv/Scripts/python.exe backend/scripts/smoke_test.py
All normal checks assert HTTP 200 and validate real response payloads; two negative checks
(no admin key -> 401, disallowed CORS origin preflight -> 400) are expected and reported.
Test contact + upload rows are cleaned up automatically.
"""
from __future__ import annotations

import os
import sqlite3
import sys
import time
from pathlib import Path

import httpx

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from app.config import ADMIN_KEY, ADS_DIR, BACKEND_PORT, DB_PATH, FRONTEND_PORT  # noqa: E402

BASE = os.getenv("MSX_TEST_BASE", f"http://127.0.0.1:{BACKEND_PORT}")
FRONTEND_ORIGIN = f"http://127.0.0.1:{FRONTEND_PORT}"
FRONTEND_LOCALHOST_ORIGIN = f"http://localhost:{FRONTEND_PORT}"
results: list[tuple[str, str, int, int, str]] = []
failures: list[str] = []


def expect(condition: bool, message: str) -> None:
    if not condition:
        failures.append(message)


def main() -> int:
    created_contact: str | None = None
    uploaded_file: Path | None = None
    with httpx.Client(timeout=90.0, follow_redirects=True) as client:
        def call(method: str, path: str, expected: int = 200, **kwargs):
            nonlocal created_contact, uploaded_file
            t0 = time.perf_counter()
            response = client.request(method, BASE + path, **kwargs)
            ms = int((time.perf_counter() - t0) * 1000)
            ok = response.status_code == expected
            note = ""
            if path.startswith("/api/") and response.headers.get("content-type", "").startswith("application/json"):
                data = response.json()
            else:
                data = None
            results.append((method, path, response.status_code, ms, "OK" if ok else f"EXPECTED {expected}"))
            if not ok:
                failures.append(f"{method} {path}: got {response.status_code}, expected {expected}: {response.text[:200]}")
                return data
            return data

        # --- Core pages / configs ---
        health = call("GET", "/api/health")
        expect(health and health["status"] == "ok" and health["counts"]["news"] > 0, "health should report real news rows")
        expect(health and health["server"]["port"] == 8003, "backend port config must be 8003")
        expect(health and health["frontend"]["port"] == 5176, "frontend port config must be 5176")
        expect(health and FRONTEND_ORIGIN in health["cors"]["allow_origins"], "CORS must allow the 5176 frontend origin")
        expect(health and "PUT" in health["cors"]["allow_methods"] and "POST" in health["cors"]["allow_methods"], "CORS methods incomplete")
        expect(health and "X-Admin-Key" in health["cors"]["allow_headers"] and "Content-Type" in health["cors"]["allow_headers"], "CORS headers incomplete")

        # --- CORS preflight + actual cross-origin requests (frontend :5176 -> backend :8003) ---
        pre_post = client.options(
            BASE + "/api/contact",
            headers={
                "Origin": FRONTEND_ORIGIN,
                "Access-Control-Request-Method": "POST",
                "Access-Control-Request-Headers": "content-type",
            },
        )
        post_allow_methods = pre_post.headers.get("access-control-allow-methods", "")
        results.append(("OPTIONS", "/api/contact (CORS preflight POST)", pre_post.status_code, 0, "OK" if pre_post.status_code == 200 else "FAIL"))
        expect(pre_post.status_code == 200, f"CORS preflight POST failed: {pre_post.status_code}")
        expect(pre_post.headers.get("access-control-allow-origin") == FRONTEND_ORIGIN, "CORS preflight POST must echo the 5176 origin")
        expect("POST" in post_allow_methods and "PUT" in post_allow_methods and "GET" in post_allow_methods, f"CORS allow-methods missing: {post_allow_methods}")

        pre_admin = client.options(
            BASE + "/api/admin/config",
            headers={
                "Origin": FRONTEND_ORIGIN,
                "Access-Control-Request-Method": "PUT",
                "Access-Control-Request-Headers": "content-type,x-admin-key",
            },
        )
        admin_allow_headers = pre_admin.headers.get("access-control-allow-headers", "").lower()
        results.append(("OPTIONS", "/api/admin/config (CORS preflight PUT)", pre_admin.status_code, 0, "OK" if pre_admin.status_code == 200 else "FAIL"))
        expect(pre_admin.status_code == 200, f"CORS preflight PUT failed: {pre_admin.status_code}")
        expect("x-admin-key" in admin_allow_headers and "content-type" in admin_allow_headers, f"CORS allow-headers missing X-Admin-Key/Content-Type: {admin_allow_headers}")

        pre_upload = client.options(
            BASE + "/api/admin/upload",
            headers={
                "Origin": FRONTEND_ORIGIN,
                "Access-Control-Request-Method": "POST",
                "Access-Control-Request-Headers": "content-type,x-admin-key",
            },
        )
        results.append(("OPTIONS", "/api/admin/upload (CORS preflight POST)", pre_upload.status_code, 0, "OK" if pre_upload.status_code == 200 else "FAIL"))
        expect(pre_upload.status_code == 200 and pre_upload.headers.get("access-control-allow-origin") == FRONTEND_ORIGIN, "CORS preflight upload failed")

        cors_get = client.get(BASE + "/api/health", headers={"Origin": FRONTEND_ORIGIN})
        results.append(("GET", "/api/health (Origin :5176)", cors_get.status_code, 0, "OK" if cors_get.headers.get("access-control-allow-origin") == FRONTEND_ORIGIN else "FAIL"))
        expect(cors_get.status_code == 200 and cors_get.headers.get("access-control-allow-origin") == FRONTEND_ORIGIN, "CORS GET must return ACAO for 5176 origin")

        cors_localhost = client.get(BASE + "/api/overview", headers={"Origin": FRONTEND_LOCALHOST_ORIGIN})
        results.append(("GET", "/api/overview (Origin localhost:5176)", cors_localhost.status_code, 0, "OK" if cors_localhost.headers.get("access-control-allow-origin") == FRONTEND_LOCALHOST_ORIGIN else "FAIL"))
        expect(cors_localhost.headers.get("access-control-allow-origin") == FRONTEND_LOCALHOST_ORIGIN, "CORS GET must allow http://localhost:5176")

        cors_lan = client.get(BASE + "/api/overview", headers={"Origin": "http://192.168.1.50:5176"})
        results.append(("GET", "/api/overview (Origin 192.168.1.50:5176)", cors_lan.status_code, 0, "OK" if cors_lan.headers.get("access-control-allow-origin") == "http://192.168.1.50:5176" else "FAIL"))
        expect(cors_lan.headers.get("access-control-allow-origin") == "http://192.168.1.50:5176", "CORS regex should allow private-LAN origins")

        evil_get = client.get(BASE + "/api/health", headers={"Origin": "https://evil.example"})
        results.append(("GET", "/api/health (Origin evil.example)", evil_get.status_code, 0, "OK (no ACAO)" if not evil_get.headers.get("access-control-allow-origin") else "FAIL"))
        expect(not evil_get.headers.get("access-control-allow-origin"), "disallowed origin must not receive ACAO header")

        evil_pre = client.options(
            BASE + "/api/contact",
            headers={"Origin": "https://evil.example", "Access-Control-Request-Method": "POST"},
        )
        results.append(("OPTIONS", "/api/contact (Origin evil.example)", evil_pre.status_code, 0, "EXPECTED 400 (blocked)"))
        expect(evil_pre.status_code == 400, f"disallowed preflight should be rejected, got {evil_pre.status_code}")

        overview = call("GET", "/api/overview")
        expect(overview and overview["categories"] == 7, "overview.categories must be 7")
        expect(overview and overview["apps"] >= 42, "overview.apps must be >= 42")
        expect(overview and overview["news"] > 0 and overview["sources_online"] > 0, "overview must show live sources")
        expect(overview and overview["repos"] > 0, "overview must show real repos")

        site = call("GET", "/api/site")
        expect(site and site["brand"]["name"] == "美善祥 AI", "site brand mismatch")
        expect(site and len(site["blank_slots"]) >= 3, "expected at least 3 blank slots")
        expect(site and site["contact"]["title"], "contact config missing")

        ads = call("GET", "/api/ads")
        expect(ads and ads["title"] == "AI实操训练营", "ad title must be AI实操训练营")
        expect(ads and ads["slot"]["label"] == "AI实操训练营", "ad button slot label mismatch")
        expect(ads and len(ads["videos"]) >= 1, "ad videos missing")
        for video in ads["videos"]:
            media = client.get(BASE + video["src"])
            results.append(("GET", video["src"], media.status_code, 0, "OK" if media.status_code == 200 else "FAIL"))
            expect(media.status_code == 200 and len(media.content) > 10000, f"ad media not served: {video['src']}")

        cats = call("GET", "/api/categories")
        expect(cats and cats["total"] == 7, "expected 7 categories")
        slugs = [c["slug"] for c in cats["items"]]
        expect(slugs == ["finance", "love", "pet", "house", "psychology", "design", "ads"], f"category order mismatch: {slugs}")
        for c in cats["items"]:
            expect(c["app_count"] == 6, f"{c['slug']} should have 6 curated apps")

        featured = call("GET", "/api/apps/featured?limit=8")
        expect(featured and len(featured["items"]) == 8, "expected 8 featured apps")
        expect(all(a["url"].startswith("http") for a in featured["items"]), "featured apps need real official URLs")

        # --- News ---
        news_all = call("GET", "/api/news?limit=7&group=all")
        expect(news_all and len(news_all["items"]) == 7 and news_all["total"] > 50, "news all should return real rows")
        expect(news_all and all(i["link"].startswith("http") for i in news_all["items"]), "news links must be external http(s)")
        for group in ("cn", "global", "official"):
            data = call("GET", f"/api/news?limit=7&group={group}")
            expect(data and len(data["items"]) > 0, f"news group {group} returned no items")
            expect(data and all(i["source_group"] == group for i in data["items"]), f"news group {group} filter mismatch")

        ticker = call("GET", "/api/news/ticker?limit=12")
        expect(ticker and len(ticker["items"]) == 12, "ticker should return 12 items")

        refreshed = call("POST", "/api/news/refresh")
        expect(refreshed and refreshed["sources_ok"] >= 10, "news refresh should reach live sources")

        # --- Categories detail + market ---
        for c in cats["items"]:
            slug = c["slug"]
            detail = call("GET", f"/api/categories/{slug}")
            expect(detail and len(detail["apps"]) == 6, f"{slug}: expected 6 apps")
            expect(detail and len(detail["news"]) == 4, f"{slug}: expected 4 news cards")
            expect(detail and len(detail["repos"]) >= 3, f"{slug}: expected >= 3 repos")
            if slug == "finance":
                expect(detail and detail.get("market") and len(detail["market"]["items"]) == 5, "finance market should have 5 indices")

        market = call("GET", "/api/market/indices")
        expect(market and len(market["items"]) == 5, "market indices should return 5 rows")
        expect(market and all(i["price"] > 0 for i in market["items"]), "market prices must be positive")

        # --- Contact (real SQLite insert, cleaned up afterwards) ---
        contact_payload = {
            "name": "接口冒烟测试",
            "contact": "smoke-test@example.com",
            "project_type": "AI 应用定制",
            "budget": "1–5 万元",
            "message": "这是一条自动化冒烟测试提交，用于验证联系表单接口与 SQLite 写入，测试完成后会自动清理。",
        }
        contact = call("POST", "/api/contact", json=contact_payload)
        expect(contact and contact["ticket_no"].startswith("MSX-"), "contact should return ticket number")
        if contact:
            created_contact = contact["ticket_no"]
            status = call("GET", f"/api/contact/{created_contact}")
            expect(status and status["status"] == "received", "contact lookup should work")

        # --- Admin config + media upload ---
        headers = {"X-Admin-Key": ADMIN_KEY}
        admin_cfg = call("GET", "/api/admin/config", headers=headers)
        expect(admin_cfg and admin_cfg["ad"]["title"] == "AI实操训练营", "admin config should load ad config")
        no_key = client.get(BASE + "/api/admin/config")
        results.append(("GET", "/api/admin/config (no key)", no_key.status_code, 0, "EXPECTED 401"))
        expect(no_key.status_code == 401, "admin config without key must be 401")
        if admin_cfg:
            saved = call(
                "PUT",
                "/api/admin/config",
                headers=headers,
                json={"ad": admin_cfg["ad"], "blank_slots": admin_cfg["blank_slots"]},
            )
            expect(saved and saved["ad"]["updated_at"], "admin save should return updated config")

        sample_video = ADS_DIR / "training-03.mp4"
        if sample_video.exists():
            with sample_video.open("rb") as fh:
                uploaded = call(
                    "POST",
                    "/api/admin/upload",
                    headers=headers,
                    files={"file": ("smoke-upload.mp4", fh, "video/mp4")},
                    data={"kind": "video"},
                )
            expect(uploaded and uploaded["url"].startswith("/media/ads/upload-"), "upload should return media URL")
            if uploaded:
                uploaded_file = ADS_DIR / uploaded["name"]
                media_resp = client.get(BASE + uploaded["url"])
                results.append(("GET", uploaded["url"], media_resp.status_code, 0, "OK" if media_resp.status_code == 200 else "FAIL"))
                expect(media_resp.status_code == 200 and media_resp.headers.get("content-type", "").startswith("video/"), "uploaded video should be served")

        # --- Category refresh (live news + GitHub + market) ---
        cat_refresh = call("POST", "/api/categories/finance/refresh")
        expect(cat_refresh and "refresh" in cat_refresh, "category refresh should include refresh summary")
        expect(cat_refresh and len(cat_refresh["news"]) == 4 and len(cat_refresh["repos"]) >= 3, "refreshed category payload incomplete")

        # --- SPA routes served by FastAPI ---
        for route in ("/", "/category/finance", "/admin"):
            resp = client.get(BASE + route)
            results.append(("GET", route, resp.status_code, 0, "OK" if resp.status_code == 200 and "text/html" in resp.headers.get("content-type", "") else "FAIL"))
            expect(resp.status_code == 200 and "<div id=\"root\">" in resp.text, f"SPA route failed: {route}")

    # Cleanup test contact + uploaded file (only artifacts created by this script)
    if created_contact:
        with sqlite3.connect(DB_PATH) as conn:
            conn.execute("DELETE FROM contacts WHERE ticket_no = ?", (created_contact,))
    if uploaded_file and uploaded_file.exists():
        uploaded_file.unlink()

    print(f"\n{'METHOD':<6} {'PATH':<52} {'STATUS':<7} {'TIME':<8} RESULT")
    print("-" * 92)
    for method, path, status, ms, note in results:
        print(f"{method:<6} {path[:52]:<52} {status:<7} {(str(ms) + 'ms'):<8} {note}")

    print("-" * 92)
    total = len(results)
    passed = sum(1 for r in results if r[4].startswith("OK"))
    print(f"Total requests: {total} | Passed: {passed} | Failed checks: {len(failures)}")
    if failures:
        print("\nFAILURES:")
        for f in failures:
            print(" -", f)
        return 1
    print("All API checks returned HTTP 200 with real data.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
