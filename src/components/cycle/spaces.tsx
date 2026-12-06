"use client";

import {projectedGap} from "@/lib/cycle/domain";
import {CaseSimulation} from "../dcb/screens/decision-core";
import {useDcb} from "@/lib/dcb/store";
import {allowed} from "@/lib/access/policy";
import { DataBars } from "@/components/dcb/analytics";
import { useState, type FormEvent } from "react";
import { ArrowUpLeft, TriangleAlert, Target, MapPin, TrendingDown, TrendingUp, Clock3 } from "lucide-react";
import {schedule,finalWindow, cities, displayOutcome, loss, netLoss, offerNet, outlet, stages, terminal, topics, urgent, zoneSize, type Case, type Role, type Visit } from "@/lib/cycle/domain";
import { Badge, Button, CaseList, Header, Panel, dateText, money, n, useOpenCase, ranking, type Send } from "./ui";

export function War({cases,today}:{cases:Case[];today:string}) {
  const openCase=useOpenCase();
  const active=ranking(cases.filter(c=>!terminal(c)&&c.topic!=="offer"));
  const hot=active.filter(c=>urgent(c,today)).slice(0,3);
  const focus=hot[0]||active[0];
  const pending=ranking(cases.filter(c=>["proposed","approved"].includes(c.stage))).slice(0,5);
  const chances=cases.filter(c=>c.topic==="offer"&&!terminal(c)).sort((a,b)=>b.expected-a.expected).slice(0,5);
  const delta=active.filter(c=>c.topic==="sales").reduce((sum,c)=>sum+c.actual-c.previousActual,0);
  return <>
    <Header title="غرفة القيادة" summary="أولويات اليوم من سجل قرار واحد."/>
    {focus&&<section className="cc-hero">
      <div className="cc-hero-copy">
        <Badge tone="red"><TriangleAlert size={14}/> {hot.length?"يتطلب تدخلاً الآن":"أعلى فجوة اليوم"}</Badge>
        <h2>{money(loss(focus))} فجوة اليوم في {focus.city}</h2>
        <p>{focus.title}. {focus.topic==="sales"?`فجوة المساهمة المقدّرة ${money(netLoss(focus))}، وتصل فجوة الإيراد إلى ${money(loss(focus)*7)} خلال أسبوع إذا استمرت الوتيرة.`:"تأتي قيمة الفجوة من سجل المجال المقدّر. افتح القضية لمراجعة السبب والإجراء."}</p>
        <Button action={()=>openCase(focus.id)}>افتح قرار المعالجة <ArrowUpLeft size={16}/></Button>
      </div>
      <div className="cc-hero-side">
        <span>التغيّر منذ أمس</span><strong>{delta<0?<TrendingDown size={25}/>:<TrendingUp size={25}/>} {money(delta)}</strong>
        <small>الفرق في إيراد القضايا المفتوحة مقارنة بلقطة أمس</small>
      </div>
    </section>}
    <div className="cc-grid2 cc-war">
      <Panel title="ما الذي يحترق؟" tail={<Badge tone="red">{n(hot.length)} أولوية</Badge>}><CaseList items={hot} today={today}/></Panel>
      <Panel title="قرارات تنتظر توقيعك" tail={<Badge>{n(pending.length)}</Badge>}><CaseList items={pending} today={today}/></Panel>
    </div>
    <DataBars title="أكبر الفجوات المالية في القضايا المفتوحة" unit="مليون د.ع • حسب مرجع كل قضية"
      source="سجل القضايا المفتوحة • الحالات التجارية والمالية المعروضة" rows={active.slice(0,5).map(c=>({
        id:c.id,label:c.city+" • "+c.product,value:loss(c)/1e6,tone:urgent(c,today)?"risk":"watch",action:()=>openCase(c.id),
      }))}/>
    <Panel title="فرص تستحق القرار" tail={<Target size={19}/>}><CaseList items={chances} today={today}/></Panel>
  </>;
}

const queries=[{label:"ما أخطر انحراف الآن؟",topic:"risk"},{label:"أي عرض مقاس يستحق التكرار؟",topic:"offer"},{label:"ماذا لو استمر الوضع؟",topic:"forecast"},{label:"لماذا تراجعت المبيعات؟",topic:"sales"},{label:"أين تتعطل تغطية السوق؟",topic:"coverage"},
  {label:"ما أخطر تأخر في التحصيل؟",topic:"cash"},{label:"ما الدفعة التي تحتاج تدخلاً؟",topic:"stock"}] as const;
