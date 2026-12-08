"use client";

import Link from "next/link";
import {useCallback,useEffect,useRef,useState,type FormEvent,type ReactNode} from "react";
import {Badge,Kpi,Panel,n} from "./ui";
import {ragLabels} from "@/lib/cycle/strategy";
import {workKinds} from "@/lib/cycle/strategy-portfolio";
import {raidLabels} from "@/lib/raid/scopes";
import type {PortfolioView} from "@/lib/portfolio/service";

const tabs={board:"اللوحات",performance:"الأهداف والمؤشرات",execution:"المبادرات والبرامج والمشاريع",
  organization:"الهيكل والمساءلة",value:"المنافع والقيمة",reports:"تقارير PMO وSMO"} as const;
type Tab=keyof typeof tabs;
const status:Record<string,string>={candidate:"مرشح",active:"قيد التنفيذ",complete:"مكتمل",pending:"منتظر",done:"مكتمل",
  open:"مفتوح",submitted:"مرفوع",accepted:"معتمد",rejected:"مرفوض"};
const source:Record<string,string>={explicit:"تعيين مباشر",inherited:"مسؤولية موروثة",delegated:"تفويض",missing:"غير محدد"};
const widgets={strategy:"الاستراتيجية",execution:"التنفيذ",governance:"الحوكمة",value:"المنافع"} as const;
const fields={works:"الأعمال الاستراتيجية",completed:"الأعمال المكتملة",late:"الأعمال المتأخرة",blocked:"الأعمال المحجوبة",
  milestones:"المحطات",lateActivities:"الأنشطة المتأخرة",objectives:"الأهداف",offTrack:"الأهداف خارج المسار",
  openRaid:"RAID المفتوح",benefits:"المنافع المسجلة",realized:"المنافع المحققة"} as const;
const actions:Record<string,string>={unit:"تحديث الهيكل",plan:"تحديث الخطة",activity:"تخطيط نشاط",progress:"تسجيل التقدم",
  link:"ربط تبعية",unlink:"إزالة تبعية",benefit:"تعريف منفعة",reading:"تسجيل قياس","role-unit":"ربط دور بوحدة"};
type Payload=Record<string,unknown>;
type Submit=(e:FormEvent<HTMLFormElement>,build:(f:FormData)=>Payload)=>void;
type Choice={id:string;label:string};
const value=(f:FormData,k:string)=>String(f.get(k)??"").trim();
const linked=(f:FormData,k:string)=>value(f,k)||null;
const options=(items:Choice[])=>items.map(item=><option key={item.id} value={item.id}>{item.label}</option>);
function Select({name,label,choices,blank,initial}:{name:string;label:string;choices:Choice[];blank?:string;initial?:string|null}){
  return <label>{label}<select name={name} defaultValue={initial??""} required={!blank}>
    <option value="">{blank??"اختر"}</option>{options(choices)}
  </select></label>;
}
function Field({name,label,type="text",initial,required=true}:{name:string;label:string;type?:string;initial?:string|number|null;required?:boolean}){
  return <label>{label}<input name={name} type={type} dir={type==="text"?"auto":"ltr"} defaultValue={initial??""}
    required={required} maxLength={type==="text"?180:undefined} step={type==="number"?"any":undefined}/></label>;
}
function Form({children,submit,data,title="حفظ"}:{children:ReactNode;submit:Submit;data:(f:FormData)=>Payload;title?:string}){
  return <form className="cc-form pmo-form" onSubmit={e=>submit(e,data)}>{children}<button className="cc-btn">{title}</button></form>;
}
async function request<T>(path="",payload?:Payload):Promise<T>{
  const response=await fetch("/api/portfolio"+path,{cache:"no-store",
    ...(payload?{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)}:{})});
  const data=await response.json().catch(()=>null);
  if(!response.ok)throw new Error(data?.error??"تعذّر تحميل المحفظة.");
  return data as T;
}
function download(rows:(string|number|null)[][]){
  // Keep data from labels and source references inert in spreadsheet applications.
  const quote=(x:unknown)=>{
    const v=String(x??"");
    return '"'+(/^[\s]*[=+@-]/.test(v)&&typeof x==="string"?"'":"")+v.replaceAll('"','""')+'"';
  };
  const url=URL.createObjectURL(new Blob(["\uFEFF"+rows.map(row=>row.map(quote).join(",")).join("\r\n")],{type:"text/csv;charset=utf-8"}));
  const a=document.createElement("a");
  a.href=url;a.download="sezar-portfolio.csv";a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}

