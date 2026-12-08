"use client";

import Link from "next/link";
import {useState,type FormEvent} from "react";
import {allowed} from "@/lib/access/policy";
import {offerNet,stages,type Case} from "@/lib/cycle/domain";
import {useDcb} from "@/lib/dcb/store";
import {Badge,Panel,money,n,type Send} from "./ui";

const assumptions=[
  ["increasedUnits","الوحدات الإضافية المتوقعة",1],
  ["contributionUnit","مساهمة الوحدة قبل كلفة العرض (د.ع)",0],
  ["directCost","كلفة التنفيذ والهدايا (د.ع)",0],
  ["discountCost","كلفة الخصم (د.ع)",0],
  ["duration","مدة العرض والقياس (بالأيام)",1],
] as const;
const empty={increasedUnits:"",contributionUnit:"",directCost:"",discountCost:"",duration:"14"};

function ProposalForm({send,busy,cities}:{send:Send;busy:boolean;cities:string[]}){
  const [values,setValues]=useState(empty);
  const [alternatives,setAlternatives]=useState<Array<{id:string;title:string;net:number;payload:Record<string,unknown>}>>([]);
  const units=Number(values.increasedUnits),unit=Number(values.contributionUnit);
  const cost=Number(values.directCost)+Number(values.discountCost);
  const hasEstimate=assumptions.slice(0,4).every(([key])=>values[key]!=="");
  function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    const payload={action:"offer-propose",...Object.fromEntries(new FormData(event.currentTarget)),
      ...Object.fromEntries(assumptions.map(([key])=>[key,Number(values[key])]))};
    if((event.nativeEvent as SubmitEvent).submitter?.getAttribute("value")==="compare"){
      setAlternatives(previous=>[...previous,{id:crypto.randomUUID(),title:String(Reflect.get(payload,"title")),net:units*unit-cost,payload}]);
      return;
    }
    void send(payload);
  }
  return <Panel title="خطّط لعرض وارفع المقترح">
    <form className="cc-form" onSubmit={submit}>
      <div className="cc-grid2">
        <label>نوع المقترح<select name="kind"><option value="offer">عرض تجاري</option><option value="pricing">تعديل تسعير</option></select></label>
        <label>عنوان المقترح<input name="title" maxLength={90} required/></label>
        <label>الصنف<input name="product" maxLength={90} required/></label>
        <label>المدينة{cities.length?<select name="city" required>{cities.map(city=><option key={city}>{city}</option>)}</select>:
          <input name="city" maxLength={90} required/>}</label>
        <label>المنطقة أو الفرع<input name="zone" maxLength={90} required/></label>
        <label>قناة البيع<input name="channel" maxLength={90} required/></label>
        <label>الخطة ومبرر الاختيار<input name="plan" minLength={8} maxLength={250} required/></label>
      </div>
      <div className="cc-grid2">{assumptions.map(([key,label,min])=><label key={key}>{label}
        <input type="number" name={key} min={min} max={key==="duration"?90:key==="increasedUnits"?1e7:1e12} step="1"
          value={values[key]} onChange={event=>setValues({...values,[key]:event.target.value})} required/>
      </label>)}</div>
      {hasEstimate&&<p role="status">الكلفة المقدّرة {money(cost)} · صافي المساهمة المتوقعة {money(units*unit-cost)}</p>}
      <div className="cc-actions">
        <button className="cc-btn" type="submit" disabled={busy}>ارفع المقترح للمراجعة</button>
        <button className="cc-btn cc-btn-secondary" type="submit" value="compare" disabled={busy}>أضف البديل للمقارنة</button>
      </div>
    </form>
    {alternatives.length>0&&<div className="cc-offer-proposals">
      <h3>بدائل المقارنة في هذه الجلسة</h3>
      {[...alternatives].sort((a,b)=>b.net-a.net).map(item=><div key={item.id} className="desk-row">
        <span>{item.title} · صافي المساهمة {money(item.net)}</span>
        <button className="cc-btn cc-btn-secondary" type="button" disabled={busy} onClick={()=>void send(item.payload)}>ارفع هذا البديل</button>
      </div>)}
    </div>}
  </Panel>;
}

