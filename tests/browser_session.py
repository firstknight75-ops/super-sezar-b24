"""Helpers for the isolated browser checks."""
import json
import os
from pathlib import Path
from playwright.sync_api import expect

ORIGIN = os.environ.get("SEZAR_TEST_ORIGIN", "http://127.0.0.1:3000")
ROLE_LOGINS = {
    "المدير العام / المالك": "ceasar",
    "المدير التجاري": "omar.sales",
    "المدير المالي": "laith.fin",
    "مدير التطبيق": "marwa.admin",
}

def sign_in(page, username, password=None):
    if password is None:
        config = os.environ.get("SEZAR_BROWSER_LOGINS", "runtime/accounts.sqlite.initial-logins.json")
        password = next(item["password"] for item in json.loads(Path(config).read_text()) if item["username"] == username)
    page.get_by_label("اسم الدخول", exact=True).fill(username)
    page.get_by_label("كلمة المرور", exact=True).fill(password)
    page.get_by_role("button", name="تسجيل الدخول", exact=True).click()
    expect(page.locator(".desk, .dcb-application, .erp-empty")).to_be_visible()

def sign_out(page):
    page.get_by_role("button", name="تسجيل الخروج").click()
    expect(page.get_by_role("heading", name="الدخول إلى حسابك")).to_be_visible()