type InboxData={
  alerts:PortfolioView["alerts"];
  tasks:{id:string;label:string;due:string;state:string;proof:string}[];
};
export function PortfolioInbox({company}:{company:boolean}){
  const [inbox,setInbox]=useState<InboxData|null>(null);
  const [error,setError]=useState("");
  const pending=useRef(false);
  const refresh=useCallback(async()=>{
    try{setInbox(await request<InboxData>("?inbox=1"));}
    catch{/* The company license may not include the portfolio. */}
  },[]);
  useEffect(()=>{
    const initial=setTimeout(()=>void refresh(),0);
    const timer=setInterval(()=>{if(document.visibilityState==="visible"&&!pending.current)void refresh();},20_000);
    return ()=>{clearTimeout(initial);clearInterval(timer);};
  },[refresh]);
  const submit:Submit=async(e,build)=>{
    e.preventDefault();
    if(pending.current)return;
    pending.current=true;setError("");
    try{await request("",build(new FormData(e.currentTarget)));await refresh();}
    catch(e){setError((e as Error).message);}
    finally{pending.current=false;}
  };
  if(!inbox||!inbox.alerts.length&&!inbox.tasks.length)return null;
  return <Panel title={`تنبيهات المحفظة · ${inbox.alerts.length}`}>
    {error&&<p className="cc-feedback error" role="alert">{error}</p>}
    {inbox.alerts.slice(0,5).map(a=><div key={a.id} className="desk-row">
      {company?<Link href={"/portfolio?tab="+a.tab}>{a.label}</Link>:<b>{a.label}</b>}<small>{a.detail}</small>
    </div>)}
    {inbox.tasks.map(t=><details key={t.id} className="pmo-details">
      <summary>{t.label} · {t.due}</summary>
      <Form submit={submit} data={f=>({action:"progress",id:t.id,state:value(f,"state"),proof:value(f,"proof")})}>
        <Select name="state" label="الحالة" initial={t.state} choices={["pending","active","done"].map(id=>({id,label:status[id]}))}/>
        <Field name="proof" label="مرجع الإنجاز" initial={t.proof} required={false}/>
      </Form>
    </details>)}
  </Panel>;
}

export function PortfolioOffice({initial}:{initial?:string}){
  const [tab,setTab]=useState<Tab>(initial&&Object.hasOwn(tabs,initial)?initial as Tab:"board");
  const [data,setData]=useState<PortfolioView|null>(null);
  const [error,setError]=useState("");
  const [saved,setSaved]=useState("");
  const [busy,setBusy]=useState(false);
  const writing=useRef(false),version=useRef(0);
  const load=useCallback(async()=>{
    const ticket=++version.current;
    try{
      const next=await request<PortfolioView>();
      if(ticket===version.current)setData(next);
    }catch(e){if(ticket===version.current)setError((e as Error).message);}
  },[]);
  useEffect(()=>{
    const initial=setTimeout(()=>void load(),0);
    const timer=setInterval(()=>{if(document.visibilityState==="visible"&&!writing.current)void load();},20_000);
    return ()=>{version.current++;clearTimeout(initial);clearInterval(timer);};
  },[load]);
  const send=async(payload:Payload)=>{
    if(writing.current)return;
    writing.current=true;version.current++;setBusy(true);setError("");setSaved("");
    try{await request("",payload);setSaved("تم الحفظ.");await load();}
    catch(e){setError((e as Error).message);}
    finally{writing.current=false;setBusy(false);}
  };
  const submit:Submit=(e,build)=>{e.preventDefault();void send(build(new FormData(e.currentTarget)));};
  if(!data)return <Panel><p role={error?"alert":"status"}>{error||"جارٍ تحميل المحفظة…"}</p>
    {error&&<button className="cc-btn" onClick={()=>void load()}>أعد التحميل</button>}</Panel>;
  const props={data,submit,send};
  return <div className="pmo" aria-busy={busy}>
    <nav className="pmo-tabs" aria-label="المحفظة الاستراتيجية">
      {Object.entries(tabs).map(([key,title])=><button key={key} type="button"
        className={`cc-btn ${tab===key?"":"cc-btn-secondary"}`} aria-current={tab===key?"page":undefined}
        onClick={()=>setTab(key as Tab)}>{title}</button>)}
    </nav>
    {error&&<p className="cc-feedback error" role="alert">{error}</p>}
    {saved&&<p className="cc-feedback" role="status">{saved}</p>}
    {!!data.alerts.length&&<details className="cc-panel pmo-alerts">
      <summary>تنبيهات المحفظة · {data.alerts.length}</summary>
      {data.alerts.map(a=><div key={a.id} className="desk-row">
        <button className="cc-btn cc-btn-secondary" onClick={()=>setTab(a.tab as Tab)}>{a.label}</button>
        <span>{a.detail}</span><button className="cc-btn" onClick={()=>void send({action:"seen",alert:a.id})}>تم الاطلاع</button>
      </div>)}
    </details>}
    {tab==="board"&&<Boards {...props}/>}
    {tab==="performance"&&<Performance {...props}/>}
    {tab==="execution"&&<Execution {...props}/>}
    {tab==="organization"&&<Organization {...props}/>}
    {tab==="value"&&<Benefits {...props}/>}
    {tab==="reports"&&<Reports data={data}/>}
  </div>;
}
type Props={data:PortfolioView;submit:Submit;send:(payload:Payload)=>Promise<void>};
const unitChoices=(data:PortfolioView)=>data.units.map(u=>({id:u.id,label:u.name}));
const workChoices=(data:PortfolioView)=>data.work.map(w=>({id:w.id,label:`${workKinds[w.kind]} · ${w.title}`}));
const roleChoices=(data:PortfolioView)=>data.roles.map(r=>({id:r.id,label:r.name}));

