"use client";

import { useRouter } from "next/navigation";
import { ContributionWaterfall } from "./contribution-waterfall";
import { DataBars,ImpactTrend } from "@/components/dcb/analytics";
import { useState, type FormEvent, type ReactNode } from "react";
import { ArrowUpLeft, ChevronLeft, Clock3, ScrollText, Check } from "lucide-react";
import {caseLabForecast,schedule,finalWindow, age, compareCases, daysFrom, displayOutcome, loss, measurementValue, netLoss, roles, stages, topics, urgent, type Case, type Role } from "@/lib/cycle/domain";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";
import { StatusBadge } from "@/components/ui/status-badge";

export const arabic=new Intl.NumberFormat("ar-IQ-u-nu-latn",{maximumFractionDigits:1});
export const n=(value:number)=>arabic.format(value);
const amounts=new Intl.NumberFormat("ar-IQ-u-nu-latn",{maximumFractionDigits:6});
export const money=(value:number)=>{
  const a=Math.abs(value);
  return (value<0?"−":"")+ (a>=1e6?amounts.format(a/1e6)+" مليون د.ع":n(a)+" د.ع");
};
export const dateText=(value:string)=>new Intl.DateTimeFormat("ar-IQ-u-nu-latn",{month:"short",day:"numeric",timeZone:"Asia/Baghdad"}).format(new Date(value.length===10?value+"T12:00:00Z":value));
export type Send=(input:Record<string,unknown>)=>Promise<void>;
export function Button({children,action,secondary=false,disabled=false}:{
  children:ReactNode;action?:()=>void;secondary?:boolean;disabled?:boolean;
}) {return <button type={action?"button":"submit"} onClick={action} disabled={disabled} className={secondary?"cc-btn cc-btn-secondary":"cc-btn"}>{children}</button>;}
export function Header({title,summary,children}:{title:string;summary:string;children?:ReactNode}) {
  return <header className="cc-pagehead"><div><h2>{title}</h2><p>{summary}</p></div>{children}</header>;
}
export function Panel({title,children,tail}:{title?:string;children:ReactNode;tail?:ReactNode}) {
  return <section className="cc-panel cc-panel-card">{title&&<header className="cc-panel-head"><h2>{title}</h2>{tail}</header>}<div className="cc-panel-body">{children}</div></section>;
}
// نسخة شاشة القضية من Panel على مكوّن Card. Panel الأصلي يبقى لبقية الشاشات.
// لا tail: المواضع الأربعة لا تستخدمه، وإسقاطه يُزيل فرعًا وشرطًا. الحشوات وحدّ الفصل
// تعيد مقاييس cc-panel-card حرفيًا (رأس 13/18، جسم 14/18/16) فيبقى الاستبدال بلا أثر بصري.
function CasePanel({title,children}:{title:string;children:ReactNode}) {
  return <Card variant="default" className="gap-0 py-0">
    <CardHeader className="border-b-[1px] border-[var(--line-2)] px-[18px] py-[13px]"><CardTitle>{title}</CardTitle></CardHeader>
    <CardBody className="px-[18px] pt-[14px] pb-4">{children}</CardBody>
  </Card>;
}
export function Kpi({label,value,note,tone="neutral",icon}:{label:string;value:ReactNode;note?:string;tone?:"neutral"|"danger"|"warn"|"ok"|"role";icon?:ReactNode}) {
  return <div className={"cc-kpi tone-"+tone}><span>{icon}{label}</span><strong>{value}</strong>{note&&<small>{note}</small>}</div>;
}
export function Badge({children,tone="neutral"}:{children:ReactNode;tone?:"neutral"|"red"|"amber"|"green"|"role"}) {
  return <span className={"cc-badge cc-"+tone}>{children}</span>;
}
export function useOpenCase() {
  const router=useRouter();
  return (id:string)=>router.push("/cases/"+encodeURIComponent(id));
}
export function CaseList({items,today,limit=items.length}:{items:Case[];today:string;limit?:number}) {
  const openCase=useOpenCase();
  return items.length?<ul className="cc-list">{items.slice(0,limit).map(c=><li key={c.id}>
    <button type="button" className="cc-case-row" onClick={()=>openCase(c.id)}>
      <span className={"cc-dot "+(urgent(c,today)?"danger":c.severity==="amber"?"watch":"ok")} aria-hidden="true"/>
      <span className="cc-row-main"><b>{c.title}</b><small>{c.city} · {stages[c.stage]} · {n(age(c,today))} يوم</small></span>
      <span className="cc-row-num">{c.topic==="offer"?money(c.expected):money(loss(c))}<small>{c.topic==="offer"?"الأثر المتوقع":"فجوة اليوم"}</small></span>
      <ChevronLeft size={17} aria-hidden="true"/>
    </button>
  </li>)}</ul>:<p className="cc-muted cc-pad">لا توجد قضايا ضمن هذا الاختيار.</p>;
}

