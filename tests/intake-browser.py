"""Exercise file upload and template generation in an isolated browser."""
import os
from secrets import token_urlsafe
from zipfile import ZipFile
from playwright.sync_api import sync_playwright, expect
from browser_session import ORIGIN, sign_in

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH","/usr/bin/chromium"),args=["--no-sandbox"])
    page = browser.new_page(accept_downloads=True)
    page.goto(ORIGIN+"/data-center")
    sign_in(page,"marwa.admin")
    page.goto(ORIGIN+"/me")
    expect(page.get_by_role("heading",name="إجراءات حسابك")).to_be_visible()
    expect(page.locator("main").get_by_role("link",name="مركز استيراد البيانات")).to_be_visible()
    page.goto(ORIGIN+"/data-center")
    history_url="**/api/intake"
    page.route(history_url,lambda route:route.fulfill(status=503,json={"error":"fixture"}))
    page.reload()
    page.get_by_text("سجل الدفعات",exact=True).click()
    expect(page.get_by_text("تعذّر تحديث سجل الدفعات.",exact=False)).to_be_visible()
    page.unroute(history_url)
    page.get_by_role("button",name="أعد المحاولة").click()
    expect(page.get_by_text("تعذّر تحديث سجل الدفعات.",exact=False)).to_have_count(0)
    page.get_by_label("نوع البيانات").select_option("products")
    with page.expect_download() as download:
        page.get_by_role("button", name="نزّل قالب Excel").click()
    with ZipFile(download.value.path()) as book:
        assert "xl/worksheets/sheet1.xml" in book.namelist()
    page.locator("input[type=file]").set_input_files({
        "name":"products.csv","mimeType":"text/csv","buffer":"code,name,category,unit,source\nD1,عصير,مشروبات,كرتون,DEMO\n".encode()
    })
    page.get_by_role("button", name="معاينة وفحص قبل الحفظ").click()
    expect(page.get_by_text("المعاينة ناجحة.",exact=False)).to_be_visible()
    page.get_by_role("button", name="احفظ الدفعة كاملة").click()
    expect(page.get_by_text("حُفظت الدفعة كاملة.",exact=True)).to_be_visible()
    page.goto(ORIGIN+"/rules")
    page.get_by_label("الأيام المتتالية").fill("3")
    page.get_by_role("button",name="احفظ هبوط المبيعات").click()
    expect(page.get_by_text("حُفظت القاعدة.",exact=False)).to_be_visible()
    page.reload()
    expect(page.get_by_label("الأيام المتتالية")).to_have_value("3")
    page.goto(ORIGIN+"/settings")
    page.get_by_role("button",name="إضافة مستخدم").click()
    page.get_by_label("الاسم الكامل").fill("حساب اختبار التكامل")
    page.get_by_label("اسم الدخول").fill("integration.sales")
    page.locator('select[name="role"]').select_option("sales")
    password=token_urlsafe(24)
    page.get_by_label("كلمة المرور الأولية").fill(password)
    page.get_by_role("button",name="أنشئ الحساب").click()
    expect(page.get_by_text("أُنشئ الحساب وأصبح جاهزاً للدخول.")).to_be_visible()
    page.reload()
    expect(page.get_by_role("button",name="حساب اختبار التكامل").get_by_text("integration.sales",exact=True)).to_be_visible()
    second=browser.new_page()
    second.goto(ORIGIN)
    second.get_by_label("اسم الدخول").fill("integration.sales")
    second.get_by_label("كلمة المرور").fill(password)
    second.get_by_role("button",name="تسجيل الدخول").click()
    expect(second.get_by_role("heading",name="المطلوب مني",exact=True)).to_be_visible()
    second.goto(ORIGIN+"/settings")
    expect(second.get_by_text("هذه المساحة خارج صلاحيات الحساب.")).to_be_visible()
    browser.close()
    print("PASS Excel template download, CSV mapping and import, rules edit, durable account creation and permission checks")