export function Offers({cases,send,busy,detail=false,status,error}:{cases:Case[];send:Send;busy:boolean;detail?:boolean;status?:string;error?:string}){
  const actor=useDcb(store=>store.account);
  if(!actor||!["gm","finance","commercial"].includes(actor.role)||!allowed(actor,"pricing"))
    return <Panel>العروض التجارية غير متاحة لهذا الحساب.</Panel>;
  const finance=actor.role==="finance",commercial=actor.role==="commercial";
  const proposals=cases.filter(record=>record.offer&&
    (detail||record.stage==="proposed"||commercial)).sort((a,b)=>offerNet(b.offer!)-offerNet(a.offer!));
  return <>
    {!detail&&commercial&&<>
      {allowed(actor,"core")&&(!actor.licenseFeatures||actor.licenseFeatures.includes("laboratory"))&&
        <div className="cc-actions"><Link href="/mind-lab?operation=pricing" className="cc-btn cc-btn-secondary">احسب حساسية السعر</Link></div>}
      <ProposalForm send={send} busy={busy} cities={actor.cities??[]}/>
    </>}
    {error&&<p className="cc-feedback error" role="alert">{error}</p>}
    {status&&<p className="cc-feedback" role="status">{status}</p>}
    <Panel title={commercial?"المقترحات حسب صافي المساهمة المتوقعة":"المقترحات بانتظار القرار"}>
      {!proposals.length&&<p>لا توجد مقترحات ضمن نطاق حسابك.</p>}
      <div className="cc-offer-proposals">
        {proposals.map(record=>{
          const offer=record.offer!,cost=offer.directCost+offer.discountCost,net=offerNet(offer);
          const review=record.log.findLast(entry=>entry.action==="رأي المالية");
          return <article className="cc-offer-proposal" key={record.id}>
            <div className="cc-offer-top"><h3>{record.title}</h3><Badge>{stages[record.stage]}</Badge></div>
            {record.log[0]?.action==="رفع مقترح تسعير"&&<small>مقترح تسعير</small>}
            {!finance&&<p>{record.city} · {offer.channel} · {record.product}</p>}
            <div className="cc-evidence-trio">
              {!finance&&<div><span>الوحدات الإضافية المتوقعة</span><strong>{n(offer.increasedUnits)}</strong></div>}
              <div><span>كلفة العرض</span><strong>{money(cost)}</strong></div>
              <div><span>صافي المساهمة المتوقعة</span><strong>{money(net)}</strong></div>
            </div>
            {finance?<p>التنفيذ والهدايا {money(offer.directCost)} · الخصم {money(offer.discountCost)} · مساهمة ما قبل الكلفة {money(net+cost)}</p>:
              <p>{record.plan}</p>}
            {review&&<p>رأي المالية · {review.note}</p>}
            {record.stage==="proposed"&&allowed(actor,"approvals")&&finance&&
              <form className="cc-form" key={record.version} onSubmit={event=>{
                event.preventDefault();const values=new FormData(event.currentTarget);
                void send({id:record.id,version:record.version,action:"finance-review",note:values.get("note"),recommendation:values.get("recommendation")});
              }}>
                <div className="cc-grid2">
                  <label>نتيجة المراجعة<select name="recommendation"><option value="approve">موافقة مالية</option><option value="revise">إعادة للمراجعة</option></select></label>
                  <label>الملاحظات المالية<input name="note" required maxLength={200}/></label>
                </div>
                <div><button className="cc-btn" disabled={busy}>احفظ الرأي المالي للمالك</button></div>
              </form>}
            {record.stage==="proposed"&&allowed(actor,"approvals")&&actor.role==="gm"&&
              <form className="cc-form" onSubmit={event=>{
                event.preventDefault();const values=new FormData(event.currentTarget);
                void send({id:record.id,version:record.version,action:values.get("decision"),note:values.get("note")});
              }}>
                <div className="cc-grid2">
                  <label>القرار<select name="decision"><option value="approve">اعتماد العرض</option><option value="request-opinion">طلب رأي المالية</option><option value="reject">رفض العرض</option></select></label>
                  <label>ملاحظات القرار<input name="note" maxLength={250} placeholder="أضف مبرر الرفض أو سؤال المالية عند الحاجة"/></label>
                </div>
                <div><button className="cc-btn" disabled={busy}>سجّل القرار</button></div>
              </form>}
            {commercial&&record.stage!=="proposed"&&<Link href={"/cases/"+encodeURIComponent(record.id)}>راجع سجل العرض</Link>}
          </article>;
        })}
      </div>
    </Panel>
  </>;
}
