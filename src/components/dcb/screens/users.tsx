"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Check, ChevronDown, KeyRound, Search, ShieldCheck, UserPlus, UsersRound } from "lucide-react";
import { accessRequest } from "@/components/dcb/account-session";
import { canCreateAccount, canGrantPermissions, canManage, isGrantable, mayOpenAccountManagement, mayRevoke } from "@/lib/access/policy";
import { initialPermissions, permissionGroups, permissionLabels, roleLabels } from "@/lib/access/seed";
import { useDcb } from "@/lib/dcb/store";
import type { AppUser } from "@/lib/dcb/types";

type Audit = { actor: string; target: string; action: string; at: string };
type AccountList = { users: AppUser[]; audit: Audit[] };
const day = new Intl.DateTimeFormat("ar-IQ", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Baghdad" });
const shownAt = (value: string) => Number.isNaN(Date.parse(value)) ? value : day.format(new Date(value));

export function UsersScreen() {
  const actor = useDcb(state => state.account);
  const [list, setList] = useState<AccountList | null>(null);
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [editor, setEditor] = useState<"new" | "reset" | "delete" | null>(null);
  const [newRole,setNewRole]=useState<"commercial"|"finance"|"sales">("commercial");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");

  async function refresh() {
    try { setList(await accessRequest("users")); }
    catch (err) { setError(err instanceof Error ? err.message : "تعذّر تحميل الحسابات."); }
  }
  useEffect(() => { const frame = requestAnimationFrame(() => void refresh()); return () => cancelAnimationFrame(frame); }, []);

  async function save(data: Record<string, unknown>, hint: string) {
    if (busy) return;
    setBusy(true); setSaved(""); setError("");
    try {
      setList(await accessRequest("users","POST",data));
      setEditor(null); setSaved(hint);
    } catch (err) { setError(err instanceof Error ? err.message : "تعذّر حفظ التغيير."); }
    finally { setBusy(false); }
  }

  if (!actor || !mayOpenAccountManagement(actor)) return null;
  const owner=actor.role==="gm";
  const canCreate=canCreateAccount(actor);
  const users = list?.users ?? [];
  const focus = users.find(user => user.id === expanded);
  const term = query.trim().toLowerCase();
  const shown = users.filter(user => (user.name + " " + user.username + " " + roleLabels[user.role]).toLowerCase().includes(term));

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    if (editor === "new") void save({ ...data, action: "create" }, "أُنشئ الحساب وأصبح جاهزاً للدخول.");
    if (editor === "reset" && focus) void save({ ...data, id: focus.id, action: "password" }, "حُفظت كلمة المرور الجديدة وأُغلقت جلسات الحساب السابقة.");
    if (editor === "delete" && focus) void save({ id: focus.id, action: "remove" }, "حُذف الحساب.");
  }

  const editorForm=editor&&<form className="erp-user-editor" onSubmit={submit}>
      <h3>{editor === "new" ? "حساب جديد" : editor === "reset" ? `كلمة مرور جديدة لـ ${focus?.name}` : `حذف حساب ${focus?.name}`}</h3>
      <div className="erp-form-grid">
        {editor === "new" && <>
          <label>الاسم الكامل<input required name="name" maxLength={90}/></label>
          <label>اسم الدخول<input dir="ltr" required name="username" pattern="[a-zA-Z0-9][a-zA-Z0-9._\-]{2,39}" maxLength={40}/></label>
          <label>الدور<select name="role" value={owner?"admin":newRole} onChange={event=>setNewRole(event.target.value as typeof newRole)}>{owner?<option value="admin">مدير التطبيق</option>:<>
            <option value="commercial">المدير التجاري</option><option value="sales">إدارة المبيعات</option><option value="finance">المدير المالي</option>
          </>}</select></label>
        </>}
        {editor !== "delete" && <label>كلمة المرور {editor === "new" ? "الأولية" : "الجديدة"}<input dir="ltr" required type="password" name="password" autoComplete="new-password" minLength={12} maxLength={128}/></label>}
      </div>
      {editor==="new"&&(owner||actor.licenseFeatures!==undefined)&&<p className="erp-new-grants">
        الصلاحيات الأولية: {initialPermissions[owner?"admin":newRole].map(key=>permissionLabels[key]).join("، ")}.
      </p>}
      {editor === "delete" && <p>سيُمنع تسجيل الدخول بهذا الحساب وتبقى سجلات القرارات السابقة.</p>}
      <div className="erp-row-actions"><button disabled={busy} className={editor === "delete" ? "erp-danger" : "erp-primary"}>
        {editor === "new" ? "أنشئ الحساب" : editor === "reset" ? "احفظ كلمة المرور" : "تأكيد الحذف"}
      </button><button type="button" className="erp-secondary" onClick={() => setEditor(null)}>إلغاء</button></div>
    </form>;
  const errorMessage=error&&<div className="erp-denied" role="alert">{error}{!list&&<button type="button" onClick={()=>void refresh()}>أعد المحاولة</button>}</div>;
  const savedMessage=saved&&<p className="erp-success" role="status"><Check size={16}/>{saved}</p>;

  return <section className="erp-accounts">
    <div className="erp-pageintro">
      <div><h2>{owner?"حسابات مديري التطبيق":"إدارة الحسابات"}</h2><p>{owner?"أنشئ حساب مدير التطبيق أو أعد تفعيله. يتولى مدير التطبيق إنشاء حسابات الفريق.":"حدّد صلاحيات حسابات الفريق."}</p></div>
      {canCreate&&<button className="erp-primary" type="button" onClick={() => { setNewRole("commercial");setEditor("new");setError(""); }}><UserPlus size={18}/> {owner?"إضافة مدير تطبيق":"إضافة مستخدم"}</button>}
    </div>
    <div className="erp-account-stats">
      <div><UsersRound size={20}/><span>إجمالي الحسابات</span><strong>{list ? users.length : "—"}</strong></div>
      <div><ShieldCheck size={20}/><span>نشطة</span><strong>{list ? users.filter(user => user.active).length : "—"}</strong></div>
      <div><KeyRound size={20}/><span>معطّلة</span><strong>{list ? users.filter(user => !user.active).length : "—"}</strong></div>
    </div>
    {(!focus||editor==="new")&&<>{errorMessage}{savedMessage}</>}
    {editor==="new"&&editorForm}
    <div className="erp-account-panel">
      <div className="erp-account-toolbar"><h3>الحسابات</h3>
        <label><Search size={16}/><input type="search" aria-label="ابحث في الحسابات" placeholder="الاسم أو اسم الدخول" value={query} onChange={e => setQuery(e.target.value)}/></label>
      </div>
      {list && shown.length === 0 && <p className="erp-list-empty">لا توجد حسابات تطابق البحث.</p>}
      {shown.map(user => {
        const open = expanded === user.id;
        const statusEditable=canManage(actor,user,"active");
        const passwordEditable=canManage(actor,user,"password");
        const removable=!user.isCore&&canManage(actor,user,"remove");
        const grants = canGrantPermissions(actor, user);
        return <article className="erp-user" key={user.id}>
          <button type="button" className="erp-user-head" aria-expanded={open} aria-controls={"user-"+user.id}
            onClick={() => { setExpanded(open ? null : user.id); setEditor(null);setError("");setSaved(""); }}>
            <span className="erp-avatar" aria-hidden="true">{user.name.slice(0, 1)}</span>
            <span className="erp-user-name"><b>{user.name}</b><bdi>{user.username}</bdi></span>
            <span className="erp-user-role">{roleLabels[user.role]}</span>
            <span className={user.active ? "erp-pill active" : "erp-pill"}>{user.active ? "نشط" : "معطّل"}</span>
            <span className="erp-count">{user.permissions.length} صلاحيات</span>
            <ChevronDown size={16} className="erp-user-chevron" aria-hidden="true"/>
          </button>
          {open && <div className="erp-user-body" id={"user-"+user.id}>
            <div className="erp-user-meta"><span>آخر دخول {shownAt(user.lastLogin)}</span>{actor.id === user.id ? <span>لا يمكنك تعديل صلاحياتك</span> : !grants && !statusEditable && !passwordEditable && !removable && <span>حساب محمي</span>}</div>
            {(statusEditable||passwordEditable||removable)&&<div className="erp-row-actions">
              {statusEditable&&<button type="button" disabled={busy} className={user.active?"erp-danger":"erp-secondary"}
                onClick={()=>void save({action:"active",id:user.id,active:!user.active},user.active?"عُطّل الحساب وأُغلقت جلساته.":"فُعّل الحساب.")}>
                {user.active?"تعطيل الحساب":"تفعيل الحساب"}
              </button>}
              {passwordEditable&&<button type="button" disabled={busy} className="erp-secondary" onClick={()=>setEditor("reset")}>إعادة تعيين كلمة المرور</button>}
              {removable&&<button type="button" disabled={busy} className="erp-secondary" onClick={()=>setEditor("delete")}>حذف الحساب</button>}
            </div>}
            {editor!=="new"&&<>{errorMessage}{savedMessage}{editorForm}</>}
            <h4>الصلاحيات المتاحة للدور</h4>
            <div className="erp-permission-groups">
              {permissionGroups.map(group=>{
                const keys=group.keys.filter(key=>isGrantable(user.role,key));
                if(!keys.length)return null;
                return <fieldset key={group.title} className="erp-permission-set">
                  <legend>{group.title}</legend>
                  <div className="erp-permission-options">{keys.map(key=>{
                    const granted=user.permissions.includes(key);
                    const locked=granted&&!mayRevoke(user,key);
                    return <label key={key}>
                      <input type="checkbox" checked={granted} disabled={!grants||busy||locked}
                        title={locked?"صلاحية أساسية للمالك":undefined}
                        onChange={event=>void save({action:"permission",id:user.id,key,granted:event.target.checked},
                          (event.target.checked?"مُنحت صلاحية ":"سُحبت صلاحية ")+permissionLabels[key])}/>
                      <span>{permissionLabels[key]}</span>
                    </label>;
                  })}</div>
                </fieldset>;
              })}
            </div>
            {grants && user.role !== "gm" && <form key={user.cities?.join("،")} className="erp-city-form" onSubmit={e=>{
              e.preventDefault();const cities=String(new FormData(e.currentTarget).get("cities")||"").split(/[,،]/).map(s=>s.trim()).filter(Boolean);
              void save({action:"cities",id:user.id,cities},"حُفظ نطاق المدن.");
            }}><label>المدن المسموحة (افصل بفاصلة؛ الفراغ يعني كل المدن)<input name="cities" defaultValue={user.cities?.join("، ")||""}/></label>
              <button disabled={busy}>حفظ نطاق الحساب</button></form>}
            {grants && user.role === "gm" && <p style={{fontSize:"12px",color:"var(--muted-foreground, #6f7a89)"}}>نطاق المدن: كل المدن — لا يُقيَّد نطاق المالك.</p>}
          </div>}
        </article>;
      })}
    </div>
    {users.length > 0 && <details className="erp-account-panel erp-role-distribution">
      <summary className="erp-account-toolbar">توزيع الحسابات على الأدوار</summary>
      <div role="img" aria-label="توزيع الحسابات على الأدوار">
        {(["gm", "commercial", "finance", "admin", "sales"] as const).filter(role => users.some(u => u.role === role)).map(role => {
          const count = users.filter(u => u.role === role).length;
          const pct = Math.round((count / users.length) * 100);
          return <div key={role} style={{ display: "grid", gridTemplateColumns: "8.5rem 1fr 2.5rem", alignItems: "center", gap: "0.6rem", marginBottom: "0.45rem" }}>
            <span style={{ fontSize: "12px", color: "var(--muted-foreground, #6f7a89)" }}>{roleLabels[role]}</span>
            <span style={{ background: "#ece8dd", borderRadius: "999px", height: "10px", overflow: "hidden", display: "block" }}>
              <span style={{ display: "block", height: "100%", width: `${Math.max(6, pct)}%`, background: role === "gm" ? "#2b7a50" : role === "finance" ? "#1e5a7a" : role === "admin" ? "#7c5cd6" : "#9a6a08", borderRadius: "999px" }} />
            </span>
            <b style={{ fontSize: "12px", fontVariantNumeric: "tabular-nums", textAlign: "center" }}>{count}</b>
          </div>;
        })}
      </div>
    </details>}
    {!!list?.audit.length && <div className="erp-account-panel">
      <div className="erp-account-toolbar"><h3>آخر تغييرات الصلاحيات والحسابات</h3></div>
      <ul className="erp-audit">{list.audit.map((entry, index) => <li key={entry.at + index}>
        <div><b>{entry.action}</b><small><bdi>{entry.actor}</bdi> ← <bdi>{entry.target}</bdi></small></div>
        <time dateTime={entry.at}>{shownAt(entry.at)}</time>
      </li>)}</ul>
    </div>}
  </section>;
}
