"use client";
import Link from "next/link";

import {useState,type FormEvent} from "react";
import type {StrategyView} from "@/app/api/strategy/route";
import {
  distributionDepartments,emptyPortfolio,impactBasisLabels,portfolioHeatmap,workKinds,
  type allocateStrategicPortfolio,type ImpactBasis,type StrategicPortfolio,type StrategicWork,
} from "@/lib/cycle/strategy-portfolio";
import {ragLabels} from "@/lib/cycle/strategy";

type Result=StrategyView["objectives"][number]["metrics"][number]&{objective:string};
type Allocation=NonNullable<ReturnType<typeof allocateStrategicPortfolio>>&{runId:string|null};
const format=new Intl.NumberFormat("ar-IQ-u-nu-latn",{maximumFractionDigits:4});
const number=(value:number)=>format.format(value);
const status={candidate:"مرشح للتمويل",active:"قيد التنفيذ",complete:"مكتمل"};
const impactUnit=(result:Result|undefined)=>result?.reading.unit==="٪"?"نقطة مئوية":result?.reading.unit??"";
const resultLabel=(result:Result)=>result.objective+" · "+result.title+" ("+number(result.baseline)+" ← "+number(result.target)+" "+result.reading.unit+")";
const teams=(result:Result|undefined)=>result?.departments?.map(department=>distributionDepartments[department]).join("، ");

function ResultPicker({results,value,onChange,allowEmpty=false,label}:{results:Result[];value:string;onChange:(id:string)=>void;allowEmpty?:boolean;label:string}){
  return <label>{label}<select value={value} onChange={event=>onChange(event.target.value)} required={!allowEmpty}>
    <option value="">{allowEmpty?"بدون نتيجة ثانوية":"اختر نتيجة رئيسية"}</option>
    {results.map(result=><option value={result.id} key={result.id}>{resultLabel(result)}</option>)}
  </select></label>;
}

