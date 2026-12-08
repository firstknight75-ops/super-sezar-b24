"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Calculator, ClipboardCheck } from "lucide-react";
import { Button as LegacyButton } from "@/components/ui/button";
import { commercialHandoff, stages, roles, legacyCaseIds, terminal, type Case, type Role, type State } from "@/lib/cycle/domain";
import type { Role as AppRole } from "@/lib/dcb/types";
import { allowed, mayReadCase } from "@/lib/access/policy";
import { useDcb } from "@/lib/dcb/store";
import type { CoreOperation } from "@/lib/decision-core/examples";
import { Deviations, Execution, Learning, Market, War } from "./spaces";
import {Ask} from "./ask-me";
import {Offers} from "./commercial-offers";
import { CaseList, CaseView, Panel, useOpenCase, ranking, type Send } from "./ui";

type ReadState=Pick<State,"cases"|"visits"|"notifications">&{today:string;mode:"demo"|"live";demoExemptProofSeparation?:boolean};
type CycleContextValue={
  state:ReadState|null;caseId:string|null;error:string;busy:boolean;saved:string;
  send:Send;refresh:()=>void;closeCase:()=>void;
};
const CycleContext=createContext<CycleContextValue|null>(null);

export function CycleProvider({children}:{children:ReactNode}) {
  const account = useDcb(store => store.account);
  const scope = account?.permissions.join("|");
  const [state,setState]=useState<ReadState|null>(null);
  const pathname=usePathname();
  const router=useRouter();
  const caseId=pathname.match(/^\/cases\/([A-Za-z0-9-]+)$/)?.[1]??null;
  const [error,setError]=useState("");
  const [saved,setSaved]=useState("");
  const [busy,setBusy]=useState(false);
  const writing=useRef(false);
  const sequence=useRef(0);
  const request=useRef<{fingerprint:string;id:string}|null>(null);

  async function read(quiet=false) {
    const revision=++sequence.current;
    try {
      const reply=await fetch("/api/cycle",{cache:"no-store"});
      const data=await reply.json();
      if (!reply.ok) {
        if (revision === sequence.current && (reply.status === 403 || reply.status === 401)) setState(null);
        if (reply.status === 401) useDcb.getState().setAccount(null);
        throw new Error(data.error || "تعذر قراءة سجل القرار.");
      }
      if(revision===sequence.current)setState(data);
    } catch(err) {
      if(!quiet&&revision===sequence.current)setError(err instanceof Error?err.message:"تعذر قراءة سجل القرار.");
    }
  }
  useEffect(()=>{
    const frame=window.requestAnimationFrame(()=>void read());
    const timeout=window.setInterval(()=>{if(!writing.current&&document.visibilityState==="visible")void read(true);},45000);
    return ()=>{window.cancelAnimationFrame(frame);window.clearInterval(timeout);};
  },[scope]);

  const [shownPath,setShownPath]=useState(pathname);
  if(shownPath!==pathname){setShownPath(pathname);setError("");setSaved("");}

  async function send(input:Record<string,unknown>) {
    if(writing.current)return;
    writing.current=true;
    setBusy(true);setError("");setSaved("");
    const fingerprint=JSON.stringify(input);
    const previous=request.current;
    const id=previous?.fingerprint===fingerprint?previous.id:crypto.randomUUID();
    request.current={id,fingerprint};
    const revision=++sequence.current;
    try {
      const reply=await fetch("/api/cycle",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({...input,request:id})});
      const data=await reply.json();
      if(!reply.ok){
        if (reply.status === 401) useDcb.getState().setAccount(null);
        if (reply.status === 409 || reply.status === 403) void read(true);
        throw new Error(data.error||"تعذر حفظ القرار.");
      }
      if(revision===sequence.current)setState(data);
      request.current=null;
      setSaved("حُفظ الإجراء في سجل القرار.");
    } catch(err) {
      setError(err instanceof Error?err.message:"تعذر حفظ القرار.");
    } finally {
      writing.current=false;
      setBusy(false);
    }
  }
  function closeCase() {
    if(!caseId)return;
    router.push("/me");
  }
  function refresh() {setError("");void read();}
  return <CycleContext.Provider value={{state: state && account ? { ...state, cases: state.cases.filter(item => mayReadCase(account, item)), visits: allowed(account, "reps") ? state.visits : [] } : null,caseId,error,saved,busy,send,refresh,closeCase}}>{children}</CycleContext.Provider>;
}