function topicFrom(q:string) {
  if(/أخطر انحراف|أعلى خسارة/.test(q))return "risk";
  if(/استمر|ماذا لو/.test(q))return "forecast";
  if(/تحصيل|سيول|ذمم|مديون|دين/u.test(q))return "cash";
  if(/تغطية|زيار|مندوب/u.test(q))return "coverage";
  if(/صلاح|مخزون|دفعة/u.test(q))return "stock";
  if(/مبيع|تراجع|نزل|المنافس/u.test(q))return "sales";
  if(/عرض|حمل|خصم/u.test(q))return "offer";
  return undefined;
}
export function Ask({cases}:{cases:Case[]}) {
  const openCase=useOpenCase();
  const hour=Number(new Intl.DateTimeFormat("en-GB",{hour:"2-digit",hourCycle:"h23",timeZone:"Asia/Baghdad"}).format(new Date()));
  const monthEnd=Number(new Intl.DateTimeFormat("en",{day:"numeric",timeZone:"Asia/Baghdad"}).format(new Date()))>=25;
  const preferred=monthEnd?"cash":hour<12?"sales":"coverage";
  const suggested=[...queries].sort((a,b)=>Number(b.topic===preferred)-Number(a.topic===preferred));
  const [question,setQuestion]=useState("");
  const [asked,setAsked]=useState<string>(suggested[0].label);
  const user=useDcb(s=>s.account);
  const topic=topicFrom(asked);
  const city=cities.find(city=>asked.includes(city.name))?.name;
  const zone=cases.find(c=>asked.includes(c.zone))?.zone;
  const scope=cases.filter(c=>(!city||city===c.city)&&(!zone||zone===c.zone));
  const repeat=topic==="offer"&&/تكرار|التكرار|نكرر/.test(asked);
  const selected=repeat?scope.filter(c=>c.offer&&c.stage==="closed"&&(displayOutcome(c)??0)>0).sort((a,b)=>displayOutcome(b)!-displayOutcome(a)!)[0]:
    ranking(scope.filter(c=>!terminal(c)&&(c.topic===topic||topic==="risk"||topic==="forecast"&&c.topic==="sales")))[0];
  return <>
    <Header title="اسأل سيزار" summary="اسأل عن سبب الانحراف أو الخطوة التالية."/>
    <p className="cc-muted">مطابقة موضوعية موجهة على القضايا المفتوحة — موضوع + موقع. ليست محادثة.</p>
    <Panel><div className="cc-actions">{suggested.map(q=><button type="button" key={q.topic} onClick={()=>{setAsked(q.label);setQuestion(q.label);}} className="cc-chip">{q.label}</button>)}</div>
      <form className="cc-inline" onSubmit={e=>{e.preventDefault();if(question.trim())setAsked(question.trim());}}>
        <label className="cc-grow"><span className="sr-only">سؤالك</span><input required maxLength={240} placeholder="مثال: لماذا نزلت المبيعات في البصرة؟" value={question} onChange={e=>setQuestion(e.target.value)}/></label>
        <Button>اسأل</Button>
      </form>
    </Panel>
    {repeat&&!selected?<Panel>لا يوجد عرض مغلق بأثر موجب ومقاس ضمن النطاق المحدد.</Panel>:selected?<section className="cc-panel cc-answer">
      <div className="cc-answer-top"><Badge tone="green">من سجل القضية {selected.id}</Badge><h2>{selected.title} · {money(selected.topic==="offer"?selected.expected:loss(selected))}</h2><p>{asked}</p>{repeat&&<p>الأثر المقاس {money(displayOutcome(selected)!)} · {selected.measures.at(-1)?.source}</p>}{topic==="forecast"&&<p>{selected.periodDays?`إذا استمر معدل الرصد الحالي، تبلغ فجوة الإيراد في أسبوع ${money(projectedGap(selected,7)??0)}.`:"فترة الرصد غير محددة لحساب إسقاط أسبوعي."}</p>}</div>
      <div className="cc-evidence-trio"><div><span>الأساس</span><strong>{money(selected.baseline)}</strong></div><div><span>الفعلي</span><strong>{money(selected.actual)}</strong></div><div><span>{selected.topic==="sales"&&!selected.legacy?"فجوة المساهمة":"فرق الأساس والفعلي"}</span><strong>{money(selected.topic==="sales"&&!selected.legacy?netLoss(selected):loss(selected))}</strong></div></div>
      <ol className="cc-proofs">{[...selected.proofs].sort((a,b)=>b.effect-a.effect).slice(0,3).map(p=><li key={p.source}><div><b>{p.label}</b><p>{p.source}</p></div><span>{p.effect?money(p.effect):p.metric}<small>{p.effect?"تخصيص تقديري":"دليل مرجعي"}</small></span></li>)}</ol>
      <div className="cc-answer-bottom"><h3>الحل التالي</h3><p>{selected.plan}</p><p>الكلفة {money(selected.budget)} · {selected.legacy?"المبيعات اليومية المستهدفة":"العائد الصافي المستهدف"} {money(selected.expected)} · {n(selected.duration)} أيام</p>
      {user&&allowed(user,"core")&&["sales","stock","offer"].includes(selected.topic)&&<CaseSimulation key={selected.id} id={selected.id} operation={selected.topic==="offer"?"pricing":selected.topic==="stock"?"transfer":"demand"}/>}
      <p>سؤال متابعة · <button className="cc-text-action" onClick={()=>{setAsked("ماذا لو استمر الوضع في "+selected.city+"؟");setQuestion("");}}>ماذا لو استمرت الفجوة في {selected.city}؟</button></p>
      <Button action={()=>openCase(selected.id)}>افتح القضية للتكليف <ArrowUpLeft size={16}/></Button></div>
    </section>:<Panel><p className="cc-muted">هل تقصد المبيعات أم المخزون أم التحصيل؟ اختر المجال أعلاه أو أضف اسم المدينة لتحديد القضية.</p></Panel>}
  </>;
}

