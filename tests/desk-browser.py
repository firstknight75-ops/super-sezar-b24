from playwright.sync_api import sync_playwright,expect
from browser_session import ORIGIN,sign_in
import os
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH","/usr/bin/chromium"),args=["--no-sandbox"])
    page=browser.new_page()
    page.goto(ORIGIN)
    sign_in(page,"ceasar")
    expect(page.get_by_role("heading",name="المطلوب مني",exact=True)).to_be_visible()
    expect(page).to_have_url(ORIGIN+"/")
    page.reload()
    expect(page.get_by_role("heading",name="المطلوب مني",exact=True)).to_be_visible()
    page.locator("main a[href^='/cases/']").first.click()
    expect(page.locator("form.cc-form").first).to_be_visible()
    address=page.url
    page.reload()
    expect(page.locator("form.cc-form").first).to_be_visible()
    assert page.url==address and "#" not in address
    page.get_by_role("button", name="قارن الاستمرار والتحويل والعرض").click()
    expect(page.get_by_role("heading",name="محاكاة بدائل القضية")).to_be_visible()
    page.get_by_label("أفق المحاكاة بالأيام").fill("7")
    page.get_by_label("السيولة المخصصة").fill("1000")
    for name in ("الاستمرار","التحويل"):
        alternative=page.get_by_role("group",name=name,exact=True)
        for label,value in {
            "المسؤول عن التنفيذ":"المشرف","مرجع الأرقام":"FIXTURE","الافتراضات":"مدخلات اختبار",
            "الطلب اليومي المنخفض":"3","الطلب اليومي الأرجح":"5","الطلب اليومي المرتفع":"7",
            "سعر الوحدة":"10","كلفة الوحدة":"5","المخزون الابتدائي":"20",
            "مدة الصلاحية المتبقية بالأيام":"10","سعة الخدمة اليومية":"10","يوم القياس من اكتمال التنفيذ":"7",
        }.items():
            alternative.get_by_label(label,exact=(label!="الافتراضات")).fill(value)
    page.get_by_role("button",name="قارن البدائل",exact=True).click()
    results=page.get_by_label("نتائج محاكاة البدائل")
    expect(results).to_be_visible()
    table=results.get_by_role("table")
    expect(table.get_by_role("columnheader",name="قابلية التنفيذ")).to_be_visible()
    expect(table.get_by_role("columnheader",name="الجدوى المالية")).to_be_visible()
    expect(table.get_by_role("row").filter(has_text="التحويل")).to_contain_text("كمية التحويل صفر")
    page.get_by_role("button", name="احسب مثالاً اصطناعياً").click()
    expect(page.get_by_test_id("core-result")).to_contain_text("مقارنة بدائل القضية", timeout=18000)
    expect(page.get_by_text("البديل الموصى به · تحويل مخزون", exact=False)).to_be_visible()
    expect(page.get_by_role("columnheader", name="فاقد المانح")).to_be_visible()
    if os.environ.get("SEZAR_TEST_GUROBI") == "1":
        page.get_by_label("محلّل بديل التحويل").select_option("gurobi")
        page.get_by_role("button", name="احسب مثالاً اصطناعياً").click()
        expect(page.get_by_text("Gurobi", exact=True)).to_be_visible(timeout=18000)
    if os.environ.get("SEZAR_TEST_PYOMO") == "1":
        page.goto(address)
        page.get_by_role("button", name="وزّع الميزانية على الإجراءات").click()
        page.get_by_role("button", name="احسب مثالاً اصطناعياً").click()
        expect(page.get_by_test_id("core-result")).to_contain_text("توزيع الميزانية", timeout=18000)
        expect(page.get_by_test_id("core-result").locator("..").get_by_text("HiGHS عبر Pyomo", exact=True)).to_be_visible()
        expect(page.get_by_role("columnheader",name="الفاقد (د.ع)",exact=True)).to_be_visible()
        expect(page.get_by_text("مقارنة مستويات الميزانية (د.ع)",exact=True)).to_be_visible()
        expect(page.get_by_text("أوزان السيناريوهات المدخلة",exact=False)).to_be_visible()
    if os.environ.get("SEZAR_TEST_MHA") == "1":
        page.goto(address)
        page.get_by_role("button", name="وزّع الميزانية على الإجراءات").click()
        for method in ("mha_pso", "mha_gwo"):
            page.get_by_label("محلّل خطة الفروع").select_option(method)
            page.get_by_role("button", name="احسب مثالاً اصطناعياً").click()
            expect(page.get_by_text("أفضل خطة متحققة وجدها البحث",exact=True)).to_be_visible(timeout=18000)
            expect(page.get_by_text("المثالية غير مثبتة",exact=False)).to_be_visible()
    if os.environ.get("SEZAR_TEST_BATCH") == "1":
        page.goto(address)
        page.get_by_role("button", name="قارن المحللات على خطة القضية").click()
        page.get_by_role("button", name="احسب مثالاً اصطناعياً").click()
        expect(page.get_by_text("نتائج التشغيل الجماعي",exact=True)).to_be_visible(timeout=18000)
        expect(page.get_by_text("أفضل نتيجة بين الخطط المتحققة",exact=False)).to_be_visible()
        with page.expect_download() as download:
            page.get_by_role("button", name="نزّل نتائج المقارنة").click()
        assert download.value.suggested_filename.endswith(".json")
    page.goto(ORIGIN+"/settings")
    expect(page.get_by_text("هذه المساحة خارج صلاحيات الحساب.")).to_be_visible()
    page.set_viewport_size({"width":390,"height":844})
    page.goto(ORIGIN+"/command-room")
    expect(page.get_by_text("أين تتسع فجوة المساهمة؟").first).to_be_visible()
    assert page.evaluate("document.documentElement.scrollWidth<=window.innerWidth")
    page.get_by_role("button",name="القائمة",exact=True).click()
    menu=page.get_by_role("dialog")
    expect(menu.get_by_role("navigation",name="الشاشات")).to_be_visible()
    expect(menu.get_by_role("link",name="غرفة القيادة")).to_have_attribute("aria-current","page")
    menu.get_by_role("link",name="الميزانية وأهداف المبيعات").click()
    expect(page.get_by_role("heading",name="الفعلي مقابل الخطة الشهرية")).to_be_visible()
    expect(page.get_by_label("الفرع أو الصنف")).to_be_visible()
    assert page.evaluate("document.documentElement.scrollWidth<=window.innerWidth")
    browser.close()
    print("PASS desktop deep link, reload, authorization, and mobile command room")