export function useCycle() {
  const ctx=useContext(CycleContext);
  if(!ctx)throw new Error("Decision integration requires the app provider");
  return ctx;
}

export function LinkedDecision({legacyId,label="افتح سجل القرار"}:{legacyId:string;label?:string}) {
  const {state}=useCycle();
  const openCase=useOpenCase();
  const id=legacyCaseIds[legacyId];
  if(!id)return null;
  const record=state?.cases.find(c=>c.id===id);
  if (!record) return null;
  return <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-brand-200 bg-white p-2.5"
    data-linked-id={legacyId}>
    <span className="flex items-center gap-2 text-sm text-stone-700"><ClipboardCheck size={16} aria-hidden="true"/>
      <span>{record?stages[record.stage]:"سجل القرار"} <small className="ms-1 text-stone-500"><bdi>{legacyId}</bdi></small></span>
    </span>
    <LegacyButton type="button" size="sm" variant="outline" onClick={()=>openCase(id)}>{label}<ArrowLeft size={14} aria-hidden="true"/></LegacyButton>
  </div>;
}

function Feedback() {
  const {saved,error,refresh}=useCycle();
  return error?<div className="cc-feedback error" role="alert">{error}<button type="button" onClick={refresh}>حدّث السجل</button></div>:
    saved?<p className="cc-feedback" role="status">{saved}</p>:null;
}

export type Perspective=Role|"observer";
export const initialPerspective=(appRole:AppRole):Perspective=>appRole==="gm"?"gm":(appRole==="commercial"||appRole==="sales")?"sales":appRole==="finance"?"finance":"observer";
const perspectives:Record<Perspective,string>={gm:"الإدارة",sales:"المبيعات",operations:"العمليات",marketing:"التسويق",finance:"المالية",observer:"مراجعة للقراءة"};