export function Deviations({cases,today,role}:{cases:Case[];today:string;role:Role}) {
  const [filter,setFilter]=useState("all");
  const [query,setQuery]=useState("");
  const filtered=ranking(cases.filter(c=>!terminal(c)&&c.topic!=="offer"&&(filter==="all"||(filter==="red"?urgent(c,today):c.stage===filter))&&
    (c.title+" "+c.city+" "+c.product).includes(query.trim()))).sort((a,b)=>Number(urgent(b,today))-Number(urgent(a,today)));
  return <>
   <Header title="مركز الانحرافات" summary="عالج الأعلى كلفة أولاً. القضية المفتوحة ثلاثة أيام تصعد تلقائياً في الطابور."/>
   <Panel title="طابور المعالجة" tail={<Badge>{n(role==="gm"?Math.min(filtered.length,5):filtered.length)} قضايا</Badge>}>
     <div className="cc-inline"><label className="cc-grow"><span className="sr-only">ابحث عن قضية</span><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="ابحث باسم المدينة أو الصنف"/></label>
       <label><span className="sr-only">الحالة</span><select value={filter} onChange={e=>setFilter(e.target.value)}>
         <option value="all">كل القضايا المفتوحة</option><option value="red">عاجلة</option>
         <option value="assigned">قيد التنفيذ</option><option value="impact">بانتظار الأثر</option></select></label></div>
     <CaseList items={filtered} today={today} limit={role==="gm"?5:filtered.length}/>
   </Panel>
  </>;
}