const stageIndex={proposed:0,approved:1,assigned:2,impact:3,closed:4,rejected:-1};
const phaseNames=["التشخيص","القرار","التكليف والتنفيذ","قياس الأثر","التعلّم"];
type CasePermissions = { decide: boolean; tasks: boolean; stop: boolean };
function ActionForm({c,role,today,send,busy,permissions}:{c:Case;role:Role|"observer";today:string;send:Send;busy:boolean;permissions:CasePermissions}) {
  const [decision,setDecision]=useState("approve");
  const own=c.tasks.find(task=>task.role===role);
  const last=c.measures.at(-1);
  const windows=schedule(c).filter(offset=>c.measurementStart&&daysFrom(c.measurementStart,offset)<=today&&offset>(last?.offset||0));
  const edit=permissions.decide&&role==="gm"&&c.stage==="proposed";
  const assign=permissions.decide&&role==="gm"&&(c.stage==="approved"||c.stage==="assigned");
  const record=permissions.tasks&&c.stage==="assigned"&&own&&!own.proof;
  const measure=permissions.tasks&&role==="gm"&&c.stage==="impact"&&windows.length>0;
  const retry=permissions.tasks&&role==="gm"&&c.stage==="impact"&&last?.offset===finalWindow(c);
  const allowStop=permissions.stop&&role==="gm"&&c.topic==="offer"&&["assigned","impact"].includes(c.stage);
  function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault();
    const values=new FormData(e.currentTarget);
    const stop=(e.nativeEvent as SubmitEvent).submitter?.getAttribute("data-action")==="stop";
    const action=stop?"stop":edit?decision:assign?"assign":record?"proof":measure?"measure":retry?"retry":"";
    void send({id:c.id,version:c.version,action,note:String(values.get("note")||""),
      source:String(values.get("source")||""),runId:String(values.get("runId")||""),approvedBudget:Number(values.get("approvedBudget")),approvedTarget:Number(values.get("approvedTarget")),actual:Number(values.get("actual")),offset:Number(values.get("offset")),
      tasks:assign?c.tasks.map(t=>({role:t.role,owner:values.get("owner-"+t.role),due:values.get("due-"+t.role)})):undefined});
  }
  if(!edit&&!assign&&!record&&!measure&&!retry&&!allowStop)return <p className="cc-muted">
    {c.stage==="impact"?"القضية بانتظار نافذة قياس لاحقة أو مراجعة الإدارة.":c.stage==="closed"?"حُفظ الإجراء والنتيجة في ذاكرة القرارات.":c.stage==="rejected"?"حُفظ مبرر الرفض أو الإيقاف.":"راجع بطاقة المسؤول والموعد، والإجراء الحالي متاح لمنظوره المختص."}
  </p>;
  return <form className="cc-form" onSubmit={submit} key={c.version}>
    {edit&&<label>الإجراء<select value={decision} onChange={e=>setDecision(e.target.value)}><option value="approve">اعتمد الخطة</option><option value="request-opinion">اطلب رأي المالية</option><option value="change">غيّر الخطة</option><option value="reject">ارفض الخطة</option></select></label>}
    {edit&&decision==="approve"&&c.runs?.some(r=>r.sameCaseVersion)&&<><label>نتيجة المختبر المعتمدة<select name="runId" required>
      <option value="">اختر التشغيل</option>{c.runs.filter(r=>r.sameCaseVersion).map(r=><option value={r.id} key={r.id}>{r.alternativeName??r.operation} · {r.created} · {r.id.slice(0,8)}{r.staleReason ? " · "+(r.staleReason==="legacy-origin-unknown"?"المنشأ غير موثق":"تغيّر المصدر") : ""}</option>)}</select></label><label>الميزانية المعتمدة (د.ع)<input type="number" name="approvedBudget" min="0" defaultValue={c.budget} required/></label><label>هدف الأثر المعتمد (د.ع)<input type="number" name="approvedTarget" min="1" defaultValue={c.expected} required/></label></>}
    {((edit&&decision!=="approve")||retry||allowStop)&&<label>{retry?"خطة التصحيح":edit&&decision==="change"?"وصف الخطة المعدلة":"مبرر القرار"}<textarea name="note" maxLength={250} required={!allowStop||retry}/></label>}
    {assign&&<div className="cc-grid2">{c.tasks.map(t=><fieldset key={t.role}>
      <legend>{roles[t.role].label}</legend><label>{"اسم دخول الحساب المكلّف"}<input name={"owner-"+t.role} defaultValue={t.owner} required maxLength={90}/></label>
      <label>الموعد<input type="date" name={"due-"+t.role} min={today} max={daysFrom(today,90)} defaultValue={t.due<today?today:t.due} required/></label>
    </fieldset>)}</div>}
    {record&&<label>مرجع تنفيذ مهمتك<input name="source" required maxLength={250} placeholder="رقم فاتورة أو حركة أو سجل زيارة"/></label>}
    {measure&&<div className="cc-grid2">
      <label>نافذة القياس<select name="offset">{windows.map(w=><option key={w} value={w}>بعد {n(w)} أيام</option>)}</select></label>
      <label>{c.approval?.operation==="case_lab"?"صافي الأثر الإضافي مقارنة بالاستمرار (د.ع)":c.measureKind==="daily-sales"?"المبيعات اليومية المثبتة (د.ع)":"المساهمة المستعادة قبل كلفة التدخل (د.ع)"}<input name="actual" type="number" min={c.approval?.operation==="case_lab"?-10000000000000:0} max="10000000000000" required/></label>
      <label>مرجع دليل القياس المستقل<input name="source" maxLength={250} required/></label>
    </div>}
    {(edit||assign||record||measure||retry)&&<Button disabled={busy}>
      {edit?decision==="approve"?"اعتمد الخطة":decision==="change"?"احفظ الخطة المعدلة":decision==="request-opinion"?"أرسل سؤال المالك":"سجّل الرفض":assign?c.stage==="assigned"?"أعد تكليف الفريق":"كلّف الفريق":record?"سجّل دليل التنفيذ":measure?"سجّل قياس الأثر":"اعتمد دورة تصحيح"}
    </Button>}
    {allowStop&&<button type="submit" data-action="stop" formNoValidate className="cc-btn cc-btn-secondary" disabled={busy}>أوقف العرض مع مبرر</button>}
  </form>;
}

