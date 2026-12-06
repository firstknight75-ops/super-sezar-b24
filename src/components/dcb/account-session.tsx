"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Activity, ArrowLeft, KeyRound } from "lucide-react";
import { useDcb } from "@/lib/dcb/store";
import type { AppUser } from "@/lib/dcb/types";

let sessionRevision = 0;

export async function accessRequest(url: string, method = "GET", data?: Record<string, unknown>) {
  const revision = sessionRevision;
  const response = await fetch("/api/access/" + url, {
    method, cache: "no-store",
    ...(data ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) } : {}),
  });
  const result = await response.json();
  if (response.status === 401 && url !== "login" && revision === sessionRevision) {
    sessionRevision++;
    useDcb.getState().setAccount(null);
  }
  if (!response.ok) throw new Error(result.error || "تعذر إتمام الإجراء.");
  return result;
}
// The owner restores the role's baseline screens after any grant was withdrawn.
export const restoreOwnerPermissions = () => accessRequest("permissions", "POST", { action: "restore" });
const PasswordContext = createContext(() => {});

export function AccountSession({ children }: { children: ReactNode }) {
  const account = useDcb(store => store.account);
  const setAccount = useDcb(store => store.setAccount);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const refreshVersion = useRef(0);
  useEffect(() => {
    const element = dialog.current;
    if (passwordOpen && element && !element.open) element.showModal();
    if (!passwordOpen && element?.open) element.close();
  }, [passwordOpen]);
  const refresh = useCallback(async () => {
    const at = sessionRevision;
    const version = ++refreshVersion.current;
    const isCurrent = () => at === sessionRevision && version === refreshVersion.current;
    try {
      const result: { user: AppUser | null } = await accessRequest("session");
      if (!isCurrent()) return;
      const previous = useDcb.getState().account;
      if (JSON.stringify(previous) !== JSON.stringify(result.user)) setAccount(result.user);
      setReady(true);
      if (result.user) setError("");
    } catch (err) {
      if (isCurrent() && !useDcb.getState().account)
        setError(err instanceof Error ? err.message : "تعذر التحقق من الحساب.");
    }
  }, [setAccount]);
  useEffect(() => {
    let enabled = true;
    const frame = requestAnimationFrame(() => { if (enabled) void refresh(); });
    const poll = window.setInterval(() => { if (document.visibilityState === "visible") void refresh(); }, 5000);
    window.addEventListener("focus", refresh);
    return () => { enabled = false; cancelAnimationFrame(frame); window.clearInterval(poll); window.removeEventListener("focus", refresh); refreshVersion.current++; };
  }, [refresh]);

  async function submit(event: FormEvent<HTMLFormElement>, operation: "login" | "password") {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    sessionRevision++;
    setBusy(true);
    setError("");
    try {
      const result = await accessRequest(operation, "POST", Object.fromEntries(fields));
      if (operation === "password") {
        setPasswordOpen(false);
        setError("حُفظت كلمة المرور. سجّل الدخول بها لإكمال العمل.");
      }
      sessionRevision++;
      setAccount(result.user);
    } catch (err) { setError(err instanceof Error ? err.message : "تعذّر حفظ الإجراء."); }
    finally { setBusy(false); }
  }

  if (account) return <PasswordContext.Provider value={() => { setError(""); setPasswordOpen(true); }}>
    <div key={account.id} className="contents">{children}</div>
    <dialog ref={dialog} className="erp-password" onCancel={() => setPasswordOpen(false)}>
      {passwordOpen && <form onSubmit={event => void submit(event, "password")}>
        <h2>تغيير كلمة المرور</h2>
        <label>كلمة المرور الحالية<input required type="password" name="current" autoComplete="current-password" maxLength={128}/></label>
        <label>كلمة المرور الجديدة<input required type="password" name="password" autoComplete="new-password" minLength={12} maxLength={128}/></label>
        {error && <p role="alert">{error}</p>}
        <div><button disabled={busy} className="erp-primary">حفظ وتسجيل الخروج</button>
          <button type="button" className="erp-secondary" onClick={() => { setPasswordOpen(false); setError(""); }}>إلغاء</button></div>
      </form>}
    </dialog>
  </PasswordContext.Provider>;

  if (!ready) return <main className="erp-empty" aria-busy={!error}>
    {error ? <>
      <p role="alert">{error}</p>
      <button type="button" className="erp-secondary" onClick={() => { setError(""); void refresh(); }}>أعد التحقق من الجلسة</button>
    </> : <p role="status">جارٍ التحقق من الجلسة…</p>}
  </main>;

  return <main className="erp-login">
    <section className="erp-login-brand">
      <div><Activity size={30}/><strong dir="ltr">SUPER SEZAR</strong></div>
      <h1>متابعة التشغيل التجاري</h1>
      <p>المبيعات والمخزون والتحصيل وقرارات المعالجة في مكان واحد.</p>
      <div className="erp-login-domains"><span>المبيعات</span><span>التوزيع</span><span>التحصيل</span></div>
      <ul className="erp-login-roles" aria-label="أدوار المنصة">
        <li><i style={{background:"var(--brass)"}} aria-hidden="true"/>المدير العام: الاعتماد والتكليف ومراجعة الأثر</li>
        <li><i style={{background:"#d9774a"}} aria-hidden="true"/>التجاري: اكتشاف الفرص وصياغة الخطط</li>
        <li><i style={{background:"#5b9bbd"}} aria-hidden="true"/>المالي: تقييم الأثر المالي والتحقق من القياس</li>
      </ul>
    </section>
    <section className="erp-login-form">
      <form onSubmit={event => void submit(event, "login")}>
        <KeyRound size={23} aria-hidden="true"/>
        <h2>الدخول إلى حسابك</h2>
        <label>اسم الدخول<input dir="ltr" required name="username" autoComplete="username" maxLength={40}/></label>
        <label>كلمة المرور<input dir="ltr" required type="password" name="password" autoComplete="current-password" maxLength={128}/></label>
        <button className="erp-primary" disabled={busy || !ready}>{busy ? "جارٍ التحقق…" : "تسجيل الدخول"}<ArrowLeft size={18}/></button>
        {error && <p role="alert">{error}</p>}
        <p className="erp-setup">للتشغيل الأول، تجد بيانات الحسابات الأولية في ملف التشغيل المحلي الموضّح في الدليل.</p>
      </form>
    </section>
  </main>;
}

export function PasswordButton() {
  const open = useContext(PasswordContext);
  return <button type="button" className="erp-account-link" onClick={open}>
    <KeyRound size={15}/> تغيير كلمة المرور
  </button>;
}
export async function endSession() {
  sessionRevision++;
  await accessRequest("logout", "POST", {});
  sessionRevision++;
  useDcb.getState().setAccount(null);
}