# Approved snapshots are rendered in the current workspace, not the old demo shell.
from uuid import uuid4

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH","/usr/bin/chromium"),args=["--no-sandbox"])
    page = browser.new_page()
    page.goto(ORIGIN)
    sign_in(page,"ceasar")
    state = page.request.get(ORIGIN+"/api/cycle").json()
    record = next(case for case in state["cases"] if case["stage"] == "proposed" and case["topic"] != "offer")
    horizon = (record.get("windows") or [1,3,7])[-1]
    common = {"name":"خط الأساس","kind":"continue","executor":"المشرف","reference":"fixture-lab",
        "assumption":"اختبار المتابعة","measureDay":horizon,"demand":[3,5,7],"price":10,"unitCost":4,
        "stock":20,"inbound":0,"arrivalDay":0,"shelfLife":30,"coldLoss":0,"transport":0,"cooling":0,
        "intervention":0,"capacity":10,"receivables":0,"collectionRate":0,"creditLoss":0,"donorLoss":0}
    bridge_period={"units":20,"price":10,"discount":0,"purchase":4,"freight":0,"service":0,"source":"fixture-plan"}
    data={"horizon":horizon,"cashBudget":1000,"selectedIndex":1,
          "alternatives":[common,{**common,"kind":"operations","name":"تحسين الخدمة","stock":40}],
          "contribution":{"plan":bridge_period,"actual":{**bridge_period,"units":10,"source":"fixture-actual"}}}
    result=page.request.post(ORIGIN+"/api/cases/"+record["id"]+"/scenario?operation=case_lab",data=data)
    assert result.ok
    run_id = result.json()["run_id"]
    approval = page.request.post(ORIGIN+"/api/cycle",data={
        "id":record["id"],"version":record["version"],"request":str(uuid4()),"action":"approve",
        "approvedBudget":100,"approvedTarget":200,"runId":run_id,
    })
    assert approval.ok
    page.goto(ORIGIN+"/cases/"+record["id"])
    page.get_by_text("خط الأساس والبديل وسجل القرار",exact=True).click()
    page.get_by_text("لقطة القرار المعتمد",exact=True).click()
    expect(page.get_by_text("يدوي",exact=True)).to_be_visible()
    expect(page.get_by_text(run_id,exact=False)).to_be_visible()
    page.get_by_text("المدخلات المحفوظة",exact=True).click()
    expect(page.get_by_text('"selectedIndex": 1',exact=False)).to_be_visible()
    expect(page.get_by_role("heading",name="تفسير فرق المساهمة")).to_be_visible()
    expect(page.get_by_role("heading",name="التوقع والهدف المعتمد والأثر المقاس")).to_be_visible()
    page.goto(ORIGIN+"/mind-lab?case="+record["id"])
    expect(page.get_by_label("أفق المحاكاة بالأيام")).to_have_value(str(horizon))
    target=page.get_by_role("group",name="تحسين الخدمة",exact=True)
    target.get_by_label("مرجع الأرقام").fill("fixture-revised")
    page.get_by_role("button",name="قارن البدائل",exact=True).click()
    page.get_by_role("button",name="احفظ تحديث التوقع",exact=True).click()
    expect(page.get_by_text("يظهر في متابعة الهدف المعتمد.",exact=False)).to_be_visible()
    page.goto(ORIGIN+"/cases/"+record["id"])
    expect(page.get_by_text("مدخلات التوقع تختلف عن اللقطة المعتمدة.",exact=False)).to_be_visible()
    expect(page.get_by_text("fixture-revised",exact=False)).to_be_visible()
    page.goto(ORIGIN+"/strategy")
    expect(page.get_by_role("heading",name="الأهداف والمؤشرات الاستراتيجية")).to_be_visible()
    page.get_by_role("button",name="تعديل الاستراتيجية").click()
    page.locator("label",has_text="الرؤية").locator("textarea").fill("توزيع موثوق")
    page.locator("label",has_text="الرسالة").locator("textarea").fill("خدمة الفروع في موعدها")
    page.get_by_role("button",name="أضف هدفًا").click()
    # The saved objectives render the same fields; the new objective appends last.
    page.get_by_label("عنوان الهدف").last.fill("رفع جودة التوزيع")
    page.get_by_label("المسؤول",exact=True).last.fill("إدارة العمليات")
    page.get_by_label("بداية الفترة").last.fill("2025-01-01")
    page.get_by_label("نهاية الفترة").last.fill("2025-01-31")
    page.get_by_role("button",name="أضف نتيجة رئيسية").last.click()
    metric=page.get_by_role("group",name="نتيجة رئيسية",exact=True).last
    for label,value in {"الاسم":"دقة التسليم","خط الأساس":"60","المستهدف":"95","وحدة القياس":"٪",
                        "الفعلي":"95","تاريخ القراءة":"2025-01-25","مرجع القراءة":"تقرير-1"}.items():
        metric.get_by_label(label,exact=True).fill(value)
    page.get_by_role("button",name="احفظ الاستراتيجية").click()
    expect(page.get_by_role("heading",name="رفع جودة التوزيع")).to_be_visible()
    page.reload()
    expect(page.get_by_role("heading",name="رفع جودة التوزيع")).to_be_visible()
    expect(page.get_by_role("region",name="قياسات رفع جودة التوزيع").get_by_role("row").filter(has_text="دقة التسليم")).to_contain_text("على المسار")
    page.get_by_role("button",name="تعديل محفظة الأعمال").click()
    page.get_by_role("button",name="أضف عملًا").click()
    page.get_by_label("اسم العمل").fill("تحسين مسارات البصرة")
    page.get_by_label("النتيجة الرئيسية الإلزامية").select_option(label="رفع جودة التوزيع · دقة التسليم (60 ← 95 ٪)")
    page.get_by_label("آلية التأثير").fill("تقليل زمن التسليم بتنظيم المسارات")
    page.get_by_label("السوق",exact=True).fill("البصرة")
    page.get_by_label("الميزانية المخصصة").fill("100")
    page.get_by_label("ساعات العمل المخصصة").fill("4")
    page.get_by_label("التحسّن المتوقع",exact=False).fill("3")
    page.get_by_label("مرجع التقدير").fill("دراسة المسارات")
    page.get_by_role("button",name="احفظ محفظة الأعمال").click()
    expect(page.get_by_role("heading",name="تحسين مسارات البصرة")).to_be_visible()
    page.get_by_label("تجميع حسب").select_option("market")
    expect(page.get_by_role("row").filter(has_text="البصرة").filter(has_text="دقة التسليم")).to_contain_text("100 د.ع")
    page.get_by_label("نتيجة التحسين").select_option(label="رفع جودة التوزيع · دقة التسليم (60 ← 95 ٪)")
    page.get_by_label("سقف الميزانية",exact=False).fill("120")
    page.get_by_label("سقف ساعات العمل").fill("4")
    page.get_by_role("button",name="قارن سيناريوهات التمويل").click()
    expect(page.get_by_label("نتائج تخصيص التمويل").get_by_text("التحسّن المقدّر 3",exact=False)).to_be_visible()
    browser.close()
    print("PASS approved snapshot, waterfall and follow-up forecast rendered")
    print("PASS strategy hierarchy, editing, persistence and portfolio status rendered")
    print("PASS strategic portfolio linking, resource heatmap and allocation rendered")