function WorkEditor({item,results,update,remove}:{item:StrategicWork;results:Result[];update:(item:StrategicWork)=>void;remove:()=>void}){
  const change=(fields:Partial<StrategicWork>)=>update({...item,...fields});
  const result=results.find(result=>result.id===item.resultId);
  const secondary=item.secondary;
  const observation=item.observation;
  return <fieldset className="cc-panel">
    <legend>{item.title||"عمل جديد"}</legend>
    <div className="cc-grid2">
      <label>اسم العمل<input required maxLength={180} value={item.title} onChange={e=>change({title:e.target.value})}/></label>
      <label>نوع العمل<select value={item.kind} onChange={e=>change({kind:e.target.value as StrategicWork["kind"]})}>
        {Object.entries(workKinds).map(([key,label])=><option key={key} value={key}>{label}</option>)}
      </select></label>
      <ResultPicker results={results} label="النتيجة الرئيسية الإلزامية" value={item.resultId} onChange={resultId=>change({
        resultId,estimate:null,estimateSource:"",secondary:null,observation:null,
      })}/>
      <label>آلية التأثير<textarea required minLength={8} maxLength={600} value={item.mechanism} onChange={e=>change({mechanism:e.target.value})}/></label>
      <label>القسم<select value={item.department} onChange={e=>change({department:e.target.value as StrategicWork["department"]})}>
        {Object.entries(distributionDepartments).map(([key,label])=><option key={key} value={key}>{label}</option>)}
      </select></label>
      <label>السوق<input required maxLength={180} value={item.market} onChange={e=>change({market:e.target.value})}/></label>
      <label>الميزانية المخصصة (د.ع)<input required type="number" min="0" value={item.budget} onChange={e=>change({budget:e.target.value===""?NaN:Number(e.target.value)})}/></label>
      <label>ساعات العمل المخصصة<input required type="number" min="0" value={item.hours} onChange={e=>change({hours:e.target.value===""?NaN:Number(e.target.value)})}/></label>
      <label>حالة العمل<select value={item.status} onChange={e=>change({status:e.target.value as StrategicWork["status"]})}>
        {Object.entries(status).map(([key,label])=><option key={key} value={key}>{label}</option>)}
      </select></label>
      <label>التحسّن المتوقع {impactUnit(result)}<input type="number" step="any" value={item.estimate??""}
        onChange={e=>change({estimate:e.target.value===""?null:Number(e.target.value)})}/></label>
      <label>مرجع التقدير<input required={item.estimate!==null||secondary!==null} maxLength={180} value={item.estimateSource} onChange={e=>change({estimateSource:e.target.value})}/></label>
      <ResultPicker results={results.filter(row=>row.id!==item.resultId)} allowEmpty label="نتيجة ثانوية لتحليل الأثر" value={secondary?.resultId??""}
        onChange={resultId=>change({secondary:resultId?{resultId,impact:0}:null})}/>
      {secondary&&<label>التحسّن المتوقع للنتيجة الثانوية {impactUnit(results.find(row=>row.id===secondary.resultId))}
        <input required type="number" step="any" value={secondary.impact} onChange={e=>change({secondary:{...secondary,impact:Number(e.target.value)}})}/></label>}
      <label><input type="checkbox" checked={observation!==null} onChange={e=>change({observation:e.target.checked?{impact:0,reference:"",day:""}:null})}/> أضف قياس أثر موثقًا</label>
      {observation&&<>
        <label>التحسّن المقاس {impactUnit(result)}<input required type="number" step="any" value={observation.impact} onChange={e=>change({observation:{...observation,impact:Number(e.target.value)}})}/></label>
        <label>تاريخ قياس الأثر<input required type="date" value={observation.day} onChange={e=>change({observation:{...observation,day:e.target.value}})}/></label>
        <label>مرجع القياس المستقل<input required maxLength={180} value={observation.reference} onChange={e=>change({observation:{...observation,reference:e.target.value}})}/></label>
      </>}
    </div>
    {teams(result)&&<p>الأقسام المشاركة في النتيجة: {teams(result)}.</p>}
    <button type="button" className="cc-btn cc-btn-secondary" onClick={remove}>إزالة العمل من المسودة</button>
  </fieldset>;
}

function Heatmap({portfolio,results}:{portfolio:StrategicPortfolio;results:Result[]}){
  const [dimension,setDimension]=useState<"department"|"market">("department");
  const rows=portfolioHeatmap(portfolio,dimension);
  const max=Math.max(1,...rows.map(row=>row.budget));
  const maxHours=Math.max(1,...rows.map(row=>row.hours));
  return <section className="cc-panel">
    <h3>خريطة حرارة تخصيص الموارد</h3>
    <label>تجميع حسب<select value={dimension} onChange={e=>setDimension(e.target.value as typeof dimension)}>
      <option value="department">القسم</option><option value="market">السوق</option>
    </select></label>
    <p>يشير اللون الأغمق إلى مخصصات أكبر في عموده. يُحتسب كل عمل مرة واحدة تحت نتيجته الرئيسية.</p>
    <div className="sezar-scroll-table" tabIndex={0} role="region" aria-label="البدائل وتخصيص الموارد"><table className="sezar-table"><thead><tr>
      {["النتيجة الرئيسية",dimension==="department"?"القسم":"السوق","الميزانية المخصصة","ساعات العمل","عدد الأعمال"].map(text=><th scope="col" key={text}>{text}</th>)}
    </tr></thead><tbody>{results.flatMap(result=>{
      const entries=rows.filter(row=>row.resultId===result.id);
      if(!entries.length)return [<tr key={result.id}><th scope="row">{result.title}</th><td>بلا تخصيص</td><td>0 د.ع</td><td>0</td><td>0</td></tr>];
      const total=entries.reduce((sum,entry)=>({budget:sum.budget+entry.budget,hours:sum.hours+entry.hours,count:sum.count+entry.count}),{budget:0,hours:0,count:0});
      return [<tr key={result.id}><th scope="row">{result.title}</th><td><strong>الإجمالي</strong></td>
        <td><strong>{number(total.budget)} د.ع</strong></td><td><strong>{number(total.hours)}</strong></td><td>{total.count}</td></tr>,
      ...entries.map(row=><tr key={result.id+"|"+row.group}>
        <th scope="row">{result.title}</th><td>{dimension==="department"?distributionDepartments[row.group as keyof typeof distributionDepartments]:row.group}</td>
        <td style={row.budget?{backgroundColor:`rgba(25,104,130,${0.07+0.31*row.budget/max})`}:undefined}>{number(row.budget)} د.ع</td>
        <td style={row.hours?{backgroundColor:`rgba(45,113,77,${0.07+0.31*row.hours/maxHours})`}:undefined}>{number(row.hours)}</td><td>{row.count}</td>
      </tr>)];
    })}</tbody></table></div>
  </section>;
}

