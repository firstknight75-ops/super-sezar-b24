"use client";

import {useEffect,useState,type FormEvent} from "react";
import {accessRequest,PasswordButton} from "../dcb/account-session";
import {useDcb} from "@/lib/dcb/store";
import {accountCopy,defaultPreferences,languages} from "@/lib/access/preferences";
import {visibilityCatalog} from "@/lib/cycle/navigation";
import type {AppUser} from "@/lib/dcb/types";
import {Panel} from "./ui";

type Visibility = {users:AppUser[]};

export function AccountSettings({user,demoPages}:{user:AppUser;demoPages:boolean}){
  const saved=user.preferences??defaultPreferences;
  const t=accountCopy[saved.language];
  const [busy,setBusy]=useState(false);
  const [status,setStatus]=useState("");
  const [error,setError]=useState("");
  async function save(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    const fields=new FormData(event.currentTarget);
    setBusy(true);setError("");setStatus("");
    try{
      const result:{user:AppUser}=await accessRequest("profile","POST",{
        name:fields.get("name"),language:fields.get("language"),reduceMotion:fields.has("motion"),
      });
      if(useDcb.getState().account?.id===result.user.id)useDcb.getState().setAccount(result.user);
      setStatus(accountCopy[(result.user.preferences??defaultPreferences).language].saved);
    }catch(cause){setError(cause instanceof Error?cause.message:"تعذّر حفظ الإعدادات.");}
    finally{setBusy(false);}
  }

  return <section lang={saved.language} dir={saved.language==="en"?"ltr":"rtl"}>
    <Panel title={t.profile}>
      <form className="erp-form-grid" onSubmit={save}>
        <label>{t.name}<input name="name" maxLength={90} defaultValue={user.name} required /></label>
        <label>{t.username}<input value={user.username} dir="ltr" readOnly /></label>
        <label>{t.language}<select name="language" aria-label={t.language} defaultValue={saved.language}>
          {Object.entries(languages).map(([key,label])=><option key={key} value={key}>{label}</option>)}
        </select></label>
        <label className="flex items-center gap-2"><input name="motion" type="checkbox" defaultChecked={saved.reduceMotion}/>{t.motion}</label>
        <p>{t.limited}</p>
        <div className="erp-row-actions"><button className="erp-primary" disabled={busy}>{t.save}</button><PasswordButton label={t.password}/></div>
      </form>
      {status&&<p role="status">{status}</p>}
      {error&&<p role="alert">{error}</p>}
    </Panel>
    {user.role==="gm"&&<section lang="ar" dir="rtl"><PageVisibility actor={user} demoPages={demoPages}/></section>}
  </section>;
}

export function PageVisibility({actor,demoPages}:{actor:AppUser;demoPages:boolean}){
  const [accounts,setAccounts]=useState<AppUser[]>([]);
  const [selected,setSelected]=useState(actor.id);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [message,setMessage]=useState("");
  useEffect(()=>{
    let current=true;
    void accessRequest("page-visibility").then((data:Visibility)=>{if(current)setAccounts(data.users);})
      .catch(error=>{if(current)setError(error.message);});
    return()=>{current=false;};
  },[]);
  const account=accounts.find(user=>user.id===selected);
  async function change(page:string,title:string,visible:boolean,section?:string){
    setBusy(true);setError("");setMessage("");
    try{
      const data:Visibility=await accessRequest("page-visibility","POST",{id:selected,page,visible,section});
      setAccounts(data.users);
      const own=data.users.find(user=>user.id===actor.id);
      if(own&&useDcb.getState().account?.id===actor.id)useDcb.getState().setAccount(own);
      setMessage((visible?"ظهرت صفحة ":"أُخفيت صفحة ")+title);
    }catch(cause){setError(cause instanceof Error?cause.message:"تعذّر حفظ ظهور الصفحة.");}
    finally{setBusy(false);}
  }
  return <Panel title={accountCopy[(actor.preferences??defaultPreferences).language].pages}>
    <label>الحساب <select aria-label="الحساب" value={selected} onChange={event=>setSelected(event.target.value)} disabled={busy}>
      {accounts.map(user=><option key={user.id} value={user.id}>{user.name} · {user.username}</option>)}
    </select></label>
    <p>تتبع الصفحة صلاحية الدور والبيانات ثم حالة الترخيص ثم اختيار الظهور. عناصر المحتوى تخص العرض فقط.</p>
    {account&&<div className="erp-permission-grid">
      {visibilityCatalog(account,demoPages).map(({key,title,sections,restriction})=>
        <div key={key} className="rounded border p-2">
          <label><input type="checkbox" checked={(!restriction||restriction==="صفحة أساسية")&&!account.hiddenPages?.includes(key)} disabled={busy||!!restriction}
            onChange={event=>void change(key,title,event.target.checked)}/><span>{title}</span></label>
          {restriction&&<small className="block">{restriction}</small>}
          {!restriction&&!account.hiddenPages?.includes(key)&&Object.entries(sections??{}).map(([section,label])=>
            <label key={section}><input type="checkbox" disabled={busy} checked={!account.hiddenPages?.includes("section:"+section)}
              onChange={event=>void change(key,label,event.target.checked,section)}/><span>{label}</span></label>)}
        </div>)}
    </div>}
    {error&&<p role="alert">{error}</p>}
    {message&&<p role="status">{message}</p>}
  </Panel>;
}
