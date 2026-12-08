"use client";

import {ContributionWaterfall} from "@/components/cycle/contribution-waterfall";
import {useState} from "react";
import {labInput, labKinds, type LabInput, type simulateCaseLab} from "@/lib/cycle/case-lab";

type Draft = Record<string,string> & {kind:keyof typeof labKinds};
type Result = ReturnType<typeof simulateCaseLab>;
const blockerLabels={
  "zero-transfer":"كمية التحويل صفر.",
  "outside-horizon":"التحويل يصل بعد انتهاء أفق المقارنة.",
  "cash-limit":"السيولة المطلوبة تتجاوز المخصص.",
  "shared-stock":"المخزون مشترك. يُراجع البديل في محفظة الفروع.",
  "stock-pool-limit":"الكمية تتجاوز الرصيد المخصّص للمخزون المشترك.",
  "donor-coverage":"كمية التحويل تخفض تغطية المانح دون الحد الأدنى.",
  "offer-gifts":"مخزون بداية الفترة لا يغطي الهدايا المدخلة.",
};
const viabilityLabels={
  baseline:"خط الأساس",positive:"أثر موجب",negative:"أثر سالب",neutral:"أثر صفري",
};

const quantities=[
  ["low","الطلب اليومي المنخفض"],["likely","الطلب اليومي الأرجح"],["high","الطلب اليومي المرتفع"],
  ["price","سعر الوحدة"],["unitCost","كلفة الوحدة"],["stock","المخزون الابتدائي"],
  ["inbound","التوريد / التحويل بالوحدات"],["arrivalDay","أيام الوصول (٠ يعني اليوم الأول)"],
  ["shelfLife","مدة الصلاحية المتبقية بالأيام"],["capacity","سعة الخدمة اليومية"],
  ["coldLoss","فاقد التبريد %"],["transport","كلفة النقل"],["cooling","كلفة التبريد"],
  ["intervention","كلفة التدخل"],["donorLoss","فاقد مساهمة المانح"],["receivables","الذمم المدينة"],
  ["collectionRate","نسبة التحصيل %"],["creditLoss","نسبة تعثر الذمم %"],["measureDay","يوم القياس من اكتمال التنفيذ"],
] as const;
const descriptions=[
  ["name","اسم البديل"],["executor","المسؤول عن التنفيذ"],["reference","مرجع الأرقام"],
  ["assumption","الافتراضات (أضف بيانات العميل أو المورد أو المنافسة عند توفرها)"],
] as const;
const numberFormat=new Intl.NumberFormat("ar-IQ-u-nu-latn",{maximumFractionDigits:2});
const money=(value:number)=>numberFormat.format(value)+" د.ع";

function draft(kind:Draft["kind"]):Draft {
  return {kind,name:labKinds[kind],arrivalDay:"0",coldLoss:"0",transport:"0",cooling:"0",
    intervention:"0",donorLoss:"0",receivables:"0",collectionRate:"0",creditLoss:"0",inbound:"0",delayChance:"0",delayDays:"0"};
}

const queueFields=[["stations","عدد المحطات"],["shiftMinutes","مدة الوردية بالدقائق"],
  ["serviceMinutes","خدمة الطلب بالدقائق"],["jobs","عدد طلبات الوردية"],["arrivalMinutes","فترة وصول الطلبات بالدقائق"]] as const;
const bridgeFields=[["units","وحدات المبيعات"],["price","سعر القائمة للوحدة"],["discount","الخصم ٪"],
  ["purchase","كلفة شراء الوحدة قبل الصرف"],["exchangeRate","سعر الصرف إلى الدينار (اختياري)"],
  ["freight","نقل الوحدة بالدينار"],["service","خدمة الوحدة بالدينار"]] as const;
const donorFields=[["branch","فرع المانح"],["sku","رمز الصنف"],["available","رصيد المانح"],
  ["dailyDemand","طلب المانح اليومي"],["minimumDays","الحد الأدنى لأيام التغطية"],["source","مرجع رصيد وطلب المانح"]] as const;