function Boards({data,submit}:Props){
  const [view,setView]=useState<"board"|"exec">(data.manager?"board":"exec");
  const saved=data.settings.find(s=>s.view===view);
  const visible=new Set(saved?.widgets??Object.keys(widgets));
  const ids=new Set(saved?.unit?[saved.unit]:[]);
  for(let pass=0;pass<data.units.length;pass++)for(const u of data.units)if(u.parent&&ids.has(u.parent))ids.add(u.id);
  const work=saved?.unit?data.work.filter(w=>w.plan?.unit&&ids.has(w.plan.unit)):data.work;
  const workIds=new Set(work.map(w=>w.id)),results=new Set(work.map(w=>w.resultId));
  const objectives=saved?.unit?data.objectives.filter(o=>o.metrics.some(m=>results.has(m.id))):data.objectives;
  const benefits=data.benefits.filter(b=>workIds.has(b.work));
  const raid=saved?.unit?data.raci.filter(r=>workIds.has(r.nodeId)||results.has(r.nodeId)):data.raci;
  return <>
    <Panel title={view==="board"?"لوحة مجلس الإدارة":"لوحة الإدارة التنفيذية"} tail={data.manager&&<button type="button" className="cc-btn cc-btn-secondary"
      onClick={()=>setView(view==="board"?"exec":"board")}>{view==="board"?"الإدارة التنفيذية":"مجلس الإدارة"}</button>}>
      <p className="cc-muted">النطاق {data.units.find(u=>u.id===saved?.unit)?.name??"الشركة كلها"} · {data.today}</p>
      <details><summary>تخصيص اللوحة</summary>
        <Form key={view+JSON.stringify(saved)} submit={submit} data={f=>({action:"dashboard",view,unit:linked(f,"unit"),widgets:f.getAll("widgets")})}>
          <Select name="unit" label="وحدة تنظيمية" choices={unitChoices(data)} blank="الشركة كلها" initial={saved?.unit}/>
          <fieldset className="pmo-checks"><legend>البطاقات المعروضة</legend>
            {Object.entries(widgets).map(([key,title])=><label key={key}><input type="checkbox" name="widgets" value={key} defaultChecked={visible.has(key)}/>{title}</label>)}
          </fieldset>
        </Form>
      </details>
    </Panel>
    <div className="cc-kpis">
      {visible.has("strategy")&&<Kpi label="أهداف خارج المسار" value={objectives.filter(o=>o.progress.rag==="red").length} note={`من ${objectives.length} أهداف`}/>}
      {visible.has("execution")&&<Kpi label={view==="board"?"الأعمال المكتملة":"الأعمال المتأخرة"} value={work.filter(w=>view==="board"?w.status==="complete":w.late).length} note={`من ${work.length} أعمال`}/>}
      {visible.has("governance")&&data.governance&&<Kpi label="مخاطر ومشكلات مفتوحة" value={raid.filter(r=>["risk","issue"].includes(r.kind)&&["open","submitted"].includes(r.status)).length}/>}
      {visible.has("value")&&<Kpi label="منافع بلغت المستهدف" value={benefits.filter(b=>b.progress!==null&&b.progress>=100).length} note={`من ${benefits.length} منافع`}/>}
    </div>
    {visible.has("execution")&&<Panel title="حالة تنفيذ المحفظة">
      {["candidate","active","complete"].map(key=>{
        const count=work.filter(w=>w.status===key).length;
        return <div className="pmo-meter" key={key}><span>{status[key]}</span><progress max={Math.max(1,work.length)} value={count}/><b>{count}</b></div>;
      })}
      {view==="exec"&&work.filter(w=>w.late||w.blockers.length).map(w=><p key={w.id}>{w.title} · {w.blockers.length?"بانتظار تبعيات":"متأخر"}</p>)}
    </Panel>}
    {visible.has("strategy")&&<Panel title="الأهداف ذات الأولوية">
      {!objectives.length&&<p className="cc-muted">لا توجد أهداف في النطاق المحدد.</p>}
      {[...objectives].sort((a,b)=>(a.progress.percent??-1)-(b.progress.percent??-1)).slice(0,view==="board"?5:8).map(o=><div key={o.id} className="pmo-meter">
        <span>{o.title}</span><progress max={100} value={o.progress.percent??0}/><b>{o.progress.percent===null?"غير مُقيّم":n(o.progress.percent)+"٪"}</b>
      </div>)}
    </Panel>}
    {visible.has("governance")&&data.governance&&<Panel title="المخاطر والمشكلات المفتوحة">
      {raid.filter(r=>["risk","issue"].includes(r.kind)&&["open","submitted"].includes(r.status)).sort((a,b)=>a.due.localeCompare(b.due))
        .slice(0,5).map(r=><div className="desk-row" key={r.id}><Link href={"/raid#raid-"+r.id}>{r.title}</Link><small>{r.due} · {r.actualOwner??"بلا شاغل"}</small></div>)}
      {!raid.some(r=>["risk","issue"].includes(r.kind)&&["open","submitted"].includes(r.status))&&<p className="cc-muted">لا توجد مخاطر أو مشكلات مفتوحة في النطاق المحدد.</p>}
    </Panel>}
  </>;
}
function ReadingForm({id,kind,today,submit}:{id:string;kind:"metric"|"benefit";today:string;submit:Submit}){
  return <Form submit={submit} title="سجّل القراءة" data={f=>({action:"reading",id,kind,day:value(f,"day"),actual:Number(f.get("actual")),reference:value(f,"reference")})}>
    <Field name="day" label="تاريخ القراءة" type="date" initial={today}/>
    <Field name="actual" label="القيمة الفعلية" type="number"/><Field name="reference" label="مصدر أو مرجع القياس"/>
  </Form>;
}
function History({rows}:{rows:{day:string;actual:number;reference:string}[]}){
  if(!rows.length)return <p className="cc-muted">لا توجد قراءات مسجلة في السجل.</p>;
  return <div className="pmo-table"><table><thead><tr><th>التاريخ</th><th>القيمة</th><th>مرجع القياس</th></tr></thead>
    <tbody>{rows.map(r=><tr key={r.day}><td>{r.day}</td><td>{n(r.actual)}</td><td>{r.reference}</td></tr>)}</tbody></table></div>;
}
function Performance({data,submit}:Props){
  return <Panel title="متابعة الأهداف والنتائج والمؤشرات" tail={<Link href="/strategy" className="cc-btn cc-btn-secondary">إدارة الأهداف والمؤشرات</Link>}>
    {!data.objectives.length&&<p>أنشئ هدفًا واربطه بنتيجة رئيسية أو مؤشر من صفحة الأهداف والمؤشرات.</p>}
    {data.objectives.map(o=><article className="pmo-item" key={o.id}>
      <h3>{o.title}</h3><p>{o.owner} · {o.start} — {o.end} · {ragLabels[o.progress.rag]}</p>
      {o.metrics.map(m=><details key={m.id} className="pmo-details">
        <summary>{m.title} · {m.kind==="kr"?"نتيجة رئيسية":"مؤشر أداء"} · {ragLabels[m.progress.rag]}</summary>
        <p>خط الأساس {n(m.baseline)} · المستهدف {n(m.target)} · الفعلي {m.reading.actual===null?"غير متاح":n(m.reading.actual)} {m.reading.unit}</p>
        {m.reading.asOf&&<p>{m.reading.asOf} · {m.reading.reference}</p>}
        {m.progress.percent!==null&&<div className="pmo-meter"><span>التقدم</span><progress max={100} value={m.progress.percent}/><b>{n(m.progress.percent)}٪</b></div>}
        {m.source.mode==="manual"&&<>
          <History rows={data.readings.filter(r=>r.entity===m.id)}/>
          {data.manager&&<ReadingForm id={m.id} kind="metric" today={data.today} submit={submit}/>}
        </>}
      </details>)}
    </article>)}
  </Panel>;
}

