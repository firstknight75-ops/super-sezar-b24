"use client";
import Link from "next/link";

import {useEffect,useState,type FormEvent} from "react";
import type {allocateStrategicPortfolio} from "@/lib/cycle/strategy-portfolio";
import type {raidView} from "@/lib/raid/service";
import {raidKinds,raidLabels,scopes,scopeLabels} from "@/lib/raid/scopes";
import {Panel} from "./ui";

type Data=Awaited<ReturnType<typeof raidView>>;
const sourceLabels={explicit:"صريحة",inherited:"موروثة من النتيجة",delegated:"مفوّضة",missing:"بلا تعيين"};
const statusLabels={open:"مفتوح",submitted:"بانتظار القرار",accepted:"مقبول",rejected:"مرفوض"};
const endpoint="/api/raid";
type FundingPlan=NonNullable<ReturnType<typeof allocateStrategicPortfolio>>["base"];
const displayNumber=new Intl.NumberFormat("ar-IQ",{maximumFractionDigits:2});

function FundingDetails({snapshot,variant}:{snapshot:string;variant:unknown}){
  const plan=JSON.parse(snapshot) as FundingPlan;
  return <details><summary>حزمة التمويل المحفوظة</summary>
    <p>{variant==="base"?"الميزانية الأصلية":"بعد خفض الميزانية"} · {displayNumber.format(plan.budget)} د.ع · {displayNumber.format(plan.hours)} ساعة عمل</p>
    <p>الأثر المقدّر {displayNumber.format(plan.impact)} بوحدة النتيجة · التآزر {displayNumber.format(plan.synergy)}</p>
    <ul>{plan.items.map(item=><li key={item.id}>{item.title} · {item.estimateSource}</li>)}</ul>
  </details>;
}

