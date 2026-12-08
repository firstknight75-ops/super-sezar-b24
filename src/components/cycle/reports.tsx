"use client";

import Link from "next/link";
import {useState} from "react";
import {useRouter} from "next/navigation";
import {DataBars} from "@/components/dcb/analytics";
import {commercialHandoff,dailyContributionGap,loss,stages,terminal,topics,type Case} from "@/lib/cycle/domain";
import {countryGeo,cycleCityProvince,DEFAULT_COUNTRY} from "@/lib/geo/registry";
import {GeoCanvas} from "./geo-map";
import {Badge,Kpi,Panel,money,n} from "./ui";

const route=(record:Case)=>"/cases/"+encodeURIComponent(record.id);
const handoffLabel=(record:Case)=>commercialHandoff(record)?"مرفوع للإدارة":"لم يُرفع";
const horizon=7;

export function ReportMap({title,rows,city,onCity,unit}:{title:string;rows:{city:string;value:number}[];
  city:string;onCity:(city:string)=>void;unit:string}){
  const country=countryGeo(DEFAULT_COUNTRY);
  const groups=new Map<string,{name:string;value:number}>();
  for(const row of rows){
    const code=cycleCityProvince(row.city,DEFAULT_COUNTRY);
    if(!code)continue;
    const prior=groups.get(code);
    groups.set(code,{name:prior?.name??row.city,value:(prior?.value??0)+row.value});
  }
  const values=new Map([...groups].map(([code,c])=>[code,{value:c.value,label:n(c.value)+" "+unit}]));
  return <Panel title={title}>
    {groups.size?<GeoCanvas country={country} cityBubbles layer="sales" values={values} overlay="none" height={320}
      activeProvince={city?cycleCityProvince(city,DEFAULT_COUNTRY)||null:null}
      onProvince={code=>{if(!code)onCity("");else if(groups.has(code))onCity(groups.get(code)!.name);}}/>:
      <p>لا توجد مواقع مرتبطة بمحافظة لعرضها.</p>}
    <p className="report-hint">حجم الدائرة يمثل {unit}. انقر محافظة لتصفية البنود، ثم افتح القضية من الجدول.</p>
  </Panel>;
}

export function CityFilter({city,cities,onCity}:{city:string;cities:string[];onCity:(city:string)=>void}){
  return <label>المدينة<select aria-label="المدينة" value={city} onChange={event=>onCity(event.target.value)}>
    <option value="">كل المدن</option>{cities.map(name=><option key={name} value={name}>{name}</option>)}
  </select></label>;
}