function AllocationPlanner({results}:{results:Result[]}){
  const [resultId,setResultId]=useState(""),[secondaryId,setSecondaryId]=useState("");
  const [budget,setBudget]=useState(""),[hours,setHours]=useState(""),[cut,setCut]=useState("20");
  const [data,setData]=useState<Allocation|null>(null),[error,setError]=useState(""),[busy,setBusy]=useState(false);
  const current=results.find(row=>row.id===resultId),secondary=results.find(row=>row.id===secondaryId);
  async function calculate(event:FormEvent){
    event.preventDefault();setBusy(true);setData(null);setError("");
    try{
      const response=await fetch("/api/strategy",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({action:"allocate",resultId,secondaryId:secondaryId||null,budget:Number(budget),hours:Number(hours),cut:Number(cut)})});
      const body=await response.json();
      if(!response.ok)throw Error(body.error);
      setData(body);
    }catch(e){setError(e instanceof Error?e.message:"تعذر حساب المحفظة.");}
    finally{setBusy(false);}
  }
  return <section className="cc-panel">
    <h3>مقارنة تخصيص التمويل</h3>
    <p>يختار الحساب من الأعمال المرشحة ذات التقدير الموثق. القيم موجبة للتحسّن وسالبة للتراجع، ويضاف التآزر المسجّل عند اختيار العملين معًا. يفترض الحساب أن الآثار قابلة للجمع بعد توثيق التداخل، ولا يعدّل القياس الفعلي للنتيجة.</p>
    <form onSubmit={calculate}><fieldset disabled={busy} className="cc-grid2" onChange={()=>setData(null)}>
      <ResultPicker label="نتيجة التحسين" results={results} value={resultId} onChange={id=>{setResultId(id);if(id===secondaryId)setSecondaryId("");}}/>
      <ResultPicker label="نتيجة ثانوية للمقارنة" allowEmpty results={results.filter(row=>row.id!==resultId)} value={secondaryId} onChange={setSecondaryId}/>
      <label>سقف الميزانية (د.ع)<input required type="number" min="0" value={budget} onChange={e=>setBudget(e.target.value)}/></label>
      <label>سقف ساعات العمل<input required type="number" min="0" value={hours} onChange={e=>setHours(e.target.value)}/></label>
      <label>خفض الميزانية في السيناريو الثاني ٪<input required type="number" min="0" max="100" value={cut} onChange={e=>setCut(e.target.value)}/></label>
      <button className="cc-btn" type="submit">{busy?"جارٍ الحساب…":"قارن سيناريوهات التمويل"}</button>
    </fieldset></form>
    {error&&<p role="alert">{error}</p>}
    {data&&<div aria-label="نتائج تخصيص التمويل">
      {data.missingEstimates>0&&<p>عدد الأعمال غير المحتسبة لغياب التقدير: {data.missingEstimates}.</p>}
      <p className="cc-muted" role="note">{data.method==="exact"
        ? "الحل الدقيق: فحص جميع توليفات المرشحين ضمن الميزانية والساعات (حتى 16 عملًا مرشحًا)."
        : "حل تقريبي حتمي (جشع ثم تبديل) لأن عدد المرشحين يتجاوز 16؛ النتيجة قابلة للتكرار لكنها قد لا تكون الأمثل مطلقًا. حد التشغيل 100 عمل لكل نتيجة."}</p>
      <div className="cc-grid2">{([["الميزانية الأصلية","base",data.base],["بعد خفض الميزانية","reduced",data.reduced]] as const).map(([label,variant,plan])=><article className="cc-panel" key={label}>
        <h4>{label}</h4>
        <p>{plan.items.map(item=>item.title).join("، ")||"لا يوجد اختيار بأثر موجب ضمن القيود."}</p>
        <p>الإنفاق {number(plan.budget)} / {number(plan.limit)} د.ع · {number(plan.hours)} ساعة</p>
        <p>التحسّن المقدّر {number(plan.impact)} {impactUnit(current)} · التآزر {number(plan.synergy)}</p>
        {secondary&&<p>{secondary.title}: {plan.secondaryMissing===plan.items.length&&plan.items.length>0?"الأثر غير مقدّر":
          number(plan.secondaryImpact)+" "+impactUnit(secondary)}{plan.secondaryMissing>0?" · أعمال بلا تقدير ثانوي: "+plan.secondaryMissing:""}</p>}
        {data.runId&&plan.items.length>0&&<Link className="cc-btn" href={"/raid?"+new URLSearchParams({
          run:data.runId,variant,kr:resultId,amount:String(plan.budget),
        })}>إعداد طلب اعتماد التمويل</Link>}
      </article>)}</div>
      {secondary&&data.base.secondaryMissing===0&&data.reduced.secondaryMissing===0&&
        <p>فرق الأثر على {secondary.title} بعد الخفض: {number(data.reduced.secondaryImpact-data.base.secondaryImpact)} {impactUnit(secondary)}.</p>}
    </div>}
  </section>;
}