export function RaidScreen({runId,runVariant,runNode,runAmount}:{runId?:string;runVariant?:string;runNode?:string;runAmount?:string}){
  const [data,setData]=useState<Data|null>(null),[error,setError]=useState(""),[busy,setBusy]=useState(false),[reload,setReload]=useState(0);
  const [kind,setKind]=useState<typeof raidKinds[number]>(runId?"decision":"risk"),[decisionScope,setDecisionScope]=useState<typeof scopes[number]>("budget_approval");
  const [filter,setFilter]=useState("all"),[node,setNode]=useState("");
  useEffect(()=>{
    const controller=new AbortController();
    fetch(endpoint,{signal:controller.signal,cache:"no-store"}).then(async r=>{
      const value=await r.json();
      if(!r.ok)throw Error(value.error);
      setData(value);setError("");
    }).catch(e=>{if(!controller.signal.aborted)setError(e.message);});
    return ()=>controller.abort();
  },[reload]);

  async function submit(event:FormEvent<HTMLFormElement>, action:string, overrides:Record<string,unknown>={}){
    event.preventDefault();
    if(busy)return;
    const form=event.currentTarget;
    const payload:Record<string,unknown>={...Object.fromEntries(new FormData(form)),...overrides,action};
    if(action==="create"||action==="delegate"){
      const key=action==="create"?"amount":"cap";
      payload[key]=payload[key]===""||payload[key]===undefined?null:Number(payload[key]);
      payload.currency=payload[key]===null?null:payload.currency;
      if(action==="create"){
        payload.executorRole=payload.executorRole||null;
        if(runId&&payload.scope==="budget_approval")payload.source={type:"portfolio",runId,variant:runVariant};
        if(payload.kind==="action"&&payload.caseId)payload.source={type:"task",caseId:payload.caseId,taskRole:payload.taskRole};
      }
    }
    setBusy(true);setError("");
    try{
      const response=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
      const body=await response.json();
      if(!response.ok)throw Error(body.error);
      setData(body);form.reset();
    }catch(e){setError(e instanceof Error?e.message:"تعذّر حفظ الإجراء.");}
    finally{setBusy(false);}
  }

  useEffect(()=>{
    if(data&&window.location.hash.startsWith("#raid-"))document.getElementById(window.location.hash.slice(1))?.scrollIntoView();
  },[data]);
  if(!data)return <Panel>{error?<><p role="alert">{error}</p><button className="cc-btn" onClick={()=>setReload(n=>n+1)}>أعد المحاولة</button></>:"جارٍ تحميل سجل الحوكمة…"}</Panel>;
  const roleName=(id:unknown)=>data.roles.find(r=>r.id===id)?.name??"—";
  const nodeName=(id:unknown)=>data.nodes.find(n=>n.id===id)?.title??"—";
  const nodeSelect=(defaultNode="")=><label>النتيجة أو المشروع<select name="nodeId" required defaultValue={defaultNode}>
    <option value="">اختر عقدة الحوكمة</option>
    {data.nodes.filter(n=>n.active).map(n=><option key={n.id} value={n.id}>{n.kind==="kr"?"نتيجة · ":"مشروع · "}{n.title}</option>)}
  </select></label>;
  const roleSelect=(name:string,label:string,required=true)=><label>{label}<select name={name} required={required} defaultValue="">
    <option value="">اختر الدور</option>{data.roles.map(r=><option key={r.id} value={r.id}>{r.name} · {r.department}</option>)}
  </select></label>;
  const scopeSelect=<label>نطاق القرار<select name="scope">{scopes.map(scope=><option key={scope} value={scope}>{scopeLabels[scope]}</option>)}</select></label>;
  const currencySelect=<label>العملة<select name="currency"><option value="IQD">د.ع · دينار عراقي</option><option value="USD">USD · سنت أمريكي</option></select></label>;
  const dates=<div className="cc-grid2"><label>بداية السريان<input name="starts" type="date" required defaultValue={data.today}/></label>
    <label>أول يوم خارج السريان<input name="ends" type="date" required/></label></div>;
  const activeScope=kind==="risk"?"risk_closure":kind==="issue"?"issue_resolution":kind==="action"?"action_completion":decisionScope;
  const visible=data.items.filter(i=>(filter==="all"||filter===i.kind)&&(!node||i.nodeId===node));

  return <>
    {error&&<p role="alert" className="cc-feedback error">{error}</p>}
    {data.editable&&<Panel title="تهيئة الحوكمة">
      <details><summary>الأدوار الوظيفية وشاغلوها</summary>
        <form className="cc-form" onSubmit={e=>void submit(e,"role")}>
          <label>اسم الدور<input name="name" required maxLength={180}/></label>
          <label>القسم<input name="department" required maxLength={180}/></label>
          <button className="cc-btn" disabled={busy}>احفظ الدور</button>
        </form>
        <form className="cc-form" onSubmit={e=>void submit(e,"holder")}>
          {roleSelect("roleId","الدور الوظيفي")}
          <label>الحساب<select name="userId" required defaultValue=""><option value="">اختر الحساب</option>{data.accounts.map(u=><option key={u.id} value={u.id}>{u.name} · {u.username}</option>)}</select></label>
          {dates}<button className="cc-btn" disabled={busy}>احفظ شغل الدور</button>
        </form>
        {data.holders.map(h=><form className="desk-row" key={h.id} onSubmit={e=>void submit(e,"end-holder",{id:h.id})}>
          <span>{roleName(h.roleId)} · {data.accounts.find(u=>u.id===h.userId)?.name??"حساب غير فعّال"} · {h.starts} ← {h.ends}</span>
          {h.starts<data.today&&h.ends>data.today&&<button className="cc-btn cc-btn-secondary" disabled={busy}>أنه التكليف اليوم</button>}
        </form>)}
      </details>
      <details><summary>ملكية نطاق القرار</summary>
        <form className="cc-form" onSubmit={e=>void submit(e,"owner")}>
          {nodeSelect()}{scopeSelect}{roleSelect("roleId","دور المالك")}
          <button className="cc-btn" disabled={busy}>احفظ الملكية</button>
        </form>
        {data.assignments.map(a=><p key={String(a.node_id)+String(a.scope)}>{nodeName(a.node_id)} · {scopeLabels[a.scope as keyof typeof scopeLabels]} · {roleName(a.role_id)}</p>)}
      </details>
      <details><summary>التفويض المؤقت</summary>
        <form className="cc-form" onSubmit={e=>void submit(e,"delegate")}>
          {nodeSelect()}{scopeSelect}{roleSelect("toRole","الدور المفوّض إليه")}{dates}
          <label>سقف مالي اختياري للدينار أو السنت<input name="cap" type="number" min="0" step="1"/></label>
          {currencySelect}<label>سبب التفويض<textarea name="reason" minLength={8} maxLength={1000} required/></label>
          <button className="cc-btn" disabled={busy}>احفظ التفويض</button>
        </form>
        {data.delegations.map(d=><div key={String(d.id)} className="cc-panel">
          <p>{nodeName(d.node_id)} · {scopeLabels[d.scope as keyof typeof scopeLabels]} · {roleName(d.from_role)} ← {roleName(d.to_role)}</p>
          <p>{String(d.starts)} إلى ما قبل {String(d.ends)} · {d.revoked_at?"ملغى":String(d.ends)<=data.today?"منتهٍ":String(d.starts)>data.today?"مجدول":"سارٍ"}</p>
          {!d.revoked_at&&String(d.ends)>data.today&&<form className="cc-form" onSubmit={e=>void submit(e,"revoke",{id:d.id})}>
            <label>سبب الإلغاء<input name="reason" required minLength={8} maxLength={1000}/></label>
            <button className="cc-btn cc-btn-secondary" disabled={busy}>ألغِ التفويض</button>
          </form>}
        </div>)}
      </details>
    </Panel>}
    {data.editable&&<Panel title="تسجيل بند حوكمة">
      <form className="cc-form" onSubmit={e=>void submit(e,"create",{kind,scope:activeScope})}>
        {nodeSelect(runNode??"")}
        <label>نوع البند<select value={kind} onChange={e=>setKind(e.target.value as typeof kind)}>
          {raidKinds.map(k=><option key={k} value={k}>{raidLabels[k]}</option>)}
        </select></label>
        {kind==="decision"&&<label>نطاق القرار<select value={decisionScope} onChange={e=>setDecisionScope(e.target.value as typeof decisionScope)}>
          <option value="budget_approval">اعتماد الميزانية</option><option value="strategic_impact_acceptance">قبول الأثر الاستراتيجي</option>
        </select></label>}
        <label>عنوان البند<input name="title" required maxLength={180}/></label>
        <label>التفاصيل والمطلوب<textarea name="detail" minLength={8} maxLength={1000} required/></label>
        <label>الموعد<input name="due" type="date" required defaultValue={data.today}/></label>
        {roleSelect("executorRole","دور التنفيذ",kind==="action"||activeScope==="budget_approval")}
        {activeScope==="budget_approval"&&<>{currencySelect}<label>المبلغ بالدينار أو السنت<input name="amount" type="number" min="0" step="1" defaultValue={runAmount??""} required/></label></>}
        {kind==="action"&&<details><summary>ربط مهمة قائمة في قضية</summary>
          <label>معرّف القضية<input name="caseId" maxLength={180}/></label>
          <label>جهة مهمة القضية<select name="taskRole"><option value="sales">المبيعات</option><option value="gm">الإدارة</option><option value="operations">العمليات</option><option value="marketing">التسويق</option><option value="finance">المالية</option></select></label>
        </details>}
        {runId&&activeScope==="budget_approval"&&<p>ستُحفظ الحزمة المحسوبة مع طلب التمويل.</p>}
        <button className="cc-btn" disabled={busy}>سجّل البند</button>
      </form>
    </Panel>}
    <Panel title="سجل الحوكمة وخريطة المساءلة">
      <div className="cc-grid2">
        <label>نوع البند<select value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">الكل</option>{raidKinds.map(k=><option key={k} value={k}>{raidLabels[k]}</option>)}</select></label>
        <label>العقدة<select value={node} onChange={e=>setNode(e.target.value)}><option value="">الكل</option>{data.nodes.map(n=><option key={n.id} value={n.id}>{n.title}</option>)}</select></label>
      </div>
      {!visible.length&&<p>لا توجد بنود ضمن العرض الحالي.</p>}
      {visible.map(item=>{
        const a=item.accountability;
        const source=data.sources.find(s=>s.itemId===item.id);
        const active=item.status==="open"||item.status==="submitted";
        return <article className="cc-panel scroll-mt-24" id={"raid-"+item.id} key={item.id}>
          <h3>{item.title}</h3><p>{raidLabels[item.kind]} · {nodeName(item.nodeId)} · {scopeLabels[item.scope]} · {statusLabels[item.status]}</p>
          <p>{item.detail}</p>
          {source?.caseId&&<Link href={"/cases/"+encodeURIComponent(String(source.caseId))}>افتح القضية المرتبطة</Link>}
          {source?.runId&&<FundingDetails snapshot={String(source.snapshot)} variant={source.variant}/>}<p>الموعد {item.due}{active&&item.due<data.today&&" · متأخر"}{item.amount!==null&&" · "+displayNumber.format(item.amount)+(item.currency==="USD"?" سنت أمريكي":" د.ع")}</p>
          <p>المالك A · {roleName(a.roleId)} · {sourceLabels[a.source as keyof typeof sourceLabels]}
            {a.delegationEnds&&" حتى ما قبل "+a.delegationEnds}{a.expired&&a.source!=="delegated"&&" · تفويض سابق منتهٍ"}
            {a.outsideCap&&" · خارج سقف التفويض"}{!a.userId&&" · بلا شاغل فعّال"}</p>
          <p>المنفذ R · {roleName(item.executorRole)}</p>
          {active&&item.financialConflict&&<p className="cc-feedback error">يتطابق حساب المالك والمنفذ في قرار مالي. يلزم فصل الأدوار أو استثناء موثّق.</p>}
          {data.participants.filter(p=>p.item_id===item.id).map(p=><div className="cc-panel" key={String(p.role_id)+p.kind}>
            <p>{p.kind==="C"?"استشارة":"تبليغ"} · {roleName(p.role_id)} · {p.reply?String(p.reply):p.notified_at?"أُبلغ":p.kind==="C"?"بانتظار الرد":"بانتظار القرار"}</p>
            {active&&p.kind==="C"&&!p.replied_at&&p.addressed_user===data.actorId&&<form className="cc-form" onSubmit={e=>void submit(e,"reply",{id:item.id,roleId:p.role_id})}>
              <label>رأي المستشار<textarea name="reason" required minLength={8} maxLength={1000}/></label>
              <button className="cc-btn" disabled={busy}>أرسل الرأي</button>
            </form>}
            {p.kind==="I"&&p.notified_at&&!p.seen_at&&p.addressed_user===data.actorId&&<form onSubmit={e=>void submit(e,"seen",{id:item.id,roleId:p.role_id})}>
              <button className="cc-btn" disabled={busy}>تم الاطلاع</button>
            </form>}
            {active&&(data.editable||a.userId===data.actorId)&&!p.replied_at&&!p.notified_at&&<form className="cc-form" onSubmit={e=>void submit(e,"withdraw",{id:item.id,roleId:p.role_id,kind:p.kind})}>
              <label>سبب سحب الطلب<input name="reason" required minLength={8} maxLength={1000}/></label>
              <button className="cc-btn cc-btn-secondary" disabled={busy}>اسحب الطلب المعلّق</button>
            </form>}
          </div>)}
          {active&&(data.editable||a.userId===data.actorId)&&<details><summary>الاستشارة والتبليغ</summary>
            <form className="cc-form" onSubmit={e=>void submit(e,"participant",{id:item.id})}>
              <label>نوع المشاركة<select name="kind"><option value="C">C · استشارة قبل القرار</option><option value="I">I · تبليغ بعد القرار</option></select></label>
              {roleSelect("roleId","الدور المشارك")}
              <button className="cc-btn" disabled={busy}>أضف المشارك</button>
            </form>
          </details>}
          {active&&item.status==="open"&&item.executorRole&&data.myRoles.includes(item.executorRole)&&<form className="cc-form" onSubmit={e=>void submit(e,"submit",{id:item.id})}>
            <label>مرجع التنفيذ أو طلب التمويل<input name="reason" minLength={8} maxLength={1000} required/></label>
            <button className="cc-btn" disabled={busy}>أرسل للإقرار</button>
          </form>}
          {active&&a.userId===data.actorId&&<form className="cc-form" onSubmit={e=>{
            const button=(e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement|null;
            void submit(e,"decide",{id:item.id,accepted:button?.value==="yes"});
          }}>
            <label>سبب القرار<input name="reason" minLength={8} maxLength={1000} required/></label>
            <div className="cc-actions"><button value="yes" className="cc-btn" disabled={busy||!!item.executorRole&&item.status!=="submitted"}>اعتمد</button>
              <button value="no" className="cc-btn cc-btn-secondary" disabled={busy}>ارفض</button></div>
          </form>}
          {active&&data.editable&&item.financialConflict&&<details><summary>استثناء فصل المهام</summary><form className="cc-form" onSubmit={e=>void submit(e,"exception",{id:item.id})}>
            <label>مبرر الاستثناء المالي<input name="reason" minLength={8} maxLength={1000} required/></label>
            <button className="cc-btn" disabled={busy}>وثّق الاستثناء</button>
          </form></details>}
        </article>;
      })}
    </Panel>
    <Panel title="سجل تدقيق الحوكمة">
      <ul>{data.log.map(entry=><li key={String(entry.seq)}><time>{String(entry.at)}</time> · {String(entry.action)} · {String(entry.actor)}
        <details><summary>التفاصيل</summary><pre className="overflow-x-auto" dir="ltr">{String(entry.payload)}</pre></details>
      </li>)}</ul>
    </Panel>
  </>;
}


export function RaidInbox(){
  const [rows,setRows]=useState<{id:string;title:string;kind:"C"|"I"}[]>([]);
  useEffect(()=>{
    const controller=new AbortController();
    const read=()=>void fetch(endpoint+"?inbox=1",{signal:controller.signal,cache:"no-store"})
      .then(async response=>{if(response.ok)setRows((await response.json()).rows);}).catch(()=>{});
    read();
    const poll=setInterval(read,45000);
    return ()=>{controller.abort();clearInterval(poll);};
  },[]);
  return rows.length?<Panel title="استشارات وإشعارات الحوكمة">
    <ul>{rows.map(row=><li key={row.id+row.kind}><Link href={"/raid#raid-"+row.id}>{row.kind==="C"?"استشارة تنتظر ردك":"قرار أُبلغت به"} · {row.title}</Link></li>)}</ul>
  </Panel>:null;
}
