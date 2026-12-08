"use client";

import {useEffect,useState} from "react";
import {DataBars} from "@/components/dcb/analytics";
import type {reliabilityReport} from "@/lib/cycle/reliability";
import {Kpi,Panel,n} from "./ui";

type Report=ReturnType<typeof reliabilityReport>;
export function DataReliability(){
  const [data,setData]=useState<Report>();
  const [error,setError]=useState("");
  const [selected,setSelected]=useState<string[]>([]);
  const [revision,setRevision]=useState(0);
  useEffect(()=>{
    const controller=new AbortController();
    fetch("/api/reliability",{cache:"no-store",signal:controller.signal})
      .then(async response=>{
        const body=await response.json();
        if(!response.ok)throw new Error(body.error??"تعذّر تحميل موثوقية البيانات.");
        setData(body);
      }).catch(error=>{if(!controller.signal.aborted)setError(error.message);});
    return ()=>controller.abort();
  },[revision]);
  if(error)return <Panel><p role="alert">{error}</p><button className="cc-btn" onClick={()=>{setError("");setRevision(revision+1);}}>أعد المحاولة</button></Panel>;
  if(!data)return <Panel><p role="status">جارٍ حساب تغطية البيانات…</p></Panel>;
  const sourceList=data.groups.flatMap(group=>group.sources);
  const gain=sourceList.filter(source=>selected.includes(source.id)).reduce((sum,source)=>sum+source.potential,0);
  return <div className="report-page">
    <div className="cc-kpis">
      <Kpi label="موثوقية البيانات الحالية" value={n(data.score)+"%"} note={"حتى "+data.today}/>
      <Kpi label="النسبة بعد الاستكمال المحدد" value={n(Math.min(100,data.score+gain))+"%"} tone="role"/>
      <Kpi label="أثر الاستكمال" value={"+"+n(gain)} note="نقطة مئوية"/>
    </div>
    <div className="cc-grid2 report-visuals">
      <DataBars title="تغطية مجالات البيانات الحالية" unit="%" source="السجلات المقبولة في مركز استيراد البيانات"
        rows={data.groups.map(group=>({id:group.id,label:group.name,value:Number(group.level.toFixed(1)),target:100,
          tone:group.level>=90?"success":group.level>=70?"watch":"risk"}))}/>
      <Panel title="قواعد حساب الموثوقية">
        <ol className="report-rules">
          <li>تُحسب السجلات المقبولة ذات مرجع المصدر. {data.scoped?"النطاق هو مدن حسابك، وتُستبعد السجلات التي لا يُمكن تحديد مدينتها.":"النطاق هو بيانات الشركة المسجلة."}</li>
          <li>المصدر بلا سجلات يأخذ 0%، والمصدر الذي توجد له سجلات قديمة أو غير مؤرخة يأخذ 50%، والمصدر المحدث يأخذ 100%. يكفي وجود مرجع للمصادر الأساسية والسعات.</li>
          <li>الحد الزمني 30 يومًا للمصادر التشغيلية و62 يومًا للأهداف والميزانية الشهرية. توزّع درجة المجال بالتساوي على مصادره، ثم تُضرب في وزنه.</li>
          <li>تقيس النسبة التغطية والحداثة. تحاكي الإضافة أدناه استكمال المصادر المحددة إلى 100%، ويُحسب الواقع من جديد عند تسجيل البيانات.</li>
        </ol>
      </Panel>
    </div>
    <Panel title="محاكاة البيانات المطلوب إضافتها">
      <div className="sezar-scroll-table" tabIndex={0} role="region" aria-label="مصادر موثوقية البيانات">
        <table className="sezar-table report-table">
          <thead><tr><th scope="col">المجال ووزنه</th><th scope="col">مصدر البيانات</th><th scope="col">السجلات</th><th scope="col">أحدث تاريخ</th><th scope="col">التغطية</th><th scope="col">محاكاة الاستكمال</th></tr></thead>
          <tbody>{data.groups.flatMap(group=>group.sources.map((source,index)=><tr key={source.id}>
            <td>{index===0?group.name+" · "+group.weight+"%":""}</td>
            <th scope="row">{source.name}</th><td>{n(source.records)}</td><td>{source.maxAge===null?"مصدر أساسي":source.latest??"—"}</td>
            <td>{n(source.level)}%</td><td>{source.potential>0?<label className="report-source-toggle">
              <input type="checkbox" aria-label={"استكمل "+source.name} checked={selected.includes(source.id)}
                onChange={event=>setSelected(previous=>event.target.checked?[...previous,source.id]:previous.filter(id=>id!==source.id))}/>
              +{n(source.potential)} نقطة
            </label>:"مكتمل"}</td>
          </tr>))}</tbody>
        </table>
      </div>
    </Panel>
  </div>;
}