function Execution({data,submit,send}:Props){
  const [selection,setSelection]=useState("");
  const work=data.work.find(w=>w.id===selection)??data.work[0];
  const entries=workChoices(data).concat(data.activities.map(a=>({id:a.id,label:`${data.work.find(w=>w.id===a.work)?.title??""} / ${a.label}`})));
  const title=(id:string)=>entries.find(e=>e.id===id)?.label??id;
  const role=(id:string|null)=>data.roles.find(r=>r.id===id)?.name??"دون إسناد";
  const activities=data.activities.filter(a=>a.work===work?.id);
  return <>
    <Panel title="متابعة التنفيذ المباشر" tail={<Link className="cc-btn cc-btn-secondary" href="/strategy">تعريف الأعمال وإدارة حالتها</Link>}>
      {!work?<p>ابدأ بإضافة عمل استراتيجي إلى نتيجة رئيسية في صفحة الأهداف والمؤشرات.</p>:<>
        <label className="pmo-filter">العمل الاستراتيجي<select value={work.id} onChange={e=>setSelection(e.target.value)}>{options(workChoices(data))}</select></label>
        <div className="pmo-meter"><span>الأنشطة المكتملة</span><progress max={Math.max(1,work.total)} value={work.done}/><b>{work.done} / {work.total}</b></div>
        <p>{status[work.status]} · {work.plan?.due??"الموعد غير محدد"} {work.late&&<Badge tone="red">متأخر</Badge>}</p>
        {work.plan?.parent&&<p>العمل الأعلى · {title(work.plan.parent)}</p>}
        {work.blockers.length>0&&<p>يعتمد على · {work.blockers.map(title).join("، ")}</p>}
        {data.planner&&work.status!=="complete"&&<details className="pmo-details" key={work.id}>
          <summary>ضبط الوحدة والفترة والعمل الأعلى</summary>
          <Form submit={submit} data={f=>({action:"plan",work:work.id,parent:linked(f,"parent"),unit:linked(f,"unit"),
            start:linked(f,"start"),due:linked(f,"due")})}>
            <Select name="parent" label="العمل الأعلى" initial={work.plan?.parent} blank="مستقل"
              choices={workChoices(data).filter(x=>data.work.some(w=>w.id===x.id&&w.id!==work.id&&w.resultId===work.resultId&&w.status!=="complete"&&
                (work.kind==="project"?w.kind!=="project":work.kind==="programme"&&w.kind==="initiative")))}/>
            <Select name="unit" label="الوحدة التنظيمية" initial={work.plan?.unit} blank="دون وحدة" choices={unitChoices(data)}/>
            <Field name="start" label="البداية" type="date" initial={work.plan?.start} required={false}/>
            <Field name="due" label="الموعد النهائي" type="date" initial={work.plan?.due} required={false}/>
          </Form>
        </details>}
      </>}
    </Panel>
    {work&&<Panel title="الأنشطة والمحطات">
      {data.planner&&work.status!=="complete"&&<details className="pmo-details">
        <summary>إضافة نشاط أو محطة</summary><ActivityForm key={work.id} data={data} work={work.id} submit={submit}/>
      </details>}
      {!activities.length&&<p className="cc-muted">لا توجد أنشطة لهذا العمل.</p>}
      {activities.map(a=><article key={a.id} className="pmo-item">
        <h3>{a.label} <Badge tone={a.late?"red":a.state==="done"?"green":"neutral"}>{a.late?"متأخر":status[a.state]}</Badge></h3>
        <p>{a.kind==="milestone"?"محطة":"نشاط"} · {a.due} · {role(a.role)}</p>
        {a.blockers.length>0&&<p>بانتظار · {a.blockers.map(title).join("، ")}</p>}
        {a.proof&&<p>مرجع التنفيذ · {a.proof}</p>}
        {work.status!=="complete"&&(data.planner||data.roles.some(r=>r.id===a.role&&r.holder===data.actor))&&
          <details className="pmo-details"><summary>تحديث التقدم</summary>
            <Form submit={submit} data={f=>({action:"progress",id:a.id,state:value(f,"state"),proof:value(f,"proof")})}>
              <Select name="state" label="الحالة" initial={a.state} choices={["pending","active","done"].map(id=>({id,label:status[id]}))}/>
              <Field name="proof" label="مرجع الإنجاز" initial={a.proof} required={false}/>
            </Form>
          </details>}
        {data.planner&&work.status!=="complete"&&a.state!=="done"&&<details className="pmo-details"><summary>تعديل بيانات النشاط</summary>
          <ActivityForm activity={a} data={data} work={work.id} submit={submit}/>
        </details>}
      </article>)}
    </Panel>}
    <Panel title="التبعيات بين الأعمال والأنشطة">
      {data.planner&&entries.length>1&&<Form submit={submit} title="أضف التبعية"
        data={f=>({action:"link",before:value(f,"before"),after:value(f,"after"),why:value(f,"why")})}>
        <Select name="before" label="ينتهي أولاً" choices={entries}/>
        <Select name="after" label="يعتمد على الإنجاز" choices={entries}/>
        <Field name="why" label="سبب التبعية"/>
      </Form>}
      {data.links.length===0&&<p className="cc-muted">لا توجد تبعيات مسجّلة.</p>}
      {data.links.map(l=><div className="desk-row" key={l.before+"-"+l.after}>
        <div><b>{title(l.after)}</b> يعتمد على <b>{title(l.before)}</b><p>{l.why}</p></div>
        {data.planner&&<button type="button" className="cc-btn cc-btn-secondary" onClick={()=>void send({action:"unlink",before:l.before,after:l.after})}>إزالة الربط</button>}
      </div>)}
    </Panel>
  </>;
}
function ActivityForm({activity,data,work,submit}:{activity?:PortfolioView["activities"][number];data:PortfolioView;work:string;submit:Submit}){
  return <Form submit={submit} data={f=>({action:"activity",id:activity?.id,work,label:value(f,"label"),kind:value(f,"kind"),due:value(f,"due"),role:linked(f,"role")})}>
    <Field name="label" label="اسم النشاط" initial={activity?.label}/>
    <Select name="kind" label="النوع" initial={activity?.kind??"activity"} choices={[{id:"activity",label:"نشاط"},{id:"milestone",label:"محطة"}]}/>
    <Field name="due" label="الموعد" type="date" initial={activity?.due}/>
    <Select name="role" label="R · المنفّذ" initial={activity?.role} blank="إسناد لاحق" choices={roleChoices(data)}/>
  </Form>;
}

