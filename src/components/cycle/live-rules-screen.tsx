"use client";
import {useEffect,useState} from "react";
type Rule={id:string;title:string;threshold:number;max:number;days:number;unit:string;enabled:boolean;version:number};
type History={id:string;version:number;actor:string;at:string};
const useNotes:Record<string,string>={
 sales:"يقارن هبوط الوحدات بالنسبة إلى خط الأساس لكل يوم متتالٍ.",
 stock:"يتحقق من أيام الصلاحية ومن تجاوز كمية الدفعة للعتبة الواردة في الرصد.",
 cash:"يضيف هامش التجاوز فوق سقف الائتمان الوارد من المصدر.",
 coverage:"يضيف الأيام المحددة فوق حد الانقطاع الوارد من المصدر.",
 offer:"يقارن كلفة العرض بمساهمته قبل الكلفة مضافاً إليها العتبة.",
};
export function LiveRulesScreen(){
  const [rules,setRules]=useState<Rule[]>([]),[audit,setAudit]=useState<History[]>([]);
  const [message,setMessage]=useState(""),[saving,setSaving]=useState(false);
  async function load(){
    const r=await fetch("/api/rules"),data=await r.json();
    if(!r.ok)throw Error(data.error);
    return data as {rules:Rule[];audit:History[]};
  }
  const apply=(data:{rules:Rule[];audit:History[]})=>{setRules(data.rules);setAudit(data.audit);};
  useEffect(()=>{
    let live=true;
    load().then(data=>{if(live)apply(data);}).catch(e=>{if(live)setMessage(e instanceof Error?e.message:"تعذر تحميل القواعد.");});
    return ()=>{live=false;};
  },[]);
  async function save(rule:Rule){
    setSaving(true);setMessage("");
    try{
      const r=await fetch("/api/rules",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(rule)});
      const x=await r.json();if(!r.ok)throw Error(x.error);
      apply(await load());setMessage("حُفظت القاعدة. تُطبّق على الرصد التالي.");
    }catch(e){setMessage(e instanceof Error?e.message:"تعذر حفظ القاعدة.");}finally{setSaving(false);}
  }
  const edit=(id:string,change:Partial<Rule>)=>setRules(rules.map(r=>r.id===id?{...r,...change}:r));
  return <section className="space-y-3"><p>تحدد هذه القواعد متى ينشئ الاستيراد قضية. تبقى الحالات القديمة في السجل.</p>
    {rules.map(r=><form className="cc-panel cc-form" key={r.id} onSubmit={e=>{e.preventDefault();void save(r);}}>
      <h2>{r.title}</h2><p>{useNotes[r.id]}</p>
      <label><input type="checkbox" checked={r.enabled} disabled={saving} onChange={e=>edit(r.id,{enabled:e.target.checked})}/> تفعيل الاكتشاف</label>
      <label>العتبة ({r.unit})<input type="number" min="0" max={r.max} step="any" required value={r.threshold} onChange={e=>edit(r.id,{threshold:Number(e.target.value)})}/></label>
      {r.id==="sales"&&<label>الأيام المتتالية<input type="number" min="1" max="30" required value={r.days} onChange={e=>edit(r.id,{days:Number(e.target.value)})}/></label>}
      <button className="cc-btn" disabled={saving}>احفظ {r.title}</button>
    </form>)}
    <p role="status">{message}</p><details><summary>سجل تعديلات القواعد</summary>
      <ul>{audit.map(r=><li key={r.id+r.version}>{r.id} · إصدار {r.version} · {r.at} · {r.actor}</li>)}</ul></details>
  </section>;
}