function approvedDraft(row:LabInput["alternatives"][number]):Draft {
  const values:Draft={...draft(row.kind),name:row.name,executor:row.executor,reference:row.reference,assumption:row.assumption,
    low:String(row.demand[0]),likely:String(row.demand[1]),high:String(row.demand[2]),
    delayChance:String(row.delayChance*100),delayDays:String(row.delayDays),customer:row.customer??"",
    supplier:row.supplier??"",competitorPrice:row.competitorPrice?.toString()??"",
    stockPool:row.stockPool??"",recipient:row.recipient??"",poolUnits:row.poolUnits?.toString()??""};
  for(const [key] of quantities.slice(3)){
    const value=row[key as Exclude<typeof quantities[number][0],"low"|"likely"|"high">];
    values[key]=String(["coldLoss","collectionRate","creditLoss"].includes(key)?value*100:value);
  }
  if(row.shiftQueue){
    values.queueEnabled="yes";
    for(const [key] of queueFields)values["queue_"+key]=String(row.shiftQueue[key]);
  }
  const donor=row.donorCoverage;
  if(donor){
    values.donorEnabled="yes";
    for(const [key] of donorFields)values["donor_"+key]=String(donor[key]);
  }
  if(row.offerTerms){
    values.offerEnabled="yes";
    values.offerDiscount=String(row.offerTerms.discount);
    values.offerScope=row.offerTerms.scope;
    values.offerGifts=String(row.offerTerms.gifts);
  }
  return values;
}

function bridgeDraft(period:NonNullable<LabInput["contribution"]>["plan"]|undefined){
  if(!period)return {};
  return Object.fromEntries([...bridgeFields.map(([key])=>[key,
    period[key]===undefined?"":String(key==="discount"?(period.discount*100):period[key])]),
    ["source",period.source]]);
}