export function IntegratedCase({appRole,openCore}:{appRole:AppRole;openCore:(operation:CoreOperation, context:{id:string;title:string})=>void}) {
  const {caseId,state,closeCase,busy,send,refresh}=useCycle();
  const account = useDcb(store => store.account);
  const [specialist,setSpecialist]=useState<"sales"|"operations"|"marketing">("sales");
  const perspective=appRole==="commercial"?specialist:initialPerspective(appRole);
  const record=state?.cases.find(c=>c.id===caseId);
  const sourceMode=record?.topic==="offer"?"pricing":record?.topic==="stock"?"transfer":"demand";
  const openModel=()=>{
    if(record)openCore(sourceMode,{id:record.id,title:record.title});
  };
  const reviewForms=<>
    {record&&appRole==="finance"&&record.stage==="proposed"&&account&&allowed(account,"approvals")&&<form className="cc-panel cc-form" onSubmit={e=>{e.preventDefault();void send({id:record.id,version:record.version,action:"finance-review",note:new FormData(e.currentTarget).get("note")});}}><label>أثر الخطة على الهامش والسيولة<textarea name="note" required maxLength={250}/></label><button className="cc-btn" disabled={busy}>ارفع الرأي المالي للمالك</button></form>}
    {record&&appRole==="commercial"&&record.stage==="proposed"&&account&&allowed(account,"approvals")&&<form className="cc-panel cc-form" onSubmit={e=>{e.preventDefault();void send({id:record.id,version:record.version,action:"change",note:new FormData(e.currentTarget).get("plan")});}}><label>الخطة المقترحة<textarea key={record.version} name="plan" required maxLength={250} defaultValue={record.plan}/></label><button className="cc-btn" disabled={busy}>احفظ التعديل للمالك</button></form>}
  </>;
  const reassignForm=record&&record.stage==="assigned"&&appRole==="gm"&&account&&allowed(account,"approvals")?<form className="cc-panel cc-form" key={record.version} onSubmit={e=>{e.preventDefault();const values=new FormData(e.currentTarget);void send({id:record.id,version:record.version,action:"reassign",role:"gm",taskRole:values.get("taskRole"),owner:values.get("owner"),due:values.get("due")});}}>
    <label>المهمة المراد إعادة إسنادها<select name="taskRole">{record.tasks.filter(task=>!task.completedAt&&!task.proof).map(task=><option key={task.role} value={task.role}>{roles[task.role].label} · {task.owner}</option>)}</select></label>
    <label>الحساب المكلّف الجديد<input name="owner" maxLength={90} required/></label>
    <label>الموعد الجديد<input type="date" name="due" min={state?.today} required/></label>
    <button className="cc-btn" disabled={busy}>أعد إسناد المهمة</button>
  </form>:null;
  const periodForm=record&&!record.periodDays&&!terminal(record)&&account&&(appRole==="gm"||record.tasks.some(t=>t.ownerId===account.id))?<form className="cc-panel cc-form" onSubmit={e=>{e.preventDefault();const values=new FormData(e.currentTarget);void send({id:record.id,version:record.version,action:"set-period",periodDays:Number(values.get("periodDays"))});}}>
    <label>مدة الرصد (أيام)<input name="periodDays" type="number" min="1" max="366" step="1" required/></label>
    <p className="cc-muted">هذه مدة، لا فترة موثّقة بتاريخ ومرجع (قيد التحديث في إصدار المفهوم القادم).</p>
    <button className="cc-btn" disabled={busy}>ثبّت مدة الرصد</button>
  </form>:null;
  const toolbar=record&&account&&allowed(account,"core")&&["sales","stock","offer"].includes(record.topic)?<div className="cc-toolbar" role="group" aria-label="تحليلات العقل الحسابي لهذه القضية">
        <span><Calculator size={15} aria-hidden="true"/> تحليلات القضية</span>
        <button type="button" className="cc-chip" onClick={()=>openCore("comparison",{id:record.id,title:record.title})}>قارن الاستمرار والتحويل والعرض</button>
      </div>:null;
  if(record?.offer&&record.stage==="proposed"&&appRole!=="sales"&&appRole!=="admin")
    return <section className="cc-integrated" aria-label="سجل القضية">
      <div><LegacyButton type="button" variant="ghost" onClick={closeCase}><ArrowRight size={16}/> العودة إلى الشاشة</LegacyButton></div>
      <Feedback/><Offers cases={[record]} send={send} busy={busy} detail/>
    </section>;
  return <section className="cc-integrated" aria-label="سجل القضية">
    <div className="cc-workbar">
      <LegacyButton type="button" variant="ghost" onClick={closeCase}><ArrowRight size={16}/> العودة إلى الشاشة</LegacyButton>
      <label>منظور القضية
        <select value={perspective} disabled={appRole!=="commercial"}
          onChange={e=>setSpecialist(e.target.value as typeof specialist)}>
          {(appRole==="commercial"?["sales","operations","marketing"]:[perspective]).map(p=><option key={p} value={p}>{perspectives[p as Perspective]}</option>)}
        </select>
      </label>
    </div>
    <Feedback/>
    {record&&appRole==="commercial"&&account&&allowed(account,"approvals")&&!commercialHandoff(record)&&
      <Panel title="رفع القضية للإدارة">
        <form className="cc-form" onSubmit={event=>{
          event.preventDefault();void send({id:record.id,version:record.version,action:"raise-case",
            note:new FormData(event.currentTarget).get("handoff")});
        }}>
          <label>ملخص المشكلة والقرار المطلوب<textarea required name="handoff" maxLength={250}/></label>
          <button className="cc-btn" disabled={busy}>ارفع القضية للإدارة</button>
        </form>
      </Panel>}
    {record&&commercialHandoff(record)&&<Panel title="ملخص الرفع من الإدارة التجارية">
      <p>{commercialHandoff(record)?.note}</p><small>{commercialHandoff(record)?.actor}</small>
    </Panel>}
    {record&&appRole==="gm"&&!commercialHandoff(record)&&<p className="cc-muted">انحراف في سجل الرصد · لم يرفعه المدير التجاري.</p>}
    {record?.offer&&state?.cases.filter(p=>p.id!==record.id&&p.stage==="closed"&&p.offer?.channel===record.offer?.channel&&p.city===record.city&&p.product===record.product&&p.measures.length&&p.measures.at(-1)!.actual<p.budget).map(p=><div className="cc-feedback" key={p.id}>عرض مماثل انتهى بخسارة · <Link href={"/cases/"+encodeURIComponent(p.id)}>راجع {p.title}</Link></div>)}
    {record&&state?<CaseView key={record.id} forms={<>{reassignForm}{periodForm}{reviewForms}</>} toolbar={toolbar} c={record} role={appRole==="sales"&&!record.tasks.some(t=>t.role==="sales"&&(t.owner===account?.name||t.owner===account?.username))?"observer":perspective} today={state.today} demoExempt={state.demoExemptProofSeparation}
      send={payload=>perspective==="observer"?Promise.resolve():send({...payload,role:perspective})} busy={busy}
      permissions={{ decide: !!account && allowed(account, "approvals"), tasks: !!account && allowed(account, "tasks") && (perspective==="gm"||!record.tasks.find(task=>task.role===perspective)?.ownerId||record.tasks.some(task=>task.role===perspective&&task.ownerId===account.id)),
        stop: !!account && allowed(account, "pricing") }}
      openModel={!account || !allowed(account, "core") ? undefined : openModel}/>:
      state?<p>القضية غير متاحة لهذا الحساب.</p>:<LegacyButton type="button" variant="outline" onClick={refresh}>حمّل سجل القضية</LegacyButton>}
  </section>;
}