const maps={sales:"المبيعات",coverage:"التغطية",cash:"التحصيل",rivals:"المنافسون"} as const;
const markerTone=(value:number,key:keyof typeof maps)=>key==="rivals"?(value>=7?"danger":value>=4?"watch":"ok"):value>=(key==="sales"?100:90)?"ok":value>=(key==="sales"?85:75)?"watch":"danger";
export function Market({cases,today}:{cases:Case[];today:string}) {
  const openCase=useOpenCase();
  const [index,setIndex]=useState(5);
  const [zone,setZone]=useState(0);
  const [page,setPage]=useState(0);
  const [layer,setLayer]=useState<keyof typeof maps>("sales");
  const city=cities[index];const size=zoneSize(city.shops,zone);
  const score=(a:typeof cities[number])=>{
    const found=cases.find(c=>c.city===a.name&&!c.legacy&&layer!=="coverage"&&c.topic===layer&&c.baseline>0);
    return found?{value:Math.round(100*found.actual/found.baseline),source:found.id}:{value:a[layer],source:"طبقة السوق التجريبية"};
  };
  const scoreForCity=score(city);
  const focus=ranking(cases.filter(c=>c.city===city.name&&!terminal(c)));
  const selection=Array.from({length:Math.min(8,size-page*8)},(_,i)=>outlet(index,zone,page*8+i));
  return <>
    <Header title="خريطة السوق" summary="اختر طبقة ثم مدينة لرؤية المناطق وقضية التدخل. شبكة عرض تحاكي 50 ألف نقطة بيع."/>
    <div className="cc-actions">{Object.entries(maps).map(([key,label])=><button key={key} type="button" className={"cc-chip "+(key===layer?"current":"")}
      aria-pressed={key===layer} onClick={()=>setLayer(key as keyof typeof maps)}>{label}</button>)}</div>
    <div className="cc-grid2">
     <Panel title="العراق" tail={<Badge>مخطط تقريبي</Badge>}>
       <div className="cc-map" dir="ltr"><div className="cc-iraq"/>{cities.map((item,i)=><button type="button" key={item.name}
         style={{left:`${item.x}%`,top:`${item.y}%`}} aria-pressed={index===i}
         className={"cc-map-marker "+markerTone(score(item).value,layer)}
         onClick={()=>{setIndex(i);setZone(0);setPage(0);}}><span/><b>{item.name}</b></button>)}</div>
       <p className="cc-muted"><i className="cc-dot ok"/> ضمن الهدف <i className="cc-dot watch"/> يحتاج متابعة <i className="cc-dot danger"/> خطر</p>
     </Panel>
     <Panel title={city.name} tail={<MapPin size={20}/>}>
       <div className="cc-evidence-trio"><div><span>{maps[layer]}</span><strong>{n(scoreForCity.value)}{layer==="rivals"?" رصد":"٪"}</strong></div>
        <div><span>منافذ السيناريو</span><strong>{n(city.shops)}</strong></div><div><span>أولوية المدينة</span><strong>{focus[0]?money(loss(focus[0])):"—"}</strong></div></div>
       <p className="cc-muted">المصدر {scoreForCity.source}</p>
       <div className="cc-actions">{city.zones.map((item,i)=><button key={item} type="button" className={"cc-chip "+(zone===i?"current":"")}
         aria-pressed={zone===i} onClick={()=>{setZone(i);setPage(0);}}>{item}</button>)}</div>
       <details className="cc-details"><summary>عملاء {city.zones[zone]} · {n(size)} نقطة</summary>
         <ul className="cc-proofs">{selection.map(client=><li key={client.id}><div><b>{client.name}</b><p>{client.id} · {client.route} · آخر زيارة {n(client.last)} أيام</p></div><span>{money(client.monthly)}</span></li>)}</ul>
         <div className="cc-actions"><Button secondary disabled={page===0} action={()=>setPage(page-1)}>السابق</Button><Button secondary disabled={(page+1)*8>=size} action={()=>setPage(page+1)}>التالي</Button></div>
       </details>
       {focus[0]&&<div className="cc-actions"><Button action={()=>openCase(focus[0].id)}>افتح قرار {city.name}</Button></div>}
     </Panel>
    </div>
    <DataBars title="مقارنة المدن حسب طبقة الخريطة" unit={layer==="rivals"?"عدد حالات الرصد":"نسبة الإنجاز أو التغطية (%)"}
      source={layer==="sales"||layer==="cash"?"طبقة السوق وسجل القضايا عند توفر المرجع":"طبقة السوق التجريبية"}
      rows={cities.map((item,i)=>({id:item.name,label:item.name,value:score(item).value,
        tone:markerTone(score(item).value,layer)==="danger"?"risk":markerTone(score(item).value,layer)==="watch"?"watch":"success",
        action:()=>{setIndex(i);setZone(0);setPage(0);},
      }))}/>
    <Panel title="قضايا المدينة"><CaseList items={focus} today={today} limit={5}/></Panel>
  </>;
}

