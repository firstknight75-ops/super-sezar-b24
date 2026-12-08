"use client";
import {useEffect,useState} from "react";
import {Panel} from "./ui";

type Row={branch:string;product:string;targetUnits:number|null;targetRevenue:number|null;
  budgetExpense:number|null;units:number|null;revenue:number|null;expense:number|null;
  targetSource:string|null;budgetSource:string|null};
type Results={month:string;months:string[];today:string;rows:Row[];suppliers:{code:string;lines:number;onTimeInFull:number;received:number;rejected:number}[];reconciliation:{
  invoiceLines:number;expenseLines:number;returnLines:number;returnUnits:number;returnRevenue:number;sourceUnits:number;sourceRevenue:number;sourceExpense:number;incomplete:number;
}};
const number=new Intl.NumberFormat("ar-IQ",{maximumFractionDigits:2});
function show(n:number|null){return n===null?"—":number.format(n);}
function metric(actual:number|null,plan:number|null){
  const gap=actual===null||plan===null?null:actual-plan;
  const percent=actual===null||!plan?null:actual/plan*100;
  return <><strong>{show(actual)} / {show(plan)}</strong><br/>
    {percent!==null&&<meter className="sezar-kpi-meter" min={0} max={100} value={Math.min(100,Math.max(0,percent))} aria-label="الفعلي مقارنة بالمخطط"/>}
    <small>النسبة {percent===null?"—":show(percent)+"٪"} · الفرق {show(gap)}</small></>;
}
export function PlanKpis(){
  const [month,setMonth]=useState(""),[data,setData]=useState<Results|null>(null),[error,setError]=useState("");
  const [filter,setFilter]=useState("");
  const ready=data!==null&&(!month||data.month===month);
  const rows=data?.rows.filter(row=>[row.branch,row.product].some(value=>value.toLowerCase().includes(filter.trim().toLowerCase())))??[];
  useEffect(()=>{
    const controller=new AbortController();
    fetch("/api/plan-kpis"+(month?"?month="+month:""),{signal:controller.signal}).then(async response=>{
      const body=await response.json();
      if(!response.ok)throw Error(body.error);
      if(!controller.signal.aborted)setData(body);
    }).catch(e=>{if(!controller.signal.aborted)setError(e.message);});
    return ()=>controller.abort();
  },[month]);
  return <Panel title="الفعلي مقابل الخطة الشهرية">
    {error&&<p role="alert">{error}</p>}
    {data?<><div className="sezar-kpi-filters"><label>شهر القياس <select value={month||data.month}
      onChange={e=>{setError("");setMonth(e.target.value);}}>
      {data.months.map(m=><option key={m}>{m}</option>)}
    </select></label><label>الفرع أو الصنف<input value={filter} onChange={event=>setFilter(event.target.value)} placeholder="ابحث بالرمز"/></label></div>
    {ready?<><p>الفعلي حتى {data.month===data.today.slice(0,7)?data.today:"آخر رصد ضمن الشهر"} مقابل هدف وميزانية الشهر بالكامل. الشرطة تعني غياب البيانات أو تعذّر قسمة النسبة.</p>
    <details className="cc-details"><summary>مطابقة المصادر للشهر</summary>
      <p>الفواتير والمرتجعات · {show(data.reconciliation.invoiceLines)} بند · {show(data.reconciliation.sourceUnits)} وحدة · {show(data.reconciliation.sourceRevenue)} د.ع</p>
      <p>المرتجعات · {show(data.reconciliation.returnLines)} بند · {show(data.reconciliation.returnUnits)} وحدة · {show(data.reconciliation.returnRevenue)} د.ع</p>
      <p>المصروفات · {show(data.reconciliation.expenseLines)} بند · {show(data.reconciliation.sourceExpense)} د.ع</p>
      <p>صفوف فرع وصنف ينقصها هدف أو ميزانية أو قراءة فعلية · {show(data.reconciliation.incomplete)}</p>
    </details>
    {data.suppliers.length>0&&<details className="cc-details"><summary>أداء الموردين من التسليمات المسجلة</summary>
      <p>تُحسب النسبة على بنود الاستلام خلال الشهر حسب تاريخ الوصول والكمية المقبولة. تُعرض البنود المستلمة فقط.</p>
      <ul>{data.suppliers.map(item=><li key={item.code}>{item.code} · في الموعد وبالكامل {show(item.onTimeInFull/item.lines*100)}٪
        {" "}من {show(item.lines)} بند · الوحدات المرفوضة {show(item.rejected)} من {show(item.received)}</li>)}</ul>
    </details>}
    {rows.length?<div className="sezar-scroll-table" tabIndex={0} role="region" aria-label="تفاصيل المؤشرات والخطة"><table className="sezar-table">
      <thead><tr><th>الفرع والصنف</th><th>كمية المبيعات</th><th>صافي المبيعات (د.ع)</th><th>المصروف (د.ع)</th><th>مراجع الخطة</th></tr></thead>
      <tbody>{rows.map(r=><tr key={JSON.stringify([r.branch,r.product])} className="border-b">
        <th className="p-2">{r.branch} · {r.product}</th>
        <td className="p-2">{metric(r.units,r.targetUnits)}</td>
        <td className="p-2">{metric(r.revenue,r.targetRevenue)}</td>
        <td className="p-2">{metric(r.expense,r.budgetExpense)}</td>
        <td className="p-2">الهدف {r.targetSource??"—"}<br/>الميزانية {r.budgetSource??"—"}</td>
      </tr>)}</tbody>
    </table></div>:<p>{data.rows.length?"لا توجد نتائج تطابق البحث.":"لا توجد أهداف أو ميزانيات أو حركات فعلية متاحة لهذا الشهر."}</p>}</>:!error&&<p role="status">جارٍ تحميل الشهر المحدّد…</p>}</>:!error&&<p>جارٍ تحميل مؤشرات القياس…</p>}
  </Panel>;
}
