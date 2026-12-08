"use client";

import Link from "next/link";
import {useEffect,useState,type FormEvent} from "react";
import {PortfolioScreen} from "./strategy-portfolio";
import {distributionDepartments,distributionLibrary,impactBasisLabels,type DistributionDepartment,type ImpactBasis} from "@/lib/cycle/strategy-portfolio";
import type {StrategyView} from "@/app/api/strategy/route";
import {linkedMetrics,ragLabels,type Progress,type StrategyDocument,type StrategyMetric,type StrategyObjective} from "@/lib/cycle/strategy";

const format=new Intl.NumberFormat("ar-IQ-u-nu-latn",{maximumFractionDigits:2});
const show=(value:number|null)=>value===null?"—":format.format(value);
const numeric=(value:string)=>value===""?NaN:Number(value);
const displayInput=(value:number)=>Number.isFinite(value)?value:"";
const tones={green:"cc-green",amber:"cc-amber",red:"cc-red",unknown:"cc-neutral"};

function Status({progress}:{progress:Progress}){
  return <span className={"cc-badge "+tones[progress.rag]}>{ragLabels[progress.rag]}</span>;
}

function MetricEditor({metric,onChange,onRemove}:{metric:StrategyMetric;onChange:(metric:StrategyMetric)=>void;onRemove:()=>void}){
  const source=metric.source;
  const change=(fields:Partial<StrategyMetric>)=>onChange({...metric,...fields});
  return <fieldset className="cc-panel">
    <legend>{metric.kind==="kr"?"نتيجة رئيسية":"مؤشر أداء"}</legend>
    <div className="cc-grid2">
      <label>الاسم<input required maxLength={180} value={metric.title} onChange={e=>change({title:e.target.value})}/></label>
      <label>اتجاه التحسّن<select value={metric.direction} onChange={e=>change({direction:e.target.value as StrategyMetric["direction"]})}>
        <option value="increase">الارتفاع</option><option value="decrease">الانخفاض</option>
      </select></label>
      <label>خط الأساس<input required type="number" step="any" value={displayInput(metric.baseline)} onChange={e=>change({baseline:numeric(e.target.value)})}/></label>
      <label>المستهدف<input required type="number" step="any" value={displayInput(metric.target)} onChange={e=>change({target:numeric(e.target.value)})}/></label>
      <label>مصدر الفعلي<select value={source.mode} onChange={e=>change({source:e.target.value==="manual"
        ?{mode:"manual",unit:"",actual:null,day:null,reference:""}
        :{mode:"monthly",metric:"revenue",month:"",branch:"",product:""}})}>
        <option value="manual">قراءة يدوية موثقة</option><option value="monthly">مؤشرات العمل الشهرية</option>
      </select></label>
      {source.mode==="manual"?<>
        <label>وحدة القياس<input required maxLength={180} value={source.unit} onChange={e=>change({source:{...source,unit:e.target.value}})}/></label>
        <label>الفعلي<input type="number" step="any" value={source.actual??""} onChange={e=>change({source:{...source,actual:e.target.value===""?null:Number(e.target.value)}})}/></label>
        <label>تاريخ القراءة<input type="date" value={source.day??""} required={source.actual!==null} onChange={e=>change({source:{...source,day:e.target.value||null}})}/></label>
        <label>مرجع القراءة<input maxLength={180} value={source.reference} required={source.actual!==null} onChange={e=>change({source:{...source,reference:e.target.value}})}/></label>
      </>:<>
        <label>المؤشر التشغيلي<select value={source.metric} onChange={e=>change({source:{...source,metric:e.target.value as keyof typeof linkedMetrics}})}>
          {Object.entries(linkedMetrics).map(([key,label])=><option key={key} value={key}>{label}</option>)}
        </select></label>
        <label>شهر القياس<input required type="month" value={source.month} onChange={e=>change({source:{...source,month:e.target.value}})}/></label>
        <label>رمز الفرع (اختياري)<input maxLength={180} value={source.branch} onChange={e=>change({source:{...source,branch:e.target.value}})}/></label>
        <label>رمز الصنف (اختياري)<input maxLength={180} value={source.product} onChange={e=>change({source:{...source,product:e.target.value}})}/></label>
      </>}
    </div>
    {metric.kind==="kr"&&<fieldset><legend>الأقسام المشاركة في النتيجة</legend>
      {Object.entries(distributionDepartments).map(([key,label])=>{
        const department=key as DistributionDepartment;
        const current=metric.departments??[];
        return <label key={key}><input type="checkbox" checked={current.includes(department)} onChange={e=>change({
          departments:e.target.checked?[...current,department]:current.filter(value=>value!==department),
        })}/> {label}</label>;
      })}
    </fieldset>}
    <button type="button" className="cc-btn cc-btn-secondary" onClick={onRemove}>إزالة القياس من المسودة</button>
  </fieldset>;
}