export function Execution({visits,role,send,busy}:{visits:Visit[];role:Role;send:Send;busy:boolean}) {
  const [city,setCity]=useState("البصرة");const [picked,setPicked]=useState<string|null>(null);
  const plan=visits.filter(v=>v.city===city).sort((a,b)=>b.risk-a.risk||a.id.localeCompare(b.id)).slice(0,15);
  const current=plan.find(v=>v.id===picked)||plan[0];const [noSale,setNoSale]=useState(false);
  function proof(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();const data=new FormData(e.currentTarget);
    void send({action:"visit-proof",id:current.id,source:data.get("source"),sold:noSale?0:Number(data.get("sold")),reason:data.get("reason")});
  }
  return <>
    <Header title="التنفيذ الميداني" summary="خطة أحمد الساعدي. أولوية الزيارة تُرتّب بقيمة البيع المعرّضة والذمة ومدة غياب الزيارة."/>
    <div className="cc-inline"><label>المدينة<select value={city} onChange={e=>{setCity(e.target.value);setPicked(null);setNoSale(false);}}>{[...new Set(visits.map(v=>v.city))].map(x=><option key={x}>{x}</option>)}</select></label>
      {role==="sales"&&<Button action={()=>void send({action:"visits-assign",city})} disabled={busy||!plan.some(v=>!v.assigned)}>كلّف خطة زيارات اليوم</Button>}
    </div>
    <div className="cc-grid2">
      <Panel title={`خطة اليوم · ${n(plan.length)} زيارة`}><ol className="cc-list">{plan.map((v,i)=><li key={v.id}>
       <button type="button" className={"cc-case-row "+(current?.id===v.id?"selected":"")} onClick={()=>{setPicked(v.id);setNoSale(false);}}>
        <span className="cc-rank">{n(i+1)}</span><span className="cc-row-main"><b>{v.customer}</b><small>{v.sold?"أُغلقت ببيع":v.proof?"زيارة بلا بيع · متابعة":v.assigned?"مكلّفة":"جاهزة للتكليف"}</small></span>
        <span className="cc-row-num">{money(v.risk)}<small>أولوية مالية تقديرية</small></span></button></li>)}</ol></Panel>
      {current&&<Panel title={current.customer}>
        <p>{current.reason}</p><div className="cc-evidence-trio"><div><span>آخر زيارة</span><strong>{n(current.last)} أيام</strong></div><div><span>الذمة</span><strong>{money(current.debt)}</strong></div><div><span>بيع معرّض</span><strong>{money(current.value)}</strong></div></div>
        <h3>ماذا تقول؟</h3><blockquote>{current.script}</blockquote>
        {current.proof&&<p className="cc-muted">الدليل {current.proof} · {current.sold?money(current.sold):(`لا بيع · ${current.noSale}`)}</p>}
        {role==="sales"&&current.assigned&&!current.sold&&<form className="cc-form" key={current.id} onSubmit={proof}>
          <label>نتيجة الزيارة<select value={noSale?"no":"yes"} onChange={e=>setNoSale(e.target.value==="no")}><option value="yes">بيع مثبت</option><option value="no">زيارة بلا بيع</option></select></label>
          {noSale?<label>سبب عدم البيع<input name="reason" maxLength={250} required/></label>:<label>قيمة البيع د.ع<input type="number" name="sold" min="1" required/></label>}
          <label>مرجع الزيارة أو الفاتورة<input name="source" maxLength={250} required/></label><Button disabled={busy}>سجّل نتيجة الزيارة</Button>
        </form>}
      </Panel>}
    </div>
  </>;
}

export function Offers({cases}:{cases:Case[]}) {
  const openCase=useOpenCase();
 const offers=cases.filter(c=>c.offer);
 return <><Header title="محرك العروض التجارية" summary="قارن الاستثمار المتوقع، تابع التنفيذ، وارجع للنتائج المسجلة قبل تكرار العرض."/>
  <DataBars title="مساهمة العروض المتوقعة مقابل كلفتها" unit="مليون د.ع" reference="الشرطة تمثّل كلفة العرض"
    source="تقدير ما قبل التنفيذ في سجل العروض"
    rows={offers.map(c => { const offer=c.offer!; const net=offerNet(offer); return {
      id:c.id,label:c.title,value:net/1e6,target:(offer.directCost+offer.discountCost)/1e6,
      tone:net<0?"risk":"success",action:()=>openCase(c.id),
    }; })}/>
  <div className="cc-grid2">{offers.map(c=>{
   const o=c.offer!;const past=displayOutcome(c),net=offerNet(o);
   const phase=c.stage==="rejected"?"موقوف أو مرفوض":c.stage==="closed"?"بعد العرض":c.stage==="assigned"||c.stage==="impact"?"أثناء العرض":"قبل العرض";
   const recorded=offers.filter(x=>x.id!==c.id&&x.city===c.city&&x.offer?.channel===o.channel&&x.measures.at(-1)?.offset===finalWindow(x));
   const successful=recorded.filter(x=>(displayOutcome(x)??0)>0).length;
   return <Panel key={c.id}><div className="cc-offer-top"><Badge tone={net>0?"green":"amber"}>{phase}</Badge><span>{c.city} · {o.channel}</span></div>
    <h2>{c.title}</h2><div className="cc-evidence-trio"><div><span>الكلفة</span><strong>{money(o.directCost+o.discountCost)}</strong></div><div><span>وحدات إضافية</span><strong>{n(o.increasedUnits)}</strong></div><div><span>{past==null?"مساهمة صافية متوقعة":"الأثر الصافي المقاس"}</span><strong>{money(past??net)}</strong></div></div>
    <p>{recorded.length?`سجّل ${n(successful)} من ${n(recorded.length)} عروض مقاسة أثراً موجباً في المدينة والقناة.`:
      `تجارب مرجعية ناجحة ${n(o.passed)} من ${n(o.sample)}.`}</p>
    <p className="cc-muted">{stages[c.stage]} · {c.tasks.find(t=>t.role==="marketing")?.owner} · {dateText(c.tasks[0].due)}</p>
    <div className="cc-actions"><Button action={()=>openCase(c.id)}>{phase==="بعد العرض"?"راجع القياس":"افتح قرار العرض"} <ArrowUpLeft size={15}/></Button></div>
   </Panel>;
  })}</div></>;
}