function LabImpact({c}:{c:Case}){
  const frozen=caseLabForecast(c.approval);
  if(!frozen)return null;
  const latest=c.labFollowup;
  const final=c.measures.find(row=>row.offset===frozen.days);
  const interim=!final&&c.measures.at(-1);
  const bridge=c.approval?.result?.contributionBridge;
  return <CasePanel title="التوقع والهدف المعتمد والأثر المقاس">
    <p>{frozen.name} · نافذة {n(frozen.days)} أيام من اكتمال التنفيذ</p>
    <dl className="cc-grid2">
      <div><dt>التوقع وقت الاعتماد</dt><dd>{money(frozen.impact)} · {frozen.reference}</dd></div>
      <div><dt>أحدث توقع محفوظ</dt><dd>{latest?money(latest.impact)+" · "+latest.reference:"لا يوجد تحديث محفوظ"}</dd></div>
      <div><dt>الهدف المالي المجمّد</dt><dd>{money(c.approval?.expected??c.expected)}</dd></div>
      <div><dt>الأثر في النافذة النهائية</dt><dd>{final?money(measurementValue(c,final.actual)):"بانتظار القياس النهائي"}</dd></div>
    </dl>
    {frozen.sales!==undefined&&<p>المبيعات المتوقعة وقت الاعتماد: {n(frozen.sales)} وحدة{latest?.sales!==undefined?" · أحدث توقع: "+n(latest.sales)+" وحدة":""}.</p>}
    {latest&&<p>{latest.at?dateText(latest.at)+" · ":""}نطاق الأثر {money(latest.low)} إلى {money(latest.high)}.
      {latest.blockers.length>0?" يحمل التحديث قيود تنفيذ.":""} {latest.sourceFingerprint!==frozen.sourceFingerprint?"مدخلات التوقع تختلف عن اللقطة المعتمدة.":""} يبقى الهدف المعتمد ثابتًا.</p>}
    {interim&&<p>قياس مرحلي في اليوم {n(interim.offset)} · {money(measurementValue(c,interim.actual))} · {interim.source}</p>}
    {final&&<p>مرجع القياس {final.source}{final.evidencePeriod?.status==="documented"?
      " · "+final.evidencePeriod.start+" / "+final.evidencePeriod.end:" · الفترة غير موثقة"}. الفرق عن الهدف {money(measurementValue(c,final.actual)-(c.approval?.expected??c.expected))}.</p>}
    {bridge&&<ContributionWaterfall bridge={bridge}/>}
  </CasePanel>;
}