function ObjectiveEditor({item,onChange,onRemove}:{item:StrategyObjective;onChange:(item:StrategyObjective)=>void;onRemove:()=>void}){
  const change=(fields:Partial<StrategyObjective>)=>onChange({...item,...fields});
  function addMetric(kind:StrategyMetric["kind"],template?:typeof distributionLibrary[number]){
    change({metrics:[...item.metrics,{id:crypto.randomUUID(),title:template?.title??"",kind,direction:template?.direction??"increase",baseline:NaN,target:NaN,
      departments:template?[...template.teams]:undefined,
      source:{mode:"manual",unit:template?.unit??"",actual:null,day:null,reference:"",libraryId:template?.id}}]});
  }
  return <fieldset className="cc-panel">
    <legend>{item.title||"هدف استراتيجي جديد"}</legend>
    <div className="cc-grid2">
      <label>عنوان الهدف<input required maxLength={180} value={item.title} onChange={e=>change({title:e.target.value})}/></label>
      <label>المسؤول<input required maxLength={180} value={item.owner} onChange={e=>change({owner:e.target.value})}/></label>
      <label>بداية الفترة<input required type="date" value={item.start} onChange={e=>change({start:e.target.value})}/></label>
      <label>نهاية الفترة<input required type="date" min={item.start} value={item.end} onChange={e=>change({end:e.target.value})}/></label>
    </div>
    {item.metrics.map(metric=><MetricEditor key={metric.id} metric={metric}
      onChange={next=>change({metrics:item.metrics.map(row=>row.id===next.id?next:row)})}
      onRemove={()=>change({metrics:item.metrics.filter(row=>row.id!==metric.id)})}/>)}
    <label>أضف نتيجة من مكتبة التوزيع<select value="" disabled={item.metrics.length>=20}
      onChange={e=>{const template=distributionLibrary.find(row=>row.id===e.target.value);if(template)addMetric("kr",template);}}>
      <option value="">اختر نتيجة تشغيلية</option>
      {[...new Set(distributionLibrary.map(row=>row.area))].map(area=><optgroup key={area} label={area}>
        {distributionLibrary.filter(row=>row.area===area).map(row=><option key={row.id} value={row.id}>{row.title}</option>)}
      </optgroup>)}
    </select></label>
    <div className="cc-actions">
      <button type="button" disabled={item.metrics.length>=20} className="cc-btn" onClick={()=>addMetric("kr")}>أضف نتيجة رئيسية</button>
      <button type="button" disabled={item.metrics.length>=20} className="cc-btn" onClick={()=>addMetric("kpi")}>أضف مؤشر أداء</button>
      <button type="button" className="cc-btn cc-btn-secondary" onClick={onRemove}>إزالة الهدف من المسودة</button>
    </div>
  </fieldset>;
}

type ResultMetric=StrategyView["objectives"][number]["metrics"][number];

function Attribution({metric,data}:{metric:ResultMetric;data:StrategyView}){
  const rows=data.caseImpact.filter(row=>row.krId===metric.id);
  if(!rows.length)return null;
  const titles=new Map((data.document.portfolio?.work??[]).map(item=>[item.id,item.title]));
  const attributed=rows.reduce((sum,row)=>sum+row.impact*row.share,0);
  const movement=metric.reading.actual===null?null:
    (metric.reading.actual-metric.baseline)*(metric.direction==="increase"?1:-1);
  return <details className="cc-details" open>
    <summary>الأثر المنسوب إلى {metric.title}: {format.format(attributed)} {metric.reading.unit}</summary>
    <div className="sezar-scroll-table" tabIndex={0} role="region" aria-label="تفاصيل الأهداف الاستراتيجية">
      <table className="sezar-table"><thead><tr>
        {["العمل المموّل","الأثر المسجّل","النسبة","المنسوب","أساس النسبة","القضية والدليل"].map(label=><th key={label} scope="col">{label}</th>)}
      </tr></thead><tbody>{rows.map(row=><tr key={row.caseId}>
        <th scope="row">{titles.get(row.workId)??row.workId}</th>
        <td>{format.format(row.impact)}</td><td>{format.format(row.share*100)}٪</td>
        <td>{format.format(row.impact*row.share)}</td>
        <td>{impactBasisLabels[row.basis as ImpactBasis]??row.basis}</td>
        <td><Link href={"/cases/"+encodeURIComponent(row.caseId)}>{row.caseId}</Link> · {row.reference} · <bdi>{row.endDay}</bdi></td>
      </tr>)}</tbody></table>
    </div>
    <p>حركة المؤشر الفعلية {movement===null?"غير متاحة":format.format(movement)} {metric.reading.unit} · المنسوب {format.format(attributed)}
      {" · غير منسوب "}{movement===null?"—":format.format(movement-attributed)}
      {movement!==null&&attributed>movement&&attributed>0?" · تنبيه: الأثر المنسوب يتجاوز الحركة الفعلية.":""}</p>
  </details>;
}