function Organization({data,submit}:Props){
  const [selected,setSelected]=useState("");
  const selectedUnit=data.units.find(unit=>unit.id===selected);
  const choices=unitChoices(data);
  const name=(id:string|null)=>data.roles.find(r=>r.id===id)?.name??"غير محدد";
  const tree=(parent:string|null):ReactNode=>{
    const children=data.units.filter(u=>u.parent===parent);
    return children.length?<ul className="pmo-tree">{children.map(u=><li key={u.id}><b>{u.name}</b>{tree(u.id)}</li>)}</ul>:null;
  };
  return <>
    <Panel title="الهيكل التنظيمي المخصص">
      {tree(null)??<p className="cc-muted">أضف وحدة أولى، ثم اربط بها الأقسام أو الفروع.</p>}
      {data.manager&&<>
        <label className="pmo-filter">الوحدة المراد تعديلها<select value={selected} onChange={e=>setSelected(e.target.value)}>
          <option value="">وحدة جديدة</option>{options(choices)}</select></label>
        <Form key={selected+selectedUnit?.name+selectedUnit?.parent} submit={submit} data={f=>({action:"unit",id:selectedUnit?.id,name:value(f,"name"),parent:linked(f,"parent")})}>
          <Field name="name" label="اسم الوحدة" initial={selectedUnit?.name}/>
          <Select name="parent" label="الوحدة الأم" choices={choices.filter(u=>u.id!==selected)} blank="في المستوى الأعلى" initial={selectedUnit?.parent}/>
        </Form>
      </>}
    </Panel>
    {data.governance&&<>
      <Panel title="الأدوار الوظيفية وشاغلوها" tail={<Link href="/raid" className="cc-btn cc-btn-secondary">إدارة الأدوار والتفويضات</Link>}>
        {data.roles.length===0&&<p>أضف الأدوار الوظيفية وشاغليها من سجل الحوكمة.</p>}
        {data.roles.map(r=><div className="pmo-item" key={r.id}><b>{r.name}</b>
          <p>{data.units.find(u=>u.id===r.unit)?.name??r.department} · {r.holderName??"لا يوجد شاغل ساري"}</p>
          {data.manager&&<Form submit={submit} data={f=>({action:"role-unit",role:r.id,unit:linked(f,"unit")})}>
            <Select name="unit" label="ربط الدور بوحدة" choices={choices} initial={r.unit} blank="إلغاء ربط الوحدة"/>
          </Form>}
        </div>)}
      </Panel>
      <Panel title="مصفوفة RACI من سجل RAID" tail={<Link href="/raid" className="cc-btn cc-btn-secondary">إدارة بنود RAID</Link>}>
        {!data.raci.length&&<p className="cc-muted">تظهر المساءلة عند تسجيل خطر أو مشكلة أو إجراء أو قرار.</p>}
        <div className="pmo-table"><table><thead><tr><th>البند والحالة</th><th>A · صاحب القرار</th><th>R · المنفّذ</th><th>C · يُستشار</th><th>I · يُبلّغ</th></tr></thead>
          <tbody>{data.raci.map(r=><tr key={r.id}>
            <td><Link href={"/raid#raid-"+r.id}>{r.title}</Link><small>{raidLabels[r.kind]} · {status[r.status]} · {r.due}</small></td>
            <td>{name(r.accountable)}<small>{r.actualOwner??"بلا شاغل"} · {source[r.source]}</small></td><td>{name(r.executor)}</td>
            <td>{r.consulted.map(p=><small key={p.role}>{name(p.role)} · {p.done?"ردّ":"ينتظر الرد"}</small>)}</td>
            <td>{r.informed.map(p=><small key={p.role}>{name(p.role)} · {p.done?"اطّلع":"لم يؤكد الاطلاع"}</small>)}</td>
          </tr>)}</tbody></table></div>
      </Panel>
    </>}
  </>;
}

