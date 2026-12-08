"use client";

import Link from "next/link";
import {useEffect,useState,type FormEvent} from "react";
import {accessRequest,endSession} from "../dcb/account-session";
import {features,serviceGroups} from "@/lib/licensing/features.mjs";
import {useDcb} from "@/lib/dcb/store";
import {Panel} from "./ui";

type GrantStatus={active:boolean;enabled?:boolean;until?:number;revision?:number};
type License=GrantStatus&{features:string[];groups?:Record<string,GrantStatus>};
type Details={
  companyPreset?:string;
  registration?:{company:string;name:string;registrationCode:string};
  license:License;
};
const date=(until:number)=>new Intl.DateTimeFormat("ar-IQ",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Baghdad"}).format(until);
const groupEntries=Object.entries(serviceGroups);
const layout="mx-auto max-w-4xl space-y-5 p-6";
const textarea="block w-full rounded border p-2 font-mono";
const statusClass="rounded border px-2 py-1 text-sm";

function Services({license,form}:{license?:License;form?:(scope:string,title:string)=>React.ReactNode}){
  return <section className="space-y-3" aria-label="مجموعات الخدمات">
    <h2 className="text-lg font-bold">مجموعات الخدمات</h2>
    <div className="grid gap-3 md:grid-cols-3">
      {groupEntries.map(([scope,group])=>{
        const status=license?.groups?.[scope];
        const activeCount=group.features.filter(feature=>license?.features.includes(feature)).length;
        const state=activeCount===group.features.length?"مفعّلة":activeCount>0?"مفعّلة جزئيًا":
          status?.enabled&&!license?.active?"بانتظار تفعيل التطبيق":"غير مفعّلة";
        return <Panel title={group.title} key={scope}>
          <p className={statusClass}>{state}{status?.until&&status.enabled?` · حتى ${date(status.until)}`:""}</p>
          <ul className="my-3 space-y-1">
            {group.features.map(feature=><li key={feature}>
              {features[feature as keyof typeof features]} <small>· {license?.features.includes(feature)?"مفعّلة":"غير مفعّلة"}</small>
            </li>)}
          </ul>
          {form?.(scope,group.title)}
        </Panel>;
      })}
    </div>
  </section>;
}

export function ActivationWelcome(){
  return <section className="space-y-4">
    <h1 className="text-2xl font-bold">تسجيل وتفعيل الشركة</h1>
    <p>سجّل الدخول بحساب المالك أو المدير العام لإدخال معلومات الشركة وإنشاء كود التسجيل وتفعيل الخدمات.</p>
    <Services/>
  </section>;
}

export function CompanyActivation(){
  const role=useDcb(state=>state.account?.role);
  const [details,setDetails]=useState<Details|null>(null);
  const [feedback,setFeedback]=useState<{scope:string;text:string;error:boolean}>();
  const [busy,setBusy]=useState(false);
  useEffect(()=>{
    if(role!=="gm")return;
    let current=true;
    void accessRequest("activation").then(data=>{if(current)setDetails(data);})
      .catch(cause=>{if(current)setFeedback({scope:"load",text:cause.message,error:true});});
    return ()=>{current=false;};
  },[role]);

  async function submit(event:FormEvent<HTMLFormElement>,action:"register"|"activate",scope:string,title:string){
    event.preventDefault();
    const form=event.currentTarget;
    const fields=Object.fromEntries(new FormData(form));
    setFeedback(undefined);
    setBusy(true);
    try{
      setDetails(await accessRequest("activation","POST",{action,...fields,scope}));
      if(action==="activate")form.reset();
      setFeedback({scope,text:action==="register"?"أُنشئ كود تسجيل الشركة.":`حُفظ كود ${title}.`,error:false});
    }catch(cause){
      setFeedback({scope,text:cause instanceof Error?cause.message:"تعذّر إتمام العملية.",error:true});
    }finally{setBusy(false);}
  }

  function message(scope:string){
    return feedback?.scope===scope?<p role={feedback.error?"alert":"status"}>{feedback.text}</p>:null;
  }

  function activationForm(scope:string,title:string){
    return <form className="space-y-2" onSubmit={event=>void submit(event,"activate",scope,title)}>
      <label>كود تفعيل {title}<textarea className={textarea} dir="ltr" name="code" rows={2} maxLength={8192}
        disabled={busy||!details?.registration} required/></label>
      <button className="erp-primary" disabled={busy||!details?.registration}>تطبيق الكود</button>
      {message(scope)}
    </form>;
  }

  return <main className={layout} dir="rtl">
    <h1 className="text-2xl font-bold">تسجيل وتفعيل الشركة</h1>
    {role!=="gm"&&<p>هذه الصفحة متاحة للمالك أو المدير العام.</p>}
    {message("load")}
    {details&&<>
      <Panel title="معلومات الشركة وكود التسجيل">
        {details.registration?<div className="space-y-2">
          <p>{details.registration.name||details.registration.company} · {details.registration.company}</p>
          <label>كود تسجيل الشركة<textarea className={textarea} dir="ltr" readOnly rows={3}
            value={details.registration.registrationCode} onFocus={event=>event.currentTarget.select()}/></label>
          <p>أرسل كود التسجيل إلى مُصدر الترخيص للحصول على كود التطبيق وأكواد المجموعات المطلوبة.</p>
        </div>:<form className="erp-form-grid" onSubmit={event=>void submit(event,"register","register","التسجيل")}>
          <label>اسم الشركة<input name="name" required maxLength={120}/></label>
          <label>معرّف الشركة بالإنجليزية<input name="company" dir="ltr" required pattern={String.raw`[a-z0-9][a-z0-9._\-]{1,79}`}
            defaultValue={details.companyPreset} readOnly={!!details.companyPreset}/></label>
          <button className="erp-primary" disabled={busy}>إنشاء كود التسجيل</button>
        </form>}
        {message("register")}
      </Panel>
      <Panel title="تفعيل التطبيق الأساسي">
        <p className={statusClass}>{details.license.active&&details.license.until?`مفعّل حتى ${date(details.license.until)}`:"غير مفعّل"}</p>
        {activationForm("app","التطبيق الأساسي")}
      </Panel>
    </>}
    <Services license={details?.license} form={details?activationForm:undefined}/>
    <div className="flex gap-4">
      {details?.license.active&&<Link href="/me" className="erp-primary">الدخول إلى التطبيق</Link>}
      <button className="erp-secondary" type="button" onClick={()=>void endSession()}>تسجيل الخروج</button>
    </div>
  </main>;
}
