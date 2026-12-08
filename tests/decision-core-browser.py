"""Browser smoke test of the running production app. Requires Playwright."""
import json
import os
from playwright.sync_api import expect, sync_playwright

from browser_session import ORIGIN, sign_in, sign_out

chromium_path = os.getenv("CHROMIUM_PATH") or os.getenv("SEZAR_TEST_CHROMIUM")
cases = (
    ("تحويل المخزون", "نتيجة تحويل المخزون", "الكميات المقترحة"),
    ("أهلية الصلاحية", "نتيجة أهلية الصلاحية", "الرصيد المؤهل"),
    ("توقع الطلب", "نتيجة توقع الطلب", "الكميات اليومية المتوقعة"),
    ("حساسية السعر", "نتيجة حساسية السعر", "فرق المساهمة (د.ع)"),
)

def calculation_reply(response):
    assert response.ok, response.text()
    if "ndjson" not in response.headers.get("content-type", ""):
        return response.json()
    frames = [json.loads(line) for line in response.text().splitlines() if line]
    assert frames and "reply" in frames[-1], frames
    return frames[-1]["reply"]

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=chromium_path, args=["--no-sandbox"])
    desktop = browser.new_page(viewport={"width": 1300, "height": 950})
    errors = []
    desktop.on("pageerror", lambda err: errors.append(str(err)))
    desktop.goto(ORIGIN)
    sign_in(desktop, "ceasar")
    desktop.locator(".sezar-nav a[href='/mind-lab']").click()
    for label, heading, marker in cases:
        desktop.get_by_role("button", name=label, exact=True).click()
        with desktop.expect_response(lambda res: res.url.endswith("/api/decision-core")) as request:
            desktop.get_by_role("button", name="احسب مثالاً اصطناعياً").click()
        value = calculation_reply(request.value)
        assert request.value.status == 200 and value["engine"] == "sezar_core/0.1.0"
        assert value["input_mode"] == "example"
        expect(desktop.get_by_test_id("core-result")).to_have_text(heading)
        expect(desktop.get_by_text(marker, exact=True)).to_be_visible()
        print(heading, value["result"]["status"])

    # Change an input in the real UI and verify the Python response changes.
    desktop.get_by_role("button", name="تحويل المخزون", exact=True).click()
    for label, value in (
        ("مرجع المدخلات","كشف اختبار ميداني"),("المستودع المانح","المانح A"),
        ("الصنف","SKU-X"),("الفائض القابل للتحويل (وحدة)","10"),("وزن الوحدة بمقياس السعة","2"),
        ("مستودع الاستقبال","المستقبِل B"),("الطلب المتبقي (وحدة)","6"),("سعة الاستقبال","8"),
        ("سعة الرحلة","8"),("كلفة نقص الوحدة (د.ع)","20"),("كلفة الرحلة الثابتة (د.ع)","3"),
        ("كلفة نقل الوحدة (د.ع)","2"),("المدة إلى الوصول (أيام)","1"),
    ):
        desktop.get_by_label(label, exact=True).fill(value)
    for capacity, units in (("8", 4), ("6", 3)):
        desktop.get_by_label("سعة الاستقبال", exact=True).fill(capacity)
        with desktop.expect_response(lambda res: res.url.endswith("/api/decision-core")) as request:
            desktop.get_by_role("button", name="احسب من المدخلات").click()
        output = calculation_reply(request.value)
        assert output["data_reference"] == "كشف اختبار ميداني"
        assert output["result"]["moves"][0]["units"] == units and output["result"]["verification"]["feasible"]
        expect(desktop.get_by_test_id("core-result")).to_have_text("نتيجة تحويل المخزون")

    sign_out(desktop)
    sign_in(desktop, "omar.sales")
    desktop.locator(".sezar-nav a[href='/inventory']").click()
    desktop.get_by_role("link", name="احسب بدائل التحويل", exact=True).click()
    expect(desktop.get_by_role("button", name="تحويل المخزون", exact=True)).to_have_attribute("aria-pressed", "true")
    assert not errors, errors
    print("Four live UI calculations, altered manual capacity and desktop navigation passed.")