function Benefits({data,submit}:Props){
  const [selected,setSelected]=useState("");
  const b=data.benefits.find(x=>x.id===selected);
  return <Panel title="سجل المنافع والقيمة">
    {data.planner&&data.work.length>0&&<details className="pmo-details"><summary>إضافة منفعة أو تعديلها</summary>
      <label className="pmo-filter">المنفعة<select value={selected} onChange={e=>setSelected(e.target.value)}><option value="">منفعة جديدة</option>
        {options(data.benefits.map(x=>({id:x.id,label:x.label})))}</select></label>
      <Form key={b?.id??"new"} submit={submit} data={f=>({action:"benefit",id:b?.id,work:value(f,"work"),label:value(f,"label"),unit:value(f,"unit"),
        due:value(f,"due"),direction:value(f,"direction"),baseline:Number(f.get("baseline")),target:Number(f.get("target"))})}>
        <Select name="work" label="العمل المسؤول عن المنفعة" choices={workChoices(data)} initial={b?.work}/>
        <Field name="label" label="المنفعة" initial={b?.label}/>
        <Field name="unit" label="وحدة القياس أو العملة" initial={b?.unit}/>
        <Field name="due" label="موعد التحقق" type="date" initial={b?.due}/>
        <Field name="baseline" label="خط الأساس" type="number" initial={b?.baseline}/>
        <Field name="target" label="المستهدف" type="number" initial={b?.target}/>
        <Select name="direction" label="اتجاه التحسن" initial={b?.direction??"increase"} choices={[{id:"increase",label:"زيادة"},{id:"decrease",label:"خفض"}]}/>
      </Form>
    </details>}
    {data.benefits.length===0&&<p className="cc-muted">عرّف منفعة مرتبطة بعمل استراتيجي لبدء قياسها.</p>}
    {data.benefits.map(item=><article key={item.id} className="pmo-item">
      <h3>{item.label} {item.late&&<Badge tone="red">تأخر التحقق</Badge>}</h3>
      <p>{data.work.find(w=>w.id===item.work)?.title} · موعد التحقق {item.due}</p>
      <p>خط الأساس {n(item.baseline)} · المستهدف {n(item.target)} · الفعلي {item.latest?n(item.latest.actual):"غير مقاس"} {item.unit}</p>
      <p>التغير المخطط {n(item.target-item.baseline)} {item.unit}
        {item.latest&&` · التغير المقاس ${n(item.latest.actual-item.baseline)} ${item.unit} · ${item.latest.reference}`}</p>
      {item.progress!==null&&<div className="pmo-meter"><span>تحقق المنفعة</span><progress value={Math.min(100,Math.max(0,item.progress))} max={100}/><b>{n(item.progress)}٪</b></div>}
      <details className="pmo-details"><summary>توثيق القياس وتاريخه</summary>
        <History rows={item.history}/>
        {data.planner&&<ReadingForm id={item.id} kind="benefit" today={data.today} submit={submit}/>}
      </details>
    </article>)}
  </Panel>;
}