function FundedImpact({item,data,onSaved}:{item:StrategicWork;data:StrategyView;onSaved:(data:StrategyView)=>void}){
  const [busy,setBusy]=useState(false),[error,setError]=useState("");
  const funding=data.funding.filter(row=>row.workId===item.id&&row.krId===item.resultId);
  const impact=data.caseImpact.filter(row=>row.workId===item.id);
  async function save(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    const form=event.currentTarget;
    const fields=Object.fromEntries(new FormData(form));
    setBusy(true);setError("");
    try{
      const response=await fetch("/api/strategy",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({...fields,share:Number(fields.share),correct:fields.correct==="true",action:"funded-impact",workId:item.id})});
      const body=await response.json();
      if(!response.ok)throw Error(body.error);
      onSaved(body);form.reset();
    }catch(error){setError(error instanceof Error?error.message:"تعذر ربط أثر القضية.");}
    finally{setBusy(false);}
  }
  return <>
    {impact.map(row=><p key={row.caseId}>أثر القضية الموثّق {number(row.impact)} د.ع · المنسوب لهذا العمل {number(row.impact*row.share)} د.ع ({number(row.share*100)}٪)
      {row.version>1?" · نسخة الإسناد "+row.version:""}
      {" · "}أساس النسبة {impactBasisLabels[row.basis as ImpactBasis]??row.basis} · {row.endDay} · {row.reference} · {row.rationale}
      {" "}<Link href={"/cases/"+encodeURIComponent(row.caseId)}>القضية</Link>
      {" "}<Link href={"/raid#raid-"+row.fundingId}>اعتماد التمويل</Link>
    </p>)}
    {data.editable&&funding.length>0&&<details className="cc-details"><summary>إسناد أثر قضية مغلقة إلى هذا العمل</summary>
      <form className="cc-form" onSubmit={save}>
        <label>اعتماد التمويل<select name="fundingId" required>
          {funding.map(row=><option key={row.id} value={row.id}>{row.title}</option>)}
        </select></label>
        <label>معرّف القضية المغلقة<input name="caseId" required maxLength={180}/></label>
        <label>أساس نسبة الأثر<select name="basis" required defaultValue="direct">
          {(["direct","shared","allocated","estimated"] as const).map(key=><option key={key} value={key}>{impactBasisLabels[key]}</option>)}
        </select></label>
        <label>نسبة الأثر المنسوب لهذا العمل<input name="share" type="number" required min="0.01" max="1" step="0.05" defaultValue="1"/></label>
        <label>أساس إسناد المساهمة إلى العمل<textarea name="rationale" required minLength={12} maxLength={600}/></label>
        {impact.length>0&&<label><input type="checkbox" name="correct" value="true"/>تصحيح الإسناد السابق لهذا العمل (تبقى النسخة القديمة في السجل)</label>}
        <p>النسبة بين 0 و1. لا تُقبل «الأثر الكامل» إلا بنسبة 1؛ وللنتائج التي تتشارك فيها عدة أعمال اختر «نتيجة مشتركة» وحدّد النسبة الموثقة. مجموع نسب القضية عبر الأعمال لا يتجاوز 100٪.</p>
        <p>يسجّل الرابط الأثر المالي الموثّق من القضية. تُقرأ قيمة المؤشر بوحدته من مصدر النتيجة الرئيسية.</p>
        {error&&<p role="alert">{error}</p>}
        <button className="cc-btn" disabled={busy}>احفظ مرجع الأثر</button>
      </form>
    </details>}
  </>;
}