type View = "cases"|"deviations"|"collection";
export function CaseReport({view,cases}:{view:View;cases:Case[]}){
  const router=useRouter();
  const [city,setCity]=useState("");
  const [status,setStatus]=useState("");
  const [topic,setTopic]=useState("");
  const [handoff,setHandoff]=useState("");
  const collection=view==="collection",isCases=view==="cases";
  const incoming=cases.filter(record=>isCases?!!commercialHandoff(record):
    collection?record.topic==="cash":record.topic!=="offer"||!!record.detections?.length);
  const byDate=(record:Case)=>record.detections?.[0]?.date??record.opened;
  const collectionGap=(record:Case)=>loss(record);
  const impact=(record:Case)=>{
    if(terminal(record)||record.topic==="cash"||record.topic==="offer"||record.margin<=0)return null;
    const rate=dailyContributionGap(record);
    return rate===null?null:rate*horizon;
  };
  const base=incoming.filter(record=>(!status||record.stage===status)&&(!topic||record.topic===topic)&&
    (!handoff||(handoff==="raised")===!!commercialHandoff(record)));
  const rows=base.filter(record=>!city||record.city===city)
    .sort((a,b)=>byDate(b).localeCompare(byDate(a))||a.id.localeCompare(b.id));
  const active=rows.filter(record=>!terminal(record));
  const future=active.flatMap(record=>{const value=impact(record);return value===null?[]:[value]});
  const count=rows.reduce((sum,record)=>sum+(record.detections?.length||1),0);
  const moneyValue=(record:Case)=>collection?collectionGap(record):(impact(record)??0);
  const bars=active.filter(record=>collection||impact(record)!==null).sort((a,b)=>moneyValue(b)-moneyValue(a)).slice(0,8);
  const cities=[...new Set(incoming.map(record=>record.city))].sort((a,b)=>a.localeCompare(b,"ar"));
  const raised=rows.filter(record=>commercialHandoff(record)).length;
  return <div className="report-page">
    <Panel title={isCases?"سجل القضايا المرفوعة من المدير التجاري":collection?"تقرير التحصيل والائتمان":"تقرير الانحرافات المرصودة"}>
      <div className="desk-filters report-filters">
        <CityFilter city={city} cities={cities} onCity={setCity}/>
        <label>الحالة<select aria-label="الحالة" value={status} onChange={event=>setStatus(event.target.value)}>
          <option value="">كل الحالات</option>{Object.entries(stages).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
        {!collection&&<label>المجال<select aria-label="المجال" value={topic} onChange={event=>setTopic(event.target.value)}>
          <option value="">كل المجالات</option>{Object.entries(topics).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>}
        {view==="deviations"&&<label>الرفع للإدارة<select aria-label="الرفع للإدارة" value={handoff} onChange={event=>setHandoff(event.target.value)}>
          <option value="">الكل</option><option value="raised">مرفوع</option><option value="unraised">لم يُرفع</option></select></label>}
      </div>
      {isCases&&<p className="report-hint">تظهر هنا القضايا والمقترحات التي رفعها المدير التجاري. تجد الانحرافات التي تنتظر الرفع في <Link href="/deviations">مركز الانحرافات</Link>.</p>}
      {collection&&<p className="report-hint">الأرقام تخص القضايا المسجّلة في التحصيل. تُحسب الفجوة من المبلغ المرجعي ناقص الفعلي ضمن كل قضية مفتوحة.</p>}
    </Panel>
    <div className="cc-kpis">
      <Kpi label={isCases?"القضايا المرفوعة":collection?"قضايا التحصيل":"مرات الرصد"} value={n(view==="deviations"?count:rows.length)}/>
      <Kpi label={view==="deviations"?"بنود رُفعت للإدارة":"مفتوحة"} value={n(view==="deviations"?raised:active.length)}/>
      <Kpi label={view==="deviations"?"بنود لم تُرفع":"مغلقة أو مرفوضة"} value={n(view==="deviations"?rows.length-raised:rows.length-active.length)} tone="warn"/>
      {view==="deviations"&&<Kpi label="فجوة المساهمة المقدّرة لـ 7 أيام" value={future.length?money(future.reduce((a,b)=>a+b,0)):"غير متاحة"}
        note={n(future.length)+" من "+n(active.length)+" بنود مفتوحة قابلة للتقدير"}/>}
      {collection&&<Kpi label="فجوة التحصيل المفتوحة" value={money(active.reduce((sum,r)=>sum+collectionGap(r),0))} tone="warn"/>}
    </div>
    {!isCases&&<div className="cc-grid2 report-visuals">
      <ReportMap title={collection?"خريطة قضايا التحصيل":"خريطة الانحرافات"} rows={base.map(record=>({city:record.city,value:1}))} city={city} onCity={setCity}
        unit={collection?"عدد قضايا التحصيل":"عدد بنود الانحراف"}/>
      <div className="report-page">
      <DataBars title="توزيع البنود حسب الحالة" unit="بند" source="حالة القضية المرتبطة بكل بند"
        rows={Object.entries(stages).map(([key,label])=>({id:key,label,value:rows.filter(record=>record.stage===key).length}))}/>
      {bars.length?<DataBars title={collection?"أكبر فجوات التحصيل المفتوحة":"أكبر فجوات المساهمة المقدّرة خلال 7 أيام"}
        unit="مليون د.ع" source={collection?"المبلغ المرجعي والفعلي المسجلان في القضية":"فجوة المساهمة اليومية × 7 عند استمرار معدل الرصد"}
        rows={bars.map(record=>({id:record.id,label:record.city+" · "+record.title,value:moneyValue(record)/1e6,
          tone:record.severity==="red"?"risk":"watch",action:()=>router.push(route(record))}))}/>:
        <Panel title={collection?"فجوات التحصيل المفتوحة":"الأثر المستقبلي"}><p>لا توجد بيانات قابلة للرسم ضمن الاختيار الحالي.</p></Panel>}
      </div>
    </div>}
    {view==="deviations"&&<p className="report-hint">يُعرض الأثر مرة واحدة لكل بند مفتوح. أساس التقدير هو فجوة المبلغ × هامش المساهمة ÷ أيام الرصد × 7. تظهر الذمم في تقرير التحصيل، وتُترك الفجوة غير متاحة عند نقص البيانات.</p>}
    <Panel title={view==="deviations"?"بنود الانحرافات وسجل الرصد":"تفاصيل القضايا"}>
      {!rows.length?<p>لا توجد بنود تطابق الفلاتر الحالية.</p>:<div className="sezar-scroll-table" tabIndex={0} role="region" aria-label="جدول التقرير">
        <table className="sezar-table report-table">
          <thead><tr><th scope="col">البند</th><th scope="col">المدينة</th><th scope="col">الحالة</th>
            <th scope="col">{isCases?"تاريخ وملخص الرفع":collection?"المرجعي / الفعلي":"الرفع للإدارة"}</th>
            {!isCases&&<th scope="col">{collection?"الفجوة":"الأثر المقدّر لـ 7 أيام"}</th>}</tr></thead>
          <tbody>{rows.map(record=>{
            const raisedBy=commercialHandoff(record);
            const estimate=impact(record);
            return <tr key={record.id}>
              <th scope="row"><Link href={route(record)}>{record.title}</Link><small>{topics[record.topic]} · {byDate(record)}</small>
                {view==="deviations"&&!!record.detections?.length&&<details><summary>{n(record.detections.length)} رصد مسجّل</summary>
                  <ul>{record.detections.map(d=><li key={d.id}>{d.date} · {d.source}</li>)}</ul></details>}
              </th>
              <td>{record.city}</td><td><Badge>{stages[record.stage]}</Badge></td>
              <td>{isCases?<>{raisedBy?.at.slice(0,10)} · {raisedBy?.actor}<small>{raisedBy?.note}</small></>:
                collection?<>{money(record.baseline)}<small>فعلي {money(record.actual)}</small></>:<Badge tone={raisedBy?"green":"amber"}>{handoffLabel(record)}</Badge>}</td>
              {!isCases&&<td>{collection?money(collectionGap(record)):estimate===null?"—":money(estimate)}</td>}
            </tr>;
          })}</tbody>
        </table>
      </div>}
    </Panel>
  </div>;
}