export function CaseView({c,role,today,send,busy,openModel,permissions,toolbar,forms,demoExempt}:{c:Case;role:Role|"observer";today:string;send:Send;busy:boolean;openModel?:()=>void;permissions:CasePermissions;toolbar?:ReactNode;forms?:ReactNode;demoExempt?:boolean}) {
 const delta=netLoss(c);
 const last=displayOutcome(c);
 const sorted=[...c.proofs].sort((a,b)=>b.effect-a.effect);
 return <>
   <Header title={c.title} summary={c.city+" · "+c.zone+" · "+c.product}><div className="cc-case-meta"><StatusBadge kind="stage" value={c.topic}/><Badge tone={c.severity==="red"?"red":c.severity==="amber"?"amber":"green"}>{c.severity==="red"?"خطر":c.severity==="amber"?"متابعة":"مستقر"}</Badge><StatusBadge kind="stage" value={c.stage} label={stages[c.stage]} className={urgent(c,today)?"border-[var(--danger-border)]! bg-[var(--danger-bg)]! text-[var(--danger)]!":undefined}/></div></Header>
   {toolbar}
   <section className="cc-hero cc-case-hero">
     <div className="cc-hero-copy"><span className="cc-hero-line">{c.id} · {dateText(c.opened)} · {topics[c.topic]}</span>
       <h2>{c.topic==="offer"?money(c.expected)+" مساهمة متوقعة":money(loss(c))+" فجوة الفترة"}</h2>
       <p>{c.topic==="offer"?"الأثر المتوقع بعد كلفة العرض.":c.legacy?`الكلفة التراكمية في سجل العرض ${money(c.legacy.reportedCost)}. الخطر وفق سجل العرض خلال أسبوع ${money(c.legacy.reportedWeekCost)}. أساس المبيعات اليومية ${money(c.baseline)}، والهدف ${money(c.expected)}.`:c.topic==="sales"?`فجوة المساهمة ${money(delta)}. ${c.periodDays?`فترة الرصد ${c.periodDays} أيام.`:"فترة الرصد غير محددة."}`:"قيمة الفجوة مقارنة بمرجع المجال. التفاصيل ودليلها أدناه."}</p>
     </div>
     <div className="cc-hero-decision"><h3>القرار التالي</h3><p>{c.plan}</p>{demoExempt&&<Alert tone="demo" title="وضع العرض">فصل الإثبات معطّل بواسطة إعداد <code>demo.exemptProofSeparation</code>. لن تُقبل هذه البيئة للإنتاج.</Alert>}<ActionForm c={c} role={role} today={today} send={send} busy={busy} permissions={permissions}/></div>
   </section>
   {forms}
   <ol className="cc-steps">{phaseNames.map((phase,i)=><li key={phase} className={i===stageIndex[c.stage]?"active":i<stageIndex[c.stage]?"done":""}>
     <span>{i<stageIndex[c.stage]?<Check size={13}/>:n(i+1)}</span>{phase}</li>)}</ol>
   <div className="cc-grid2">
     <CasePanel title="أين وقع الأثر؟"><ol className="cc-proofs">{sorted.slice(0,3).map(p=><li key={p.source}><div><b>{p.label}</b><p>{p.metric} · {p.source}</p></div>
       <span>{p.effect?money(p.effect):"أثر غير مقدّر"}<small>{p.basis==="indicator"?"أثر محتمل":"سجل مرجعي"}</small></span></li>)}</ol>
       {c.id==="D-BAS-01"&&<p className="cc-muted cc-pad">بقي {money(loss(c)-sorted.reduce((a,b)=>a+b.effect,0))} من الفجوة بلا تفسير في هذا السيناريو.</p>}
     </CasePanel>
     <CasePanel title={"المتابعة بعد "+schedule(c).join(" / ")+" أيام"}><ul className="cc-proofs">{schedule(c).map(w=>{
       const row=c.measures.find(m=>m.offset===w);
       return <li key={w}><span>اليوم {n(w)}</span><span>{row?money(measurementValue(c,row.actual)):c.measurementStart?dateText(daysFrom(c.measurementStart,w)):"بعد التنفيذ"}<small>{row?.source||(c.measureKind==="daily-sales"?"المبيعات اليومية":"الأثر الصافي")}{row?.evidencePeriod?.status==="documented" ? " · "+row.evidencePeriod.start+" / "+row.evidencePeriod.end : row ? " · الفترة غير موثقة" : ""}</small></span></li>;
     })}</ul><p className="cc-muted cc-pad">{last===undefined?"يبقى الملف مفتوحاً بعد تسجيل الإجراء.":`آخر قياس ${money(last)} · المستهدف ${money(c.expected)}`}</p></CasePanel>
   </div>
   {c.metrics?.length?<DataBars title="مسار الرصد الفعلي" unit={c.topic==="sales"?"وحدة":c.topic==="cash"||c.topic==="offer"?"د.ع":"يوم"} source="السلسلة المؤرخة من بيانات المصدر" rows={c.metrics.slice(-14).map(row=>({id:row.date,label:row.date+" · "+row.source,value:row.value}))}/>:null}
   <LabImpact c={c}/>
   <ImpactTrend title={c.measureKind==="daily-sales"?"المبيعات اليومية مقابل هدف الاستعادة":"الأثر الصافي مقابل المستهدف"}
     target={c.expected} values={schedule(c).map(window=>{
       const row=c.measures.find(item=>item.offset===window);
       return {window,actual:row?measurementValue(c,row.actual):null};
     })}/>
   <CasePanel title="فريق تنفيذ القضية"><div className="cc-layers">{c.tasks.map(t=><article className={role===t.role?"selected":""} key={t.role}>
     <Badge tone={t.proof?"green":"neutral"}>{roles[t.role].label}{role===t.role?" · منظورك":""}</Badge><h3>{t.owner}</h3><p>{t.action}</p>
     <small><Clock3 size={13}/>{dateText(t.due)}{t.proof?" · "+t.proof:""}</small>
   </article>)}</div></CasePanel>
   <details className="cc-details"><summary><ScrollText size={16}/> خط الأساس والبديل وسجل القرار</summary><p>الأساس {money(c.baseline)} · الفعلي {money(c.actual)} · فجوة الإيراد {n(c.baseline?(c.baseline-c.actual)*100/c.baseline:0)}٪</p>
     <p>الكلفة {money(c.budget)} · {c.measureKind==="daily-sales"?"المبيعات اليومية المستهدفة":"الأثر الصافي المستهدف"} {money(c.expected)} · {n(c.duration)} أيام</p><p>{c.alternative}</p>
     {c.approval&&<details><summary>لقطة القرار المعتمد</summary><p>{c.approval.operation} · {c.approval.reference} · {c.approval.runId}</p>
       <p>{c.approval.plan}</p>
       <p>{c.approval.approvedAt} · {c.approval.approvalBasis}</p>
       {c.approval.provenance?<dl>
         <dt>منشأ المدخلات</dt><dd>{c.approval.provenance.origin==="manual"?"يدوي":c.approval.provenance.origin==="registered-source"?"مصدر مسجّل":"مشتق من الرصد"}</dd>
         <dt>نسخة المصدر والمحرك والعقد</dt><dd>{c.approval.provenance.sourceRevision??"—"} · {c.approval.provenance.engine} · {c.approval.provenance.contract}</dd>
         <dt>وحدة الطلب والفترة</dt><dd>{c.approval.provenance.quantityUnit==="unverified"?"الوحدة غير مثبتة":c.approval.provenance.quantityUnit==="item-unit"?"وحدة صنف":"—"} · {c.approval.provenance.period ? c.approval.provenance.period.start+" / "+c.approval.provenance.period.end : "الفترة غير مسجلة"}</dd>
         <dt>مشغّل الحساب</dt><dd>{c.approval.provenance.actorId} · {c.approval.provenance.accountRole} · {c.approval.provenance.permission}</dd>
         <dt>مرجع طلب الحساب</dt><dd>{c.approval.provenance.requestId}</dd>
         <dt>بصمة المدخلات</dt><dd className="break-all">{c.approval.provenance.inputFingerprint}</dd>
       </dl>:<p>منشأ الحساب غير مسجل لهذه اللقطة.</p>}
       {c.approval.approvalAudit!==undefined&&<details><summary>تفويض الاعتماد</summary><pre dir="ltr">{JSON.stringify(c.approval.approvalAudit,null,2)}</pre></details>}
       {c.approval.input!==undefined&&<details><summary>المدخلات المحفوظة</summary><pre dir="ltr" className="max-h-64 overflow-auto">{JSON.stringify(c.approval.input,null,2)}</pre></details>}{c.approval.result&&<pre dir="ltr" className="max-h-64 overflow-auto">{JSON.stringify(c.approval.result,null,2)}</pre>}</details>}
     {!!c.correctionHistory?.length&&<details><summary>قياسات الدورات السابقة</summary>{c.correctionHistory.map(cycle=><section key={cycle.version}>
       {cycle.measures.map(m=><p key={m.offset}>{m.offset} أيام · {money(m.actual)} · {m.source}</p>)}</section>)}</details>}
     {c.log.length>0&&<ol className="cc-timeline" aria-label="سجل القرار">{c.log.map((e,i)=><li key={i}><i aria-hidden="true"/><div><b>{e.action}</b><small>{e.actor} · {dateText(e.at)}</small>{e.note&&<p>{e.note}</p>}</div></li>)}</ol>}
     {openModel && <button type="button" className="cc-text-action" onClick={openModel}>افتح مختبر العقل الحسابي <ArrowUpLeft size={14}/></button>}
   </details>
 </>;
}
export const ranking=(cases:Case[])=>[...cases].sort(compareCases);