type FollowupTarget={name:string;kind:string};
export function CaseLab({id,target,approvedInput,period,budget}:{id:string;target?:FollowupTarget;approvedInput?:unknown;period?:number;budget?:number}){
  const [initial]=useState(()=>target?labInput.safeParse(approvedInput).data:undefined);
  const [alternatives,setAlternatives]=useState<Draft[]>(()=>initial?.alternatives.map(approvedDraft)??[draft("continue"),draft("transfer")]);
  const [horizon,setHorizon]=useState(initial?.horizon.toString()??period?.toString()??""),[cash,setCash]=useState(initial?.cashBudget.toString()??budget?.toString()??"");
  const [bridgeEnabled,setBridgeEnabled]=useState(!!initial?.contribution);
  const [bridge,setBridge]=useState<Record<"plan"|"actual",Record<string,string>>>(()=>({
    plan:bridgeDraft(initial?.contribution?.plan),actual:bridgeDraft(initial?.contribution?.actual),
  }));
  const [savedFollowup,setSavedFollowup]=useState(false);
  const [result,setResult]=useState<Result|null>(null);
  const [saved,setSaved]=useState(""),[error,setError]=useState(""),[busy,setBusy]=useState(false);

  function invalidate(){setResult(null);setSaved("");setError("");}
  function update(index:number,key:string,value:string){
    setAlternatives(items=>items.map((item,i)=>i===index?{...item,[key]:value}:item));
    invalidate();
  }

  async function calculate(selectedIndex?:number,followup=false){
    setBusy(true);
    setError("");
    try{
      const bridgePeriod=(key:"plan"|"actual")=>{
        const row=bridge[key];
        return {units:Number(row.units),price:Number(row.price),discount:Number(row.discount)/100,
          purchase:Number(row.purchase),freight:Number(row.freight),service:Number(row.service),source:row.source,
          exchangeRate:row.exchangeRate?Number(row.exchangeRate):undefined};
      };
      const input:LabInput={
        horizon:Number(horizon),cashBudget:Number(cash),
        contribution:bridgeEnabled?{plan:bridgePeriod("plan"),actual:bridgePeriod("actual")}:undefined,
        alternatives:alternatives.map(row=>{
          const values=Object.fromEntries(quantities.slice(3).map(([key])=>[
            key,Number(key==="measureDay"&&!row[key]?horizon:row[key])/ (["coldLoss","collectionRate","creditLoss"].includes(key)?100:1)
          ])) as unknown as Omit<LabInput["alternatives"][number],"kind"|"name"|"executor"|"reference"|"assumption"|"demand">;
          return {...values,kind:row.kind,name:row.name,executor:row.executor,reference:row.reference,
            assumption:row.assumption,customer:row.customer?.trim()||undefined,supplier:row.supplier?.trim()||undefined,
            competitorPrice:row.competitorPrice ? Number(row.competitorPrice) : undefined,
            shiftQueue:row.queueEnabled==="yes"?{
              stations:Number(row.queue_stations),shiftMinutes:Number(row.queue_shiftMinutes),
              serviceMinutes:Number(row.queue_serviceMinutes),jobs:Number(row.queue_jobs),
              arrivalMinutes:Number(row.queue_arrivalMinutes),
            }:undefined,
            delayChance:Number(row.delayChance)/100,delayDays:Number(row.delayDays),
            demand:[Number(row.low||row.likely),Number(row.likely),Number(row.high||row.likely)],
            stockPool:row.stockPool?.trim()||undefined,recipient:row.recipient?.trim()||undefined,
            poolUnits:row.poolUnits ? Number(row.poolUnits) : undefined,
            donorCoverage:row.donorEnabled==="yes"?{
              branch:row.donor_branch,sku:row.donor_sku,source:row.donor_source,
              available:Number(row.donor_available),dailyDemand:Number(row.donor_dailyDemand),minimumDays:Number(row.donor_minimumDays),
            }:undefined,
            offerTerms:row.kind==="offer"&&row.offerEnabled==="yes"?{
              discount:Number(row.offerDiscount),scope:row.offerScope==="incremental"?"incremental":"all",gifts:Number(row.offerGifts),
            }:undefined};
        }),
      };
      const response=await fetch("/api/cases/"+encodeURIComponent(id)+"/scenario?operation=case_lab",{
        method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({...input,selectedIndex,followup}),
      });
      const data=await response.json();
      if(!response.ok)throw new Error(data.error??"تعذر الحساب");
      setResult(data.result);
      if(data.run_id){setSaved(data.run_id);setSavedFollowup(followup);}
    }catch(e){setError(e instanceof Error?e.message:"تعذر الحساب");}
    finally{setBusy(false);}
  }

  return <section className="cc-panel">
    <h3>محاكاة بدائل القضية</h3>
    <p>{target?"أدخل البديل المعتمد بالاسم والنوع نفسيهما، وطابق أفق المحاكاة مع نافذة قياسه لحفظ توقع جديد.":"أدخل التقديرات ومراجعها والسعر والطلب المرتبط به. لحفظ نتيجة للاعتماد، طابق الأفق ويوم القياس مع نافذة القضية النهائية."}</p>
    <form onSubmit={event=>{event.preventDefault();void calculate();}}>
      <fieldset disabled={busy}>
        <div className="cc-grid2">
          <label>أفق المحاكاة بالأيام<input type="number" min="1" max="90" required value={horizon} onChange={e=>{setHorizon(e.target.value);invalidate();}}/></label>
          <label>السيولة المخصصة (د.ع)<input type="number" min="0" step="any" required value={cash} onChange={e=>{setCash(e.target.value);invalidate();}}/></label>
        </div>
        <label><input type="checkbox" checked={bridgeEnabled} onChange={e=>{setBridgeEnabled(e.target.checked);invalidate();}}/> تفسير تغير المساهمة من بيانات الخطة والفعلي</label>
        {bridgeEnabled&&<div className="cc-grid2">{(["plan","actual"] as const).map(period=><fieldset key={period}>
          <legend>{period==="plan"?"الخطة":"الفعلي"}</legend>
          {bridgeFields.map(([key,label])=><label key={key}>{label}<input type="number" min={key==="exchangeRate"?0.000001:0}
            max={key==="discount"?100:undefined} step={key==="units"?1:"any"} required={key!=="exchangeRate"}
            value={bridge[period][key]??""} onChange={e=>{setBridge({...bridge,[period]:{...bridge[period],[key]:e.target.value}});invalidate();}}/></label>)}
          <label>مرجع الفترة<input required value={bridge[period].source??""} onChange={e=>{setBridge({...bridge,[period]:{...bridge[period],source:e.target.value}});invalidate();}}/></label>
        </fieldset>)}</div>}
        {alternatives.map((row,index)=><fieldset key={index} className="cc-panel">
          <legend>{row.name}</legend>
          <div className="cc-grid2">
            <label>نوع البديل<select value={row.kind} disabled={index===0} onChange={e=>update(index,"kind",e.target.value)}>
              {Object.entries(labKinds).filter(([kind])=>index===0||kind!=="continue").map(([kind,title])=><option key={kind} value={kind}>{title}</option>)}
            </select></label>
            {descriptions.map(([key,title])=><label key={key}>{title}<input required maxLength={180} value={row[key]??""} onChange={e=>update(index,key,e.target.value)}/></label>)}
            {quantities.filter(([key])=>["likely","price","unitCost","stock","capacity","shelfLife"].includes(key)||
              row.kind!=="continue"&&["inbound","arrivalDay","intervention"].includes(key)).map(([key,title])=>
              <label key={key}>{title}<input required type="number" min="0" step="any" value={row[key]??""} onChange={e=>update(index,key,e.target.value)}/></label>)}
          </div>
          <details className="cc-details"><summary>افتراضات إضافية للطلب والمخزون والائتمان</summary><div className="cc-grid2">
            {quantities.filter(([key])=>!["likely","price","unitCost","stock","capacity","shelfLife","inbound","arrivalDay","intervention"].includes(key)).map(([key,title])=>
              <label key={key}>{title}<input type="number" min="0" max={["coldLoss","collectionRate","creditLoss"].includes(key)?100:undefined}
                step="any" value={row[key]??""} onChange={e=>update(index,key,e.target.value)}/></label>)}
            {row.kind==="continue"&&quantities.filter(([key])=>["inbound","arrivalDay","intervention"].includes(key)).map(([key,title])=>
              <label key={key}>{title}<input type="number" min="0" step="any" value={row[key]??""} onChange={e=>update(index,key,e.target.value)}/></label>)}
            <label>مرجع العميل عند تحليل الائتمان<input maxLength={180} value={row.customer??""} onChange={e=>update(index,"customer",e.target.value)}/></label>
            <label><input type="checkbox" checked={row.queueEnabled==="yes"}
              onChange={e=>update(index,"queueEnabled",e.target.checked?"yes":"")}/> محاكاة طابور وردية</label>
            {row.queueEnabled==="yes"&&<fieldset className="cc-grid2"><legend>وصول متساوٍ خلال الفترة وخدمة حسب أسبقية الوصول</legend>
              {queueFields.map(([key,label])=><label key={key}>{label}
                <input required type="number" min={key==="arrivalMinutes"?0:key==="serviceMinutes"?0.1:1}
                  step={key==="serviceMinutes"||key==="arrivalMinutes"?"any":1}
                  value={row["queue_"+key]??""} onChange={e=>update(index,"queue_"+key,e.target.value)}/>
              </label>)}
            </fieldset>}
            <label>المورد<input maxLength={180} value={row.supplier??""} onChange={e=>update(index,"supplier",e.target.value)}/></label>
            <label>احتمال تأخر التوريد %<input type="number" min="0" max="100" step="any" value={row.delayChance} onChange={e=>update(index,"delayChance",e.target.value)}/></label>
            <label>أيام التأخر الإضافية<input type="number" min="0" max="90" value={row.delayDays} onChange={e=>update(index,"delayDays",e.target.value)}/></label>
            <label>السعر المرصود للمنافس<input type="number" min="0" step="any" value={row.competitorPrice??""} onChange={e=>update(index,"competitorPrice",e.target.value)}/></label>
            <label>رمز المخزون المشترك عند التعارض<input value={row.stockPool??""} onChange={e=>update(index,"stockPool",e.target.value)}/></label>
            <label>وحدات المخزون المشترك المخصّصة (اختياري)<input type="number" min="0" value={row.poolUnits??""} onChange={e=>update(index,"poolUnits",e.target.value)}/></label>
            <label>الفرع المستلم عند التعارض<input value={row.recipient??""} onChange={e=>update(index,"recipient",e.target.value)}/></label>
          </div>
          {(row.kind==="transfer"||row.kind==="redistribution")&&<>
            <label><input type="checkbox" checked={row.donorEnabled==="yes"} onChange={e=>update(index,"donorEnabled",e.target.checked?"yes":"no")}/> تطبيق حد تغطية المانح</label>
            {row.donorEnabled==="yes"&&<div className="cc-grid2">{donorFields.map(([key,label])=>{
              const numeric=key==="available"||key==="dailyDemand"||key==="minimumDays";
              return <label key={key}>{label}<input required type={numeric?"number":"text"} min={key==="dailyDemand"?0.000001:0}
                step={key==="dailyDemand"?"any":1} value={row["donor_"+key]??""} onChange={e=>update(index,"donor_"+key,e.target.value)}/></label>;
            })}</div>}
          </>}
          {row.kind==="offer"&&<>
            <label><input type="checkbox" checked={row.offerEnabled==="yes"} onChange={e=>update(index,"offerEnabled",e.target.checked?"yes":"no")}/> حساب نقطة تعادل الخصم والهدايا</label>
            {row.offerEnabled==="yes"&&<div className="cc-grid2">
              <label>خصم الوحدة بالدينار<input required type="number" min="0" step="any" value={row.offerDiscount??""} onChange={e=>update(index,"offerDiscount",e.target.value)}/></label>
              <label>نطاق الخصم<select value={row.offerScope??"all"} onChange={e=>update(index,"offerScope",e.target.value)}><option value="all">كل الوحدات المباعة</option><option value="incremental">الوحدات فوق مبيعات الاستمرار</option></select></label>
              <label>وحدات الهدايا من رصيد البداية<input required type="number" min="0" value={row.offerGifts??""} onChange={e=>update(index,"offerGifts",e.target.value)}/></label>
              <small>أدخل سعر الوحدة قبل الخصم وكلفة التفعيل في خانة كلفة التدخل.</small>
            </div>}
          </>}
          </details>
          {index>0&&alternatives.length>2&&<button type="button" className="cc-btn" onClick={()=>{setAlternatives(items=>items.filter((_,i)=>i!==index));invalidate();}}>إزالة البديل</button>}
        </fieldset>)}
        <button type="button" className="cc-btn" disabled={alternatives.length>=7} onClick={()=>{setAlternatives([...alternatives,draft("operations")]);invalidate();}}>أضف بديلًا</button>
        <button type="submit" className="cc-btn">{busy?"جارٍ الحساب…":"قارن البدائل"}</button>
      </fieldset>
    </form>
    {error&&<p role="alert">{error}</p>}
    {result&&<section aria-label="نتائج محاكاة البدائل">
      <p>الأثر الإضافي مقارنة بالاستمرار. النطاق من المئين 10 إلى 90، ويعكس افتراضات الطلب وتأخر التوريد المدخلة.</p>
      {result.contributionBridge&&<ContributionWaterfall bridge={result.contributionBridge}/>}
      {result.requiresPortfolio&&<p role="status">يوجد تنازع على مخزون مشترك. قارن طلبات الفروع في حساب المحفظة قبل اعتماد التحويل. <a href={"/mind-lab?case="+encodeURIComponent(id)+"&operation=portfolio"}>افتح محفظة الفروع</a></p>}
      {result.portfolio&&<section className="cc-panel">
        <h4>اقتراح محفظة الفروع</h4>
        <p>{result.portfolio.indices.map(index=>result.options[index].name).join("، ")||"لا يوجد تخصيص مجدٍ ضمن القيود"}</p>
        <p>الأثر الإضافي المجمع {money(result.portfolio.impact)} · السيولة {money(result.portfolio.capital)} · النقل {money(result.portfolio.transport)} · فاقد المانحين {money(result.portfolio.donorLoss)}</p>
        <p>يجمع الاقتراح آثار طلبات الفروع المدخلة، ويفترض عدم تداخلها وملاءمة خط أساس الاستمرار لكل فرع. راجع هذه الفرضية في المحفظة قبل اعتماد التخصيص.</p>
      </section>}
      {result.requiresPortfolio&&!result.portfolio&&<p>لإظهار اقتراح محفظة، وحّد بيانات تغطية المانح أو الرصيد المشترك لكل طلبات المخزون نفسه.</p>}
      <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="تمرير جدول المقارنة">
        <table className="sezar-table">
          <caption>مقارنة البدائل خلال {horizon} أيام</caption>
          <thead><tr>
            <th scope="col">البديل</th>
            <th scope="col">الوحدات المباعة المتوقعة</th>
            <th scope="col">الكلفة / السيولة</th>
            <th scope="col">صافي المساهمة المتوقع</th>
            <th scope="col">الأثر مقارنة بالاستمرار</th>
            <th scope="col">نطاق الأثر</th>
            <th scope="col">قابلية التنفيذ</th>
            <th scope="col">الجدوى المالية</th>
            <th scope="col">الإجراء</th>
          </tr></thead>
          <tbody>{result.options.map(option=><tr key={option.index}>
            <th scope="row">{option.name}{result.preferred===option.index&&option.kind!=="continue"&&<small className="block">الأعلى أثرًا ضمن القيود</small>}</th>
            <td>{numberFormat.format(option.expectedSales)}</td>
            <td>{money(option.cost)} / {money(option.capitalNeeded)}</td>
            <td>{money(option.expectedContribution)}</td>
            <td>{money(option.expectedImpact)}</td>
            <td>{money(option.low)} إلى {money(option.high)}</td>
            <td>{option.blockers.length?<ul>{option.blockers.map(blocker=><li key={blocker}>{blockerLabels[blocker]}</li>)}</ul>:"قابل للتنفيذ ضمن القيود المدخلة"}</td>
            <td>{viabilityLabels[option.viability]}</td>
            <td>{target?
              (option.name===target.name&&option.kind===target.kind&&<button type="button" className="cc-btn" disabled={busy} onClick={()=>void calculate(option.index,true)}>احفظ تحديث التوقع</button>):
              option.blockers.length?"—":
              <button type="button" className="cc-btn" disabled={busy} aria-label={"احفظ البديل للمراجعة: "+option.name} onClick={()=>void calculate(option.index)}>احفظ البديل للمراجعة</button>}</td>
          </tr>)}</tbody>
        </table>
      </div>
      {result.preferred!==null&&result.options[result.preferred].kind==="continue"&&<p>الاستمرار هو المرجع المفضل؛ لا يوجد تدخل قابل للتنفيذ بأثر موجب.</p>}
      {result.preferred===null&&<p>لم يظهر بديل قابل للتنفيذ بأثر موجب، وخط الأساس نفسه مقيّد.</p>}
      {result.options.map(option=><article key={option.index} className="cc-panel">
        <details><summary>{option.name} · الافتراضات وتفسير الحساب</summary>
          <p>{option.executor} · قياس في اليوم {option.measureDay} · المرجع {option.reference}</p>
          <p>{option.assumption}</p>
          <p>وسيط الأثر {money(option.central)} · احتمال أثر سلبي {numberFormat.format(option.lossProbability*100)}٪</p>
          <p>صافي المساهمة = هامش المبيعات − كلفة التدخل والنقل والتبريد − التلف − فاقد المانح − تعثر الذمم.</p>
          <p>هامش المبيعات {money(option.details.margin)} · فاقد المانح {money(option.donorLoss)} · التلف {money(option.details.waste)} · خسارة الائتمان {money(option.details.lostCredit)} · التحصيل {money(option.details.collection)}</p>
          <p>الوحدات المخدومة {numberFormat.format(option.details.served)} · المتبقية في الطابور {numberFormat.format(option.details.backlog)} · ذروة الطابور {numberFormat.format(option.details.peakBacklog)}</p>
          {(option.kind==="transfer"||option.kind==="redistribution")&&(option.coverage?
            <p>تغطية {option.coverage.branch} للصنف {option.coverage.sku}: {numberFormat.format(option.coverage.before)} يوم قبل التحويل، و{numberFormat.format(option.coverage.after)} بعده. الحد الأدنى {option.coverage.minimumDays} أيام، والسقف {numberFormat.format(option.coverage.transferable)} وحدة. المرجع {option.coverage.source}.</p>:
            <p>بيانات طلب المانح وحد التغطية غير مدخلة.</p>)}
          {option.breakEven&&<p>نقطة التعادل مقارنة بالاستمرار: {option.breakEven.requiredUnits===null?"الهامش لا يكفي لبلوغ التعادل":
            numberFormat.format(option.breakEven.requiredUnits)+" وحدة إجمالاً ("+numberFormat.format(option.breakEven.additionalUnits??0)+" إضافية)"}. السقف القابل للبيع {numberFormat.format(option.breakEven.capacity)} وحدة.
            {option.breakEven.status==="capacity-limit"?" السقف لا يكفي لبلوغ التعادل.":""} يفترض الرقم ثبات التكاليف والفواقد المقدّرة. {option.breakEven.requiredUnits!==null&&option.breakEven.requiredUnits>option.expectedSales?"المبيعات المتوقعة أدنى من حد التعادل.":""}</p>}
          {option.breakEven&&<p>كلفة الخصم {money(option.details.discount)} · كلفة الهدايا {money(option.details.giftCost)}</p>}
          {option.customer&&<p>العميل المرجعي · {option.customer}</p>}
          {option.shiftQueue&&<p>محاكاة الوردية · اكتمل {option.shiftQueue.completed} · بقي {option.shiftQueue.remaining}
            {" "}منها {option.shiftQueue.unstarted} لم تبدأ · متوسط انتظار الطلبات التي بدأت {option.shiftQueue.averageWait===null?"غير متاح":numberFormat.format(option.shiftQueue.averageWait)+" دقيقة"}
            {" "}· استخدام المحطات {numberFormat.format(option.shiftQueue.utilization*100)}٪. استخدم النتائج لمراجعة السعة اليومية المدخلة.</p>}
          {option.supplier&&<p>المورد · {option.supplier} · احتمال تأخر {numberFormat.format(option.delayChance*100)}٪ لمدة {option.delayDays} يومًا إضافيًا</p>}
          {option.priceGap!==null&&<p>فرق سعر الوحدة عن السعر المرصود للمنافس {money(option.priceGap)}</p>}
          <ol>{option.branches.map((branch,i)=><li key={i}>{["طلب منخفض","طلب أرجح","طلب مرتفع"][i]} · {numberFormat.format(branch.dailyDemand)} وحدة/يوم · أثر {money(branch.impact)}</li>)}</ol>
        </details>
      </article>)}
    </section>}
    {saved&&<p role="status">حُفظ التشغيل {saved.slice(0,8)} داخل القضية. {savedFollowup?"يظهر في متابعة الهدف المعتمد.":"افتح سجلها لاختياره عند الاعتماد."}</p>}
  </section>;
}