export function PortfolioScreen({data,onSaved,onReload}:{data:StrategyView;onSaved:(data:StrategyView)=>void;onReload:()=>void}){
  const [draft,setDraft]=useState<StrategicPortfolio|null>(null);
  const [error,setError]=useState(""),[busy,setBusy]=useState(false);
  const portfolio=data.document.portfolio??emptyPortfolio;
  const results:Result[]=data.objectives.flatMap(item=>item.metrics.filter(metric=>metric.kind==="kr").map(metric=>({...metric,objective:item.title})));
  async function save(event:FormEvent){
    event.preventDefault();
    if(!draft)return;
    setBusy(true);setError("");
    try{
      const response=await fetch("/api/strategy",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({action:"portfolio",version:data.version,portfolio:draft})});
      const body=await response.json();
      if(!response.ok)throw Error(body.error);
      onSaved(body);setDraft(null);
    }catch(e){setError(e instanceof Error?e.message:"تعذر حفظ المحفظة.");}
    finally{setBusy(false);}
  }
  return <section aria-label="المحفظة المرتبطة بالاستراتيجية">
    <header className="cc-pagehead"><h3>محفظة البرامج والمشاريع والمبادرات</h3>
      {data.editablePortfolio&&!draft&&<button type="button" className="cc-btn" onClick={()=>setDraft(portfolio)}>تعديل محفظة الأعمال</button>}
    </header>
    {error&&<p role="alert">{error}</p>}
    {!results.length&&<p>أضف نتيجة رئيسية قابلة للقياس في الاستراتيجية قبل ربط عمل بها.</p>}
    {draft?<form onSubmit={save}>
      <fieldset disabled={busy}>
        <p>التحسّن موجب في اتجاه المستهدف وسالب في عكسه. لمؤشر نسبي أدخل الفرق بالنقاط المئوية.</p>
        {draft.work.map(item=><WorkEditor key={item.id} item={item} results={results}
          update={next=>setDraft({...draft,work:draft.work.map(row=>row.id===next.id?next:row),
            synergies:next.resultId===item.resultId?draft.synergies:draft.synergies.filter(pair=>pair.first!==item.id&&pair.second!==item.id)})}
          remove={()=>setDraft({...draft,work:draft.work.filter(row=>row.id!==item.id),synergies:draft.synergies.filter(pair=>pair.first!==item.id&&pair.second!==item.id)})}/>)}
        <button type="button" className="cc-btn" disabled={!results.length||draft.work.length>=100}
          onClick={()=>setDraft({...draft,work:[...draft.work,{id:crypto.randomUUID(),title:"",kind:"project",resultId:"",mechanism:"",
            department:"warehouse",market:"",budget:0,hours:0,status:"candidate",estimate:null,estimateSource:"",secondary:null,observation:null}]})}>أضف عملًا</button>
        {draft.synergies.map((pair,index)=>{
          const first=draft.work.find(item=>item.id===pair.first);
          function change(value:Partial<typeof pair>){setDraft({...draft!,synergies:draft!.synergies.map((row,i)=>i===index?{...row,...value}:row)});}
          return <fieldset className="cc-panel" key={index}><legend>تآزر بين عملين</legend>
            <div className="cc-grid2">
              <label>العمل الأول<select required value={pair.first} onChange={e=>change({first:e.target.value,second:""})}><option value="">اختر</option>
                {draft.work.map(item=><option key={item.id} value={item.id}>{item.title||"عمل بلا اسم"}</option>)}</select></label>
              <label>العمل الثاني<select required value={pair.second} onChange={e=>change({second:e.target.value})}><option value="">اختر</option>
                {draft.work.filter(item=>item.id!==pair.first&&item.resultId===first?.resultId).map(item=><option key={item.id} value={item.id}>{item.title||"عمل بلا اسم"}</option>)}</select></label>
              <label>الأثر الإضافي المشترك<input required type="number" step="any" value={pair.impact} onChange={e=>change({impact:Number(e.target.value)})}/></label>
              <label>مرجع تقدير التآزر<input required maxLength={180} value={pair.reference} onChange={e=>change({reference:e.target.value})}/></label>
            </div>
            <button type="button" className="cc-btn cc-btn-secondary" onClick={()=>setDraft({...draft,synergies:draft.synergies.filter((_,i)=>i!==index)})}>إزالة التآزر من المسودة</button>
          </fieldset>;
        })}
        <div className="cc-actions">
          <button type="button" className="cc-btn" disabled={draft.work.length<2||draft.synergies.length>=100}
            onClick={()=>setDraft({...draft,synergies:[...draft.synergies,{first:"",second:"",impact:0,reference:""}]})}>أضف تآزرًا</button>
          <button type="submit" className="cc-btn">{busy?"جارٍ الحفظ…":"احفظ محفظة الأعمال"}</button>
          <button type="button" className="cc-btn cc-btn-secondary" onClick={()=>{setDraft(null);setError("");onReload();}}>إلغاء تعديل المحفظة</button>
        </div>
      </fieldset>
    </form>:<>
      {portfolio.work.length===0&&<p>لا توجد أعمال مرتبطة بنتائج رئيسية بعد.</p>}
      {portfolio.work.map(item=>{
        const result=results.find(result=>result.id===item.resultId);
        return <article className="cc-panel" key={item.id}><h4>{item.title}</h4>
          <p>{workKinds[item.kind]} · {status[item.status]} · {distributionDepartments[item.department]} · {item.market}</p>
          {result&&<p>{resultLabel(result)} · {ragLabels[result.progress.rag]}</p>}
          {teams(result)&&<p>الأقسام المشاركة: {teams(result)}.</p>}
          <p>{item.mechanism}</p>
          <p>الأثر المتوقع: {item.estimate===null?"غير مقدّر":number(item.estimate)+" "+impactUnit(result)+" · "+item.estimateSource}</p>
          <p>الأثر المقاس المبلّغ: {item.observation?
            number(item.observation.impact)+" "+impactUnit(result)+" · "+item.observation.reference+" · "+item.observation.day:"بلا قياس موثق"}</p>
          <p>المخصص {number(item.budget)} د.ع · {number(item.hours)} ساعة</p>
          <FundedImpact item={item} data={data} onSaved={onSaved}/>
        </article>;
      })}
      {results.length>0&&<Heatmap portfolio={portfolio} results={results}/>}
      {portfolio.work.length>0&&<AllocationPlanner key={data.version} results={results}/>}
    </>}
  </section>;
}