export type IntegrationId="war"|"ask"|"deviations"|"market"|"execution"|"offers"|"learning"|"signoffs"|"work"|"stock"|"cash";
export function IntegrationView({id,appRole}:{id:IntegrationId;appRole:AppRole}) {
  const {state,busy,send,refresh}=useCycle();
  const {city,search}=useDcb(s=>s.filters);
  if(!state)return <section className="cc-integrated"><Feedback/><LegacyButton type="button" variant="outline" onClick={refresh}>حمّل سجل القرار</LegacyButton></section>;
  const cases=state.cases.filter(c=>(city==="الكل"||c.city===city)&&
    (!search.trim()||[c.id,c.title,c.zone,c.product].join(" ").includes(search.trim())));
  const perspective=initialPerspective(appRole);
  const scopedSend:Send=payload=>perspective==="observer"?Promise.resolve():send({...payload,role:perspective});
  const branches={
    signoffs:{title:"القضايا التي تنتظر الاعتماد أو التكليف",matches:(c:Case)=>c.stage==="proposed"||c.stage==="approved"},
    work:{title:"القضايا المكلّفة ومتابعة الأثر",matches:(c:Case)=>c.stage==="assigned"||c.stage==="impact"},
    stock:{title:"قضايا المخزون والصلاحية",matches:(c:Case)=>c.topic==="stock"&&!terminal(c)},
    cash:{title:"قضايا التحصيل والائتمان",matches:(c:Case)=>c.topic==="cash"&&!terminal(c)},
  };
  const branch=id in branches?branches[id as keyof typeof branches]:null;
  return <section className="cc-integrated">
    <Feedback/>
    {branch?<Panel title={branch.title}><CaseList items={ranking(cases.filter(branch.matches))} today={state.today} limit={appRole==="gm"?5:undefined}/></Panel>:
    id==="war"?<War cases={cases} today={state.today}/>:
    id==="ask"?<Ask cases={cases}/>:
    id==="deviations"?<Deviations cases={cases} today={state.today} role={perspective==="observer"?"gm":perspective}/>:
    id==="market"?<Market cases={cases} today={state.today}/>:
    id==="execution"?<Execution visits={state.visits} role={perspective==="observer"?"gm":perspective} send={scopedSend} busy={busy}/>:
    id==="offers"?<Offers cases={cases} send={send} busy={busy}/>:
    <Learning cases={cases} today={state.today} role={perspective==="observer"?"gm":perspective}/>}
  </section>;
}
