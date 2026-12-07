"""لقطات سيناريو عراقي لخريطة الشركة والخريطة الجغرافية داخل غرفة القيادة.
التشغيل: .venv/bin/python scripts/company-map-screenshots.py [base_url]
يفترض خادماً محلياً وجلسة مُهيّأة (كوكي sezar_session = 64 حرف a) — انظر docs/COMPANY_MAP_AR.md.
"""
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:3000"
OUT = Path("docs/ui-screenshots")
OUT.mkdir(parents=True, exist_ok=True)
TOKEN = "a" * 64


def cookies(context):
    context.add_cookies([{"name": "sezar_session", "value": TOKEN, "domain": "127.0.0.1", "path": "/"}])


def watch(page, errors):
    page.on("console", lambda message: errors.append(message.text) if message.type == "error" else None)
    page.on("pageerror", lambda error: errors.append(str(error)))


def main():
    errors: list[str] = []
    with sync_playwright() as p:
        browser = p.chromium.launch()
        desktop = browser.new_context(viewport={"width": 1440, "height": 1000}, locale="ar-IQ")
        cookies(desktop)
        page = desktop.new_page()
        watch(page, errors)
        page.goto(f"{BASE}/company-map", wait_until="networkidle")
        page.wait_for_selector("svg[aria-label^='خريطة']")
        page.wait_for_timeout(900)
        page.screenshot(path=str(OUT / "company-map-desktop.png"), full_page=True)
        print("nav:", page.get_by_role("button", name="خريطة الشركة").count())

        page.get_by_label("المحافظة").select_option(label="البصرة")
        page.wait_for_timeout(1400)
        page.screenshot(path=str(OUT / "company-map-desktop-basra.png"), full_page=False)
        print("detail visible:", page.locator(".cm-detail.open").count())

        page.get_by_label("الطبقة").select_option("credit")
        page.get_by_role("button", name="المبيعات والربحية").count()
        page.wait_for_timeout(900)
        page.screenshot(path=str(OUT / "company-map-desktop-credit.png"), full_page=False)

        page.get_by_label("البلد").select_option(label="الأردن")
        page.wait_for_timeout(1200)
        page.screenshot(path=str(OUT / "company-map-desktop-jordan.png"), full_page=False)
        page.get_by_label("البلد").select_option(label="العراق")
        page.get_by_label("المحافظة").select_option("all")
        page.wait_for_timeout(800)

        page.goto(f"{BASE}/command-room", wait_until="networkidle")
        page.wait_for_selector("figure[aria-label='خريطة العراق — القضايا وفجوة المساهمة']")
        page.wait_for_timeout(800)
        page.locator("figure[aria-label='خريطة العراق — القضايا وفجوة المساهمة']").screenshot(
            path=str(OUT / "command-room-geo-map.png"))

        mobile = browser.new_context(viewport={"width": 390, "height": 844}, locale="ar-IQ", is_mobile=True)
        cookies(mobile)
        phone = mobile.new_page()
        watch(phone, errors)
        phone.goto(f"{BASE}/company-map", wait_until="networkidle")
        phone.wait_for_selector("svg[aria-label^='خريطة']")
        phone.wait_for_timeout(900)
        phone.screenshot(path=str(OUT / "company-map-mobile.png"), full_page=True)
        phone.get_by_label("المحافظة").select_option(label="بغداد")
        phone.wait_for_timeout(1300)
        phone.screenshot(path=str(OUT / "company-map-mobile-detail.png"), full_page=False)
        print("mobile drawer:", phone.locator(".cm-detail.open").count())

        browser.close()
    print("errors:", errors)
    if errors:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