export function Learning({cases,today,role}:{cases:Case[];today:string;role:Role}) {
  const openCase=useOpenCase();
 const records=cases.filter(c=>c.measures.length||c.stage==="rejected").sort((a,b)=>(b.measures.at(-1)?.at||b.opened).localeCompare(a.measures.at(-1)?.at||a.opened));
 const comparable=cases.filter(c=>c.stage==="closed"&&c.measures.length);
 const match=cases.filter(c=>!terminal(c)&&c.offer).flatMap(current=>
   comparable.filter(prev=>prev.city===current.city&&prev.product===current.product&&prev.offer?.channel===current.offer?.channel&&
     (displayOutcome(prev)??0)<0).map(prev=>({warning:current,precedent:prev}))).sort((a,b)=>
       (displayOutcome(a.precedent)??0)-(displayOutcome(b.precedent)??0))[0];
 const warning=match?.warning,precedent=match?.precedent;
 return <><Header title="الذاكرة والتعلّم" summary="ارجع إلى الأثر المسجّل قبل اعتماد خطة تكرر نمطاً سابقاً."/>
   {warning&&precedent&&<section className="cc-hero"><div className="cc-hero-copy"><Badge tone="amber"><TriangleAlert size={15}/> تشابه يحتاج مراجعة</Badge>
      <h2>عرض {warning.offer?.channel} في {warning.city} له سابقة خاسرة</h2><p>سجل {precedent.id} أثراً صافياً قدره {money(displayOutcome(precedent)??0)} في المدينة والقناة نفسيهما. التشابه إشارة لمراجعة القرار.</p>
      <Button action={()=>openCase(warning.id)}>راجع قرار العرض الحالي</Button></div></section>}
   <DataBars title="تحقق الهدف في القضايا المقاسة" unit="% من مستهدف القضية" reference="الشرطة تمثّل 100% من الهدف"
     source="آخر قياس مستقل لكل قضية لها هدف موجب"
     rows={records.filter(c=>c.expected>0&&displayOutcome(c)!=null).slice(0,5).map(c=>{
       const rate=(displayOutcome(c)??0)/c.expected*100;
       return {id:c.id,label:c.title,value:rate,target:100,tone:rate<0?"risk":rate<100?"watch":"success",action:()=>openCase(c.id)};
     })}/>
   <Panel title="سجل الأثر والإغلاق"><ul className="cc-list">{records.slice(0,role==="gm"?5:records.length).map(c=><li key={c.id}>
    <button type="button" className="cc-case-row" onClick={()=>openCase(c.id)}><span className="cc-row-main"><b>{c.title}</b><small>{c.measures.at(-1)?.source||stages[c.stage]} · {dateText(c.measures.at(-1)?.at||today)}</small></span>
     <span className="cc-row-num">{displayOutcome(c)==null?"مرفوض":money(displayOutcome(c)!)}</span><ArrowUpLeft size={16}/></button>
   </li>)}</ul></Panel>
   <Panel title="أنماط موثقة في العينة"><div className="cc-evidence-trio"><div><span>قياس صافٍ موجب</span><strong>{n(comparable.filter(c=>(displayOutcome(c)??0)>0).length)}</strong></div>
    <div><span>قياس صافٍ غير موجب</span><strong>{n(comparable.filter(c=>(displayOutcome(c)??0)<=0).length)}</strong></div>
    <div><span>قضايا بأثر مقاس</span><strong>{n(records.filter(c=>c.measures.length).length)}</strong></div></div><p className="cc-muted"><Clock3 size={14}/> العينة الحالية صغيرة وتبقى النتائج مرتبطة بسياق كل قرار.</p></Panel>
 </>;
}
