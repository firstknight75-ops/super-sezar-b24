import os
from playwright.sync_api import sync_playwright, expect
from browser_session import ORIGIN, sign_in

PERMISSION = "العميل الموحد — الأقسام"


def owner_row(page):
    return page.locator("article.erp-user").filter(has_text="ceasar")


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH", "/usr/bin/chromium"), args=["--no-sandbox"])
    page = browser.new_page()
    page.goto(ORIGIN)
    sign_in(page, "marwa.admin")
    page.goto(ORIGIN + "/settings")
    # The shell title and the screen header both read إدارة الحسابات.
    expect(page.get_by_role("heading", name="إدارة الحسابات", exact=True).first).to_be_visible()

    owner_row(page).locator(".erp-user-head").click()
    expect(owner_row(page).get_by_text("حساب محمي")).to_have_count(0)
    # The owner's scope stays full: no city form, only the note that says so.
    expect(owner_row(page).get_by_text("لا يُقيَّد نطاق المالك", exact=False).first).to_be_visible()
    expect(owner_row(page).locator("input[name='cities']")).to_have_count(0)
    box = owner_row(page).get_by_label(PERMISSION, exact=True)
    expect(box).to_be_checked()
    assert box.is_enabled(), "the owner's permission toggle is still disabled"
    # نبض الشركة opens strategy for the owner and cannot be taken away.
    pulse = owner_row(page).get_by_label("نبض الشركة", exact=True)
    expect(pulse).to_be_checked()
    assert pulse.is_disabled(), "the owner's company pulse can still be revoked"

    # The box is server-confirmed: it flips only after the save returns.
    box.click()
    expect(page.get_by_role("status")).to_contain_text("سُحبت صلاحية " + PERMISSION)
    expect(box).not_to_be_checked()

    # The owner's own session loses that screen while the grant is revoked.
    owner = browser.new_context().new_page()
    owner.goto(ORIGIN)
    sign_in(owner, "ceasar")
    owner.goto(ORIGIN + "/workbench")
    expect(owner).to_have_url(ORIGIN + "/me")
    expect(owner.locator(".sezar-nav a[href='/workbench']")).to_have_count(0)
    expect(owner.get_by_role("navigation", name="الشاشات")).to_be_visible()
    expect(owner.locator(".sezar-nav a[href='/view-group']")).to_have_count(0)

    page.reload()
    owner_row(page).locator(".erp-user-head").click()
    expect(owner_row(page).get_by_label(PERMISSION, exact=True)).not_to_be_checked()
    owner_row(page).get_by_label(PERMISSION, exact=True).click()
    expect(page.get_by_role("status")).to_contain_text("مُنحت صلاحية " + PERMISSION)
    expect(owner_row(page).get_by_label(PERMISSION, exact=True)).to_be_checked()
    expect(page.locator(".erp-audit")).to_contain_text("منح " + PERMISSION)
    owner.reload()
    expect(owner.locator(".sezar-nav a[href='/view-group']")).to_have_text("العميل الموحد عبر الأقسام")
    expect(owner.locator(".sezar-nav a[href='/weekly-report']")).to_be_visible()

    owner.goto(ORIGIN + "/account-settings")
    visibility = owner.get_by_label("ملخص مؤشرات الأسبوع", exact=True)
    expect(visibility).to_be_checked()
    visibility.click()
    expect(owner.get_by_role("status")).to_contain_text("أُخفيت صفحة ملخص مؤشرات الأسبوع")
    owner.goto(ORIGIN + "/view-weekly")
    expect(owner.get_by_text("هذه المساحة خارج صلاحيات الحساب.", exact=True)).to_be_visible()
    expect(owner.locator(".sezar-nav a[href='/view-weekly']")).to_have_count(0)
    expect(owner.locator(".sezar-nav a[href='/weekly-report']")).to_be_visible()
    owner.goto(ORIGIN + "/account-settings")
    expect(visibility).not_to_be_checked()
    visibility.click()
    expect(owner.get_by_role("status")).to_contain_text("ظهرت صفحة ملخص مؤشرات الأسبوع")
    owner.goto(ORIGIN + "/view-weekly")
    expect(owner.get_by_role("note").get_by_text("صفحة توضيحية")).to_be_visible()

    page.goto(ORIGIN + "/account-settings")
    expect(page.get_by_role("heading",name="ظهور الصفحات",exact=True)).to_have_count(0)
    page.get_by_label("لغة الواجهة",exact=True).select_option("en")
    page.get_by_label("الاسم الظاهر",exact=True).fill("Marwa Profile")
    page.get_by_label("تقليل الحركة",exact=True).check()
    page.get_by_role("button",name="حفظ التغييرات",exact=True).click()
    expect(page.get_by_role("heading",name="Settings",exact=True)).to_be_visible()
    expect(page.get_by_role("status")).to_contain_text("Settings saved.")
    expect(page.locator("html")).to_have_attribute("data-reduce-motion","true")
    page.reload()
    expect(page.get_by_label("Display name",exact=True)).to_have_value("Marwa Profile")
    expect(page.get_by_label("Interface language",exact=True)).to_have_value("en")
    page.get_by_label("Interface language",exact=True).select_option("ar")
    page.get_by_role("button",name="Save changes",exact=True).click()
    expect(page.get_by_role("heading",name="إعدادات",exact=True)).to_be_visible()
    page.goto(ORIGIN + "/settings")

    me = page.locator("article.erp-user").filter(has_text="marwa.admin")
    me.locator(".erp-user-head").click()
    expect(me.get_by_text("لا يمكنك تعديل صلاحياتك")).to_be_visible()
    assert me.get_by_label("موثوقية البيانات", exact=True).is_disabled(), "the app manager can edit their own permissions"

    # The recovery button appears only while a baseline screen is missing.
    owner.goto(ORIGIN)
    expect(owner.get_by_role("heading", name="المطلوب مني", exact=True)).to_be_visible()
    expect(owner.get_by_role("button", name="استعادة صلاحياتي الأساسية")).to_have_count(0)
    owner_row(page).locator(".erp-user-head").click()
    owner_row(page).get_by_label("قواعد الانحرافات", exact=True).click()
    expect(page.get_by_role("status")).to_contain_text("سُحبت صلاحية قواعد الانحرافات")
    owner.reload()
    expect(owner.locator(".sezar-nav a[href='/rules']")).to_have_count(0)
    expect(owner.get_by_role("button", name="استعادة صلاحياتي الأساسية")).to_be_visible()
    owner.get_by_role("button", name="استعادة صلاحياتي الأساسية").click()
    expect(owner.locator(".sezar-nav a[href='/rules']")).to_be_visible(timeout=10000)
    expect(owner.get_by_role("button", name="استعادة صلاحياتي الأساسية")).to_have_count(0)
    # Only the owner has a recovery button; every other role never sees it.
    other = browser.new_context().new_page()
    other.goto(ORIGIN)
    sign_in(other, "sales.lead")
    expect(other.get_by_role("heading", name="المطلوب مني", exact=True)).to_be_visible()
    expect(other.get_by_role("button", name="استعادة صلاحياتي الأساسية")).to_have_count(0)
    # Other accounts keep their editable city scope.
    omar = page.locator("article.erp-user").filter(has_text="omar.sales")
    omar.locator(".erp-user-head").click()
    expect(omar.locator("input[name='cities']")).to_have_count(1)

    # Another role never gets the owner's recovery button, even with a missing screen.
    price = omar.get_by_label("الأسعار والعروض", exact=True)
    expect(price).to_be_checked()
    price.click()
    expect(page.get_by_role("status")).to_contain_text("سُحبت صلاحية الأسعار والعروض")
    other = browser.new_context().new_page()
    other.goto(ORIGIN)
    sign_in(other, "omar.sales")
    other.goto(ORIGIN + "/me")
    expect(other.get_by_role("heading", name="المطلوب مني", exact=True)).to_be_visible()
    expect(other.get_by_role("button", name="استعادة صلاحياتي الأساسية")).to_have_count(0)
    page.reload()
    omar.locator(".erp-user-head").click()
    omar.get_by_label("الأسعار والعروض", exact=True).click()
    expect(page.get_by_role("status")).to_contain_text("مُنحت صلاحية الأسعار والعروض")
    print("PASS accounts screen grants and revokes the owner's permissions and keeps self-editing locked")