function Reports({data}:{data:PortfolioView}){
  const metrics=Object.entries(fields) as [keyof typeof fields,string][];
  const exportReport=()=>{
    const rows:(string|number|null)[][]=[["تقرير المحفظة",data.today],...metrics.map(([key,label])=>[label,data.metrics[key]]),
      [],["العمل","النوع","الحالة","الموعد","المكتمل من الأنشطة","إجمالي الأنشطة","التبعيات المعلقة"]];
    const role=(id:string|null)=>data.roles.find(r=>r.id===id)?.name??"غير محدد";
    rows.push(...data.work.map(w=>[w.title,workKinds[w.kind],status[w.status],w.plan?.due??null,w.done,w.total,w.blockers.length]),
      [],["النشاط","الحالة","الموعد","التأخير","مرجع التنفيذ"],
      ...data.activities.map(a=>[a.label,status[a.state],a.due,a.late?"متأخر":"",a.proof]),
      [],["الهدف","المؤشر","خط الأساس","المستهدف","الفعلي","الوحدة","مرجع القياس"],
      ...data.objectives.flatMap(o=>o.metrics.map(m=>[o.title,m.title,m.baseline,m.target,m.reading.actual,m.reading.unit,m.reading.reference])),
      [],["المنفعة","وحدة المنفعة","خط الأساس","المستهدف","الفعلي","المرجع"],
      ...data.benefits.map(b=>[b.label,b.unit,b.baseline,b.target,b.latest?.actual??null,b.latest?.reference??null]),
      [],["RAID","النوع","الحالة","الاستحقاق","مالك القرار","المنفذ","الاستشارة","الإبلاغ"],
      ...data.raci.map(r=>[r.title,raidLabels[r.kind],status[r.status],r.due,role(r.accountable),role(r.executor),
        r.consulted.map(p=>role(p.role)+" / "+(p.done?"ردّ":"معلّق")).join("، "),
        r.informed.map(p=>role(p.role)+" / "+(p.done?"اطّلع":"معلّق")).join("، ")]),
      [],["لقطات الأيام",...metrics.map(([,label])=>label)],
      ...data.snapshots.map(s=>[s.day,...metrics.map(([key])=>s.metrics[key])]));
    download(rows);
  };
  return <>
    <Panel title="تقرير مكتب المشاريع PMO" tail={<button type="button" className="cc-btn" onClick={exportReport}>تصدير CSV</button>}>
      <div className="cc-kpis">{(["works","completed","late","blocked","milestones","lateActivities"] as const)
        .map(key=><Kpi key={key} label={fields[key]} value={data.metrics[key]}/>)}</div>
      <div className="pmo-table"><table><thead><tr><th>العمل</th><th>الحالة</th><th>الموعد</th><th>الأنشطة</th><th>تبعيات معلّقة</th></tr></thead><tbody>
        {data.work.map(w=><tr key={w.id}><td>{w.title} <small>{workKinds[w.kind]}</small></td>
          <td>{status[w.status]}{w.late&&" · متأخر"}</td><td>{w.plan?.due??"—"}</td><td>{w.done} / {w.total}</td><td>{w.blockers.length}</td></tr>)}</tbody></table></div>
    </Panel>
    <Panel title="تقرير مكتب الاستراتيجية SMO">
      <div className="cc-kpis">{(["objectives","offTrack","openRaid","benefits","realized"] as const)
        .filter(key=>key!=="openRaid"||data.governance).map(key=><Kpi key={key} label={fields[key]} value={data.metrics[key]}/>)}</div>
      {data.objectives.map(o=><div key={o.id} className="pmo-meter">
        <span>{o.title}</span><progress value={o.progress.percent??0} max={100}/><b>{o.progress.percent===null?"غير مُقيّم":n(o.progress.percent)+"٪"}</b>
      </div>)}
    </Panel>
    <Panel title="السجل اليومي للتقارير">
      {!data.snapshots.length&&<p className="cc-muted">يبدأ السجل عند فتح المدير العام للمحفظة أو تشغيل مهمة التقرير المجدول.</p>}
      <div className="pmo-table"><table><thead><tr><th>اليوم</th><th>الأعمال المكتملة</th><th>المتأخرة</th><th>الأهداف خارج المسار</th><th>المنافع المحققة</th></tr></thead>
        <tbody>{data.snapshots.map(s=><tr key={s.day}><td>{s.day}</td><td>{s.metrics.completed}</td><td>{s.metrics.late}</td><td>{s.metrics.offTrack}</td><td>{s.metrics.realized}</td></tr>)}</tbody></table></div>
    </Panel>
    <Panel title="آخر التحديثات">
      {data.audit.map(row=><p key={String(row.seq)}>{String(row.at).slice(0,10)} · {actions[String(row.action)]??String(row.action)} · {String(row.actor)}</p>)}
    </Panel>
  </>;
}