export function StrategyScreen(){
  const [data,setData]=useState<StrategyView|null>(null);
  const [draft,setDraft]=useState<StrategyDocument|null>(null);
  const [error,setError]=useState(""),[saving,setSaving]=useState(false),[attempt,setAttempt]=useState(0);
  const [filter,setFilter]=useState<keyof typeof ragLabels|"all">("all");
  useEffect(()=>{
    const controller=new AbortController();
    fetch("/api/strategy",{signal:controller.signal}).then(async response=>{
      const body=await response.json();
      if(!response.ok)throw new Error(body.error);
      setData(body);
      setError("");
    }).catch(error=>{if(!controller.signal.aborted)setError(error instanceof Error?error.message:"تعذّر تحميل الاستراتيجية.");});
    return ()=>controller.abort();
  },[attempt]);

  async function save(event:FormEvent){
    event.preventDefault();
    if(!draft||!data)return;
    setSaving(true);
    setError("");
    try{
      const response=await fetch("/api/strategy",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({version:data.version,document:draft})});
      const body=await response.json();
      if(!response.ok)throw new Error(body.error);
      setData(body);
      setDraft(null);
    }catch(err){setError(err instanceof Error?err.message:"تعذّر حفظ الاستراتيجية.");}
    finally{setSaving(false);}
  }

  return <section dir="rtl" aria-label="محفظة الأهداف الاستراتيجية">
    <header className="cc-pagehead">
      <p>تابع تقدّم الأهداف حسب نتائجها الرئيسية.</p>
      {data?.editable&&!draft&&<button type="button" className="cc-btn" onClick={()=>{setError("");setDraft(data.document);}}>تعديل الاستراتيجية</button>}
    </header>
    {error&&<p role="alert">{error}</p>}
    {!data&&(error?<button type="button" className="cc-btn" onClick={()=>setAttempt(value=>value+1)}>أعد المحاولة</button>:<p role="status">جارٍ تحميل الاستراتيجية…</p>)}
    {draft&&<form onSubmit={save}>
      <fieldset disabled={saving}>
        <div className="cc-grid2 cc-panel">
          <label>الرؤية<textarea maxLength={1200} value={draft.vision} onChange={e=>setDraft({...draft,vision:e.target.value})}/></label>
          <label>الرسالة<textarea maxLength={1200} value={draft.mission} onChange={e=>setDraft({...draft,mission:e.target.value})}/></label>
        </div>
        {draft.objectives.map(item=><ObjectiveEditor key={item.id} item={item}
          onChange={next=>setDraft({...draft,objectives:draft.objectives.map(row=>row.id===next.id?next:row)})}
          onRemove={()=>setDraft({...draft,objectives:draft.objectives.filter(row=>row.id!==item.id)})}/>)}
        <div className="cc-actions">
          <button type="button" className="cc-btn" disabled={draft.objectives.length>=50} onClick={()=>setDraft({...draft,
            objectives:[...draft.objectives,{id:crypto.randomUUID(),title:"",owner:"",start:data?.today??"",end:"",metrics:[]}],
          })}>أضف هدفًا</button>
          <button type="submit" className="cc-btn">{saving?"جارٍ الحفظ…":"احفظ الاستراتيجية"}</button>
          <button type="button" className="cc-btn cc-btn-secondary" onClick={()=>{setDraft(null);setError("");setAttempt(value=>value+1);}}>إلغاء التعديل</button>
        </div>
      </fieldset>
    </form>}
    {data&&!draft&&<>
      <div className="cc-grid2">
        <section className="cc-panel"><h3>الرؤية</h3><p>{data.document.vision||"الرؤية غير مسجلة."}</p></section>
        <section className="cc-panel"><h3>الرسالة</h3><p>{data.document.mission||"الرسالة غير مسجلة."}</p></section>
      </div>
      <section className="cc-panel">
        <h3>حالة المحفظة</h3>
        <div className="cc-actions">{Object.entries(ragLabels).map(([key,label])=><button key={key} type="button"
          aria-pressed={filter===key} className={"cc-badge "+tones[key as keyof typeof tones]}
          onClick={()=>setFilter(filter===key?"all":key as keyof typeof ragLabels)}>
          {label} · {data.objectives.filter(item=>item.progress.rag===key).length}
        </button>)}</div>
        <p>التقدّم هو متوسط النتائج الرئيسية بأوزان متساوية. الأخضر عند مواكبة المسار الزمني، والأصفر عند التأخر بأقل من 20 نقطة مئوية، والأحمر عند تأخر أكبر أو عدم بلوغ الهدف في موعده. الرمادي يشير إلى قياس ناقص أو فترة لم تبدأ.</p>
      </section>
      {data.objectives.length===0&&<p>لا توجد أهداف محفوظة في المحفظة.</p>}
      {data.objectives.filter(item=>filter==="all"||item.progress.rag===filter).map(item=><article className="cc-panel" key={item.id}>
        <header className="cc-panel-head"><h3>{item.title}</h3><Status progress={item.progress}/></header>
        <p>{item.owner} · <bdi>{item.start}</bdi> إلى <bdi>{item.end}</bdi></p>
        <p>التقدّم {show(item.progress.percent)}{item.progress.percent!==null?"٪":""} · المسار المتوقع {show(item.progress.pace)}٪</p>
        {item.progress.percent!==null&&<meter className="sezar-kpi-meter" min={0} max={100} value={item.progress.percent} aria-label={"تقدّم "+item.title}/>}
        {item.metrics.length>0&&<div className="sezar-scroll-table" tabIndex={0} role="region" aria-label={"قياسات "+item.title}>
          <table className="sezar-table"><thead><tr>
            {["القياس","النوع","الأساس","المستهدف","الفعلي","التقدّم","الحالة","المصدر"].map(label=><th key={label} scope="col">{label}</th>)}
          </tr></thead><tbody>{item.metrics.map(metric=><tr key={metric.id}>
            <th scope="row">{metric.title}{(() => {
      const src = metric.source;
    const lid = src.mode === "manual" ? src.libraryId : undefined;
    const lib = lid ? distributionLibrary.find(x => x.id === lid) : undefined;
      if (!lib) return null;
      return <span className="block cc-muted" title="من مكتبة التوزيع" style={{fontSize:"0.8em",marginTop:"0.25rem"}}>
        <span aria-hidden="true">{lib.direction === "increase" ? "↑" : "↓"}</span>{" "}
        {lib.area} · {lib.teams.map(t => distributionDepartments[t]).join("، ")}
      </span>;
    })()}</th><td>{metric.kind==="kr"?"نتيجة رئيسية":"مؤشر أداء"}</td>
            <td>{show(metric.baseline)}</td><td>{show(metric.target)}</td>
            <td>{show(metric.reading.actual)} {metric.reading.unit}</td>
            <td>{show(metric.progress.percent)}{metric.progress.percent!==null?"٪":""}</td>
            <td><Status progress={metric.progress}/></td>
            <td>{metric.reading.reference||"غير مسجل"}{metric.reading.asOf&&<> · <bdi>{metric.reading.asOf}</bdi></>}
              {metric.source.mode==="monthly"&&<small className="block">{metric.source.month} · {metric.source.branch||"جميع الفروع"} · {metric.source.product||"جميع الأصناف"}</small>}</td>
          </tr>)}</tbody></table>
        </div>}
        {item.metrics.filter(metric=>metric.kind==="kr").map(metric=><Attribution key={metric.id} metric={metric} data={data}/>)}
      </article>)}
      {filter!=="all"&&!data.objectives.some(item=>item.progress.rag===filter)&&<p>لا توجد أهداف بهذه الحالة.</p>}
      <PortfolioScreen key={data.version} data={data} onSaved={setData} onReload={()=>setAttempt(value=>value+1)}/>
    </>}
  </section>;
}
