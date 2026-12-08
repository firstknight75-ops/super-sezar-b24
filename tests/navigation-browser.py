import os
from playwright.sync_api import sync_playwright, expect
from browser_session import ORIGIN, sign_in

with sync_playwright() as pw:
    page = pw.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH", "/usr/bin/chromium"), args=["--no-sandbox"]).new_page()
    page.add_init_script("""
        window.documentMarker = Math.random();
        window.loginShown = false;
        new MutationObserver(() => {
          if (document.querySelector('.erp-login')) window.loginShown = true;
        }).observe(document, {subtree:true,childList:true});
    """)
    page.goto(ORIGIN)
    expect(page.get_by_role("heading", name="الدخول إلى حسابك")).to_be_visible()
    sign_in(page, "ceasar")
    expect(page.locator(".sezar-nav a[href='/workbench']")).to_have_count(0)
    expect(page.locator("main a[href^='/cases/']").first).to_be_visible()
    case_url = page.locator("main a[href^='/cases/']").first.get_attribute("href")
    marker = page.evaluate("window.documentMarker")
    page.evaluate("window.loginShown = false")
    page.locator(".sezar-nav a[href='/command-room']").click()
    expect(page.get_by_role("heading", name="غرفة القيادة", exact=True).first).to_be_visible()
    expect(page.locator(".desk-row").first).to_be_visible()
    assert not page.evaluate("window.loginShown"), "Login form flashed during authenticated navigation"
    assert page.evaluate("window.documentMarker") == marker, "Navigation reloaded the page"
    page.locator("a[href='/me']").first.click()
    page.locator(f"main a[href='{case_url}']").click()
    expect(page.get_by_label("سجل القضية")).to_be_visible()
    page.get_by_role("button",name="قارن الاستمرار والتحويل والعرض").click()
    expect(page.get_by_role("heading",name="محاكاة بدائل القضية")).to_be_visible()
    page.go_back()
    page.get_by_role("button", name="العودة إلى الشاشة").click()
    expect(page.get_by_role("heading",name="المطلوب مني",exact=True)).to_be_visible()
    page.set_viewport_size({"width":390,"height":844})
    page.get_by_role("button",name="القائمة",exact=True).click()
    drawer=page.get_by_role("dialog")
    expect(drawer.locator("a[href='/workbench']")).to_have_count(0)
    drawer.get_by_role("link",name="الأهداف والمؤشرات الاستراتيجية").click()
    expect(page.get_by_role("heading",name="الأهداف والمؤشرات الاستراتيجية",exact=True)).to_be_visible()
    expect(drawer).not_to_be_visible()
    page.go_back()
    expect(page.get_by_role("heading",name="المطلوب مني",exact=True)).to_be_visible()
    assert not page.evaluate("window.loginShown")
    assert page.evaluate("window.documentMarker") == marker
    page.route("**/api/access/session", lambda route: route.fulfill(status=503,json={"error":"غير متاح"}))
    with page.expect_response(lambda response: response.url.endswith("/api/access/session")):
        page.evaluate("window.dispatchEvent(new Event('focus'))")
    expect(page.locator(".desk")).to_be_visible()
    page.unroute("**/api/access/session")
    page.reload()
    expect(page.get_by_role("heading",name="المطلوب مني",exact=True)).to_be_visible()
    assert not page.evaluate("window.loginShown")
    page.get_by_role("button",name="القائمة",exact=True).click()
    page.get_by_role("dialog").get_by_role("button",name="تسجيل الخروج").click()
    expect(page.get_by_role("heading",name="الدخول إلى حسابك")).to_be_visible()
    print("Navigation, browser history, session interruption, reload and logout passed.")
