"use client";
import {dailyContributionGap, compareDailyContributionLegacy} from "@/lib/cycle/domain";
import {useState} from "react";
import Link from "next/link";
import {useRouter} from "next/navigation";
import {LiveRulesScreen} from "./live-rules-screen";
import {RaidScreen,RaidInbox} from "./raid-screen";
import {StrategyScreen} from "./strategy-screen";
import {CompanyMapScreen} from "./company-map";
import {PlanKpis} from "./plan-kpis";
import {SourceImport} from "./source-import";
import {DataBars} from "../dcb/analytics";
import {UsersScreen} from "../dcb/screens/users";
import {CaseSimulation,DecisionCoreScreen} from "../dcb/screens/decision-core";
import {IntegratedCase, useCycle} from "./integration";
import {Ask,Learning,Offers} from "./spaces";
import {CaseList,Kpi,Panel,Badge,money} from "./ui";
import {BellRing,Flame,Gauge as GaugeIcon,Hourglass} from "lucide-react";
import {useDcb} from "@/lib/dcb/store";
import {allowed,assignedSales,caseReadKeys,mayReadStrategy} from "@/lib/access/policy";
import {destinations} from "@/lib/cycle/navigation";
import {schedule,finalWindow,daysFrom,displayOutcome,loss,stages,terminal,topics,type Case,type OverdueNotice} from "@/lib/cycle/domain";
import {WorkspaceShell} from "./workspace-shell";
import {buildCityData, CaseAgeChart, CityGapChart, DebtAgingChart, HorizontalBars, InsightPanel, IraqMap, OutcomeCompareChart, SeverityDonut, TopicGapChart, VisitsRiskScatter} from "./insights";
import type {AppUser} from "@/lib/dcb/types";
import type {CoreOperation} from "@/lib/decision-core/examples";
type Props={page:string;id?:string;query?:Record<string,string|string[]|undefined>};
export function Desk(props:Props){
  const user=useDcb(s=>s.account);
  return user?<Content {...props} user={user}/>:null;
}
function pending(c:Case,u:AppUser,today:string){
  if(c.stage==="proposed"&&allowed(u,"approvals"))return u.role==="gm"?"راجع الخطة للاعتماد":u.role==="commercial"?"راجع الخطة والبدائل":u.role==="finance"&&c.log.filter(e=>e.action==="طلب رأي المالية"||e.action==="رأي المالية").at(-1)?.action!=="رأي المالية"?"قيّم الأثر المالي":"";
  if(c.stage==="approved"&&u.role==="gm"&&allowed(u,"approvals"))return "حدّد المسؤولين والمواعيد";
  if(!allowed(u,"tasks"))return "";
  if(c.stage==="assigned"&&c.tasks.some(t=>!t.proof&&(!t.ownerId||t.ownerId===u.id)&&(t.role===u.role&&(u.role!=="sales"||assignedSales(u,c))||u.role==="commercial"&&["sales","operations","marketing"].includes(t.role))))return "وثّق التنفيذ";
  if(c.stage==="impact"&&c.measurementStart&&u.role==="gm"){
    const offset=c.measures.at(-1)?.offset||0;
    if(offset===finalWindow(c))return "راجع خطة التصحيح";
    if(schedule(c).some(n=>n>offset&&daysFrom(c.measurementStart!,n)<=today))return "سجّل قياس الأثر";
  }
  return "";
}
function OverdueNotices({notices}:{notices:OverdueNotice[]}){
  const labels={1:"تنبيه",2:"تصعيد أول",3:"تصعيد نهائي"} as const;
  return <Panel title={`إشعارات المهام المتأخرة · ${notices.length}`}>
    <p className="cc-muted cc-pad">تصل للمكلّف، ويُضاف صاحب التصعيد بعد يومين ثم بعد ٧ أيام. يُسجَّل كل تصعيد مرة واحدة في سجل القضية، ويصل الفحص من التشغيل المجدول حتى لو لم تُفتح الشاشة.</p>
    {notices.map(n=><article className="desk-row" key={n.id}><div><Link href={"/cases/"+encodeURIComponent(n.caseId)}>{n.action}</Link><small>{n.owner} · {n.title} · الموعد {n.due}</small></div><div className="cc-row-actions"><Badge tone={n.level>1?"red":"amber"}>{labels[n.level]} · {n.daysLate} يوم</Badge></div></article>)}
  </Panel>;
}
function Content({page,id,user,query}:Props&{user:AppUser}){
  const router=useRouter();
  const {state,error,refresh}=useCycle();
  const [filters,setFilters]=useState<Record<string,string>>({});
  const nav=Object.entries(destinations).filter(([key,v])=>key==="strategy"?mayReadStrategy(user):key==="company-map"?(user.role==="gm"||user.role==="commercial"):key==="raid"?!user.cities?.length&&user.role!=="admin":!v[1].length||v[1].some(k=>allowed(user,k)));
  const canReadCases=caseReadKeys.some(key=>allowed(user,key));
  const permitted=nav.some(([k])=>k===page);
  const all=state?.cases??[],today=state?.today??"";
  const notices=state?.notifications??[];
  const c=all.find(c=>c.id===id);
  const cost=(c:Case)=>dailyContributionGap(c)??0;
  const ranked=[...all].sort(compareDailyContributionLegacy);
  const open=ranked.filter(c=>!terminal(c));
  const queue=open.filter(c=>pending(c,user,today));
  const link=(c:Case)=>"/cases/"+encodeURIComponent(c.id);
  const list=(rows:Case[]) => <CaseList items={rows} today={today}/>;
  const [customer,setCustomer]=useState("");
  const param=(key:string)=>{
    const value=query?.[key];
    return Array.isArray(value)?value[0]:value;
  };
  const scenarioId=param("case");
  const scenario=all.find(c=>c.id===scenarioId);
  const operation=param("operation")||"transfer";
  const week=today?daysFrom(today,-6):"";
  const detected=all.flatMap(c=>(c.detections??[]).map(d=>({c,d}))).sort((a,b)=>b.d.date.localeCompare(a.d.date));
  const weekly=all.filter(c=>c.log.some(e=>e.at.slice(0,10)>=week));
  const redOpen=open.filter(c=>c.severity==="red");
  const costed=open.filter(c=>c.periodDays);
  const missing=open.filter(c=>!c.periodDays);
  const dailyCost=costed.reduce((n,c)=>n+cost(c),0);
  const costKnown=costed.length>0;
  const awaiting=open.filter(c=>c.stage==="proposed");
  const visits=state?.visits??[];
  const kpis=<><div className="cc-kpis">
    <Kpi label="إجراءات تنتظرك" value={queue.length} note="حسب دور حسابك" tone="role" icon={<BellRing size={15} aria-hidden="true"/>}/>
    <Kpi label="قضايا مفتوحة" value={open.length} note={awaiting.length+" بانتظار القرار"} icon={<Hourglass size={15} aria-hidden="true"/>}/>
    <Kpi label="قضايا خطرة" value={redOpen.length} note="شدة حمراء" tone={redOpen.length?"danger":"ok"} icon={<Flame size={15} aria-hidden="true"/>}/>
    <Kpi label="كلفة التأخير اليومية" value={costKnown?money(dailyCost):"غير متاح"} note={!open.length?"لا قضايا مفتوحة":costKnown?`تقدير: الفجوة × الهامش ÷ أيام الفترة · ${costed.length} من ${open.length} قضية`:`${open.length} قضية بلا مدة رصد · غير محتسبة`} tone={costKnown&&dailyCost?"warn":"neutral"} icon={<GaugeIcon size={15} aria-hidden="true"/>}/>
  </div>{missing.length>0&&<details className="cc-details"><summary>تصريح النقص · {missing.length} من {open.length} قضية بلا مدة رصد غير محتسبة</summary><p className="cc-muted cc-pad">المجموع أعلاه يحتسب {costed.length} قضية فقط. افتح القضية لإضافة «مدة الرصد (أيام)».</p>{list(missing)}</details>}</>;
  return <WorkspaceShell page={page} title={destinations[page][0]} today={today} demo={state?.mode==="demo"} user={user} nav={nav}>
    {permitted&&page==="me"&&<RaidInbox key={user.id}/>}
    {!permitted?<Panel>هذه المساحة خارج صلاحيات الحساب.</Panel>:page==="settings"?<UsersScreen/>:page==="data-center"?<SourceImport/>:page==="rules"?<LiveRulesScreen/>:page==="plan-kpis"?<PlanKpis/>:page==="raid"?<RaidScreen key={param("run")+"/"+param("variant")} runId={param("run")} runVariant={param("variant")} runNode={param("kr")} runAmount={param("amount")}/>:page==="strategy"?<StrategyScreen/>:
    page==="company-map"?<CompanyMapScreen role={user.role}/>:
    page==="me"&&!canReadCases?<Panel title="إجراءات حسابك">
      <p>لا توجد مهام قرار متاحة لهذا الحساب.</p>
      <div className="cc-actions">{nav.filter(([key])=>["settings","data-center","rules","plan-kpis","strategy","mind-lab"].includes(key)).map(([key,[label]])=><Link key={key} className="cc-btn" href={"/"+key}>{label}</Link>)}</div>
    </Panel>:
    page==="mind-lab"&&scenarioId&&!scenario?<Panel>{state?"القضية غير متاحة لحسابك.":error||"جارٍ تحميل القضية…"}{error&&<button className="cc-btn" onClick={refresh}>أعد المحاولة</button>}</Panel>:
    page==="mind-lab"?<>{scenario&&<Panel title={scenario.title}>الأساس {money(scenario.baseline)} · الفعلي {money(scenario.actual)} · ميزانية التدخل {money(scenario.budget)}</Panel>}{scenario&&<CaseSimulation key={scenario.id+operation} id={scenario.id} operation={["transfer","expiry","demand","pricing","comparison","portfolio","portfolio_batch"].includes(operation)?operation as CoreOperation:"transfer"}/>}<DecisionCoreScreen initial={["transfer","expiry","demand","pricing","comparison","portfolio","portfolio_batch"].includes(operation)?operation as CoreOperation:"transfer"} context={scenario} onReturn={()=>scenario&&router.push(link(scenario))}/></>:
    !state?<Panel>{error||"جارٍ تحميل سجل القرار…"}{error&&<button className="cc-btn" onClick={refresh}>أعد المحاولة</button>}</Panel>:
    page==="cases"&&id?(c?<IntegratedCase key={id} appRole={user.role} openCore={(op,ctx)=>router.push("/mind-lab?case="+encodeURIComponent(ctx.id)+"&operation="+op)}/>:<Panel>{state?"القضية غير متاحة لحسابك.":"جارٍ تحميل القضية…"}</Panel>):
    page==="me"?<>{kpis}{notices.length>0&&<OverdueNotices notices={notices}/>}<Panel title={queue.length?"إجراءات تنتظرك · "+queue.length:"لا شيء ينتظرك"}>{queue.slice(0,user.role==="gm"?5:undefined).map(c=><article className="desk-row" key={c.id}><div><strong>{c.title}</strong><small title="الفجوة × الهامش ÷ أيام الفترة">{c.city} · {stages[c.stage]} · {c.periodDays?"كلفة التأخير اليومية التقديرية "+money(cost(c)):"الأثر اليومي غير متاح · فترة الرصد غير محددة"}</small></div><div className="cc-row-actions"><Badge tone={c.severity==="red"?"red":c.severity==="amber"?"amber":"green"}>{c.severity==="red"?"خطر":c.severity==="amber"?"متابعة":"مستقر"}</Badge><Link className="cc-btn" href={link(c)}>{pending(c,user,today)}</Link></div></article>)}</Panel>{!queue.length&&(open.length?<Panel title="أعلى الفجوات المفتوحة">{list(open.slice(0,3))}</Panel>:<Panel>لا توجد قضايا مفتوحة ضمن نطاق حسابك.</Panel>)}</>:
    page==="command-room"?<>{kpis}<div className="cc-grid2"><Panel title="ما الذي يحتاج تدخلاً اليوم؟">{list(open.filter(c=>c.severity==="red").slice(0,3))}</Panel><Panel title="ماذا تغيّر منذ الرصد السابق؟">{open.slice(0,5).map(c=><article className="desk-row" key={c.id}><Link href={link(c)}>{c.title}</Link><strong dir="ltr">{money(c.actual-c.previousActual)}</strong></article>)}</Panel></div><InsightPanel title="خريطة العراق — أين تتركز الفجوة؟" note="حجم الدائرة = فجوة المساهمة المفتوحة · اللون = أعلى خطورة · الحلقة الزرقاء = زيارات معرّضة" source="يُبنى مباشرة من قضايا سجل القرار والزيارات المعرّضة"><IraqMap cityData={buildCityData(all,visits)} height={380}/></InsightPanel><div className="cc-grid2"><InsightPanel title="توزيع القضايا حسب الخطورة" note="القضايا المفتوحة فقط" source="تصنيف الخطورة من قواعد الاكتشاف"><SeverityDonut cases={all}/></InsightPanel><InsightPanel title="أين تتسع فجوة المساهمة؟" unit-note="مليون د.ع" note="الفجوة × هامش المساهمة في كل مجال" source="الفجوة المسجلة × الهامش في القضايا المفتوحة"><TopicGapChart cases={all} height={200}/></InsightPanel></div><InsightPanel title="عمر القضايا المفتوحة — ماذا يؤجَّل على القرار؟" note="الخط الأصفر عند ٧ أيام · اللون حسب الخطورة" source="تاريخ الرصد حتى اليوم"><CaseAgeChart cases={all} today={today}/></InsightPanel><InsightPanel title="الفجوة حسب المدينة" note="مليون د.ع من مساهمة مفقودة" source="قضايا مفتوحة مجمّعة حسب المدينة"><CityGapChart cases={all}/></InsightPanel><DataBars title="أين تتسع فجوة المساهمة؟" unit="مليون د.ع" reference="القيمة مقارنة بالأساس" source="الفجوة المسجلة × هامش المساهمة في كل قضية" rows={ranked.filter(c=>!terminal(c)).slice(0,5).map(c=>({id:c.id,label:c.city+" · "+c.product,value:loss(c)*c.margin/1e6,tone:c.severity==="red"?"risk":c.severity==="amber"?"watch":"default",action:()=>router.push(link(c))}))}/></>:
    page==="inventory"?<Panel title="قضايا المخزون والصلاحية">{allowed(user,"core")&&<Link className="cc-btn" href="/mind-lab?operation=transfer">احسب بدائل التحويل</Link>}{list(ranked.filter(item=>item.topic==="stock"))}</Panel>:
    page==="collection"?<Panel title="قضايا التحصيل والائتمان">{list(ranked.filter(item=>item.topic==="cash"))}</Panel>:
    page==="ask"?<Ask cases={all}/>:page==="offers"?<Offers cases={all}/>:page==="memory"?<Learning cases={all} today={today} role={user.role==="sales"?"sales":"gm"}/>:
    page==="weekly-report"?<><Panel title="حصيلة آخر سبعة أيام"><div className="cc-evidence-trio"><div><span>قضايا مفتوحة حالياً</span><strong>{open.length}</strong></div><div><span>أغلقت خلال الفترة</span><strong>{all.filter(c=>c.closedAt&&c.closedAt>=week).length}</strong></div><div><span>{`كلفة التأخير اليومية المقدرة · ${costed.length} من ${open.length} قضية`}</span><strong>{costKnown?money(dailyCost):"غير متاح"}</strong></div></div><details className="cc-details"><summary>{costKnown?`القضايا الداخلة في كلفة التأخير · ${costed.length}`:"لا قضية داخلة في كلفة التأخير"}</summary>{list(costed)}{missing.length>0&&<p className="cc-muted cc-pad">بلا مدة رصد، غير محتسبة في المجموع: {missing.map((c,i)=><span key={c.id}>{i?"، ":""}<Link href={link(c)}>{c.title}</Link></span>)}</p>}</details></Panel><DataBars title="القرارات الأعلى أثراً خلال الأسبوع" unit="مليون د.ع" source="آخر قياس مستقل خلال الفترة، بعد كلفة التدخل" rows={all.filter(c=>!c.measureKind&&c.measures.length&&c.measures.at(-1)!.at.slice(0,10)>=week).sort((a,b)=>displayOutcome(b)!-displayOutcome(a)!).slice(0,5).map(c=>({id:c.id,label:c.title,value:displayOutcome(c)!/1e6,action:()=>router.push(link(c))}))}/><Panel title={"القرارات ونتائجها منذ "+week}>{weekly.length?weekly.map(c=><article className="desk-row" key={c.id}><div><Link href={link(c)}>{c.title}</Link><small>{c.log.filter(e=>e.at.slice(0,10)>=week).map(e=>e.action).join("، ")}</small></div><strong>{displayOutcome(c)===undefined?"بانتظار القياس":money(displayOutcome(c)!)}</strong></article>):"لا توجد أحداث مسجلة في الفترة."}</Panel></>:
    page==="field-execution"?<>{notices.length>0&&<OverdueNotices notices={notices}/>}<Panel title="من ينفذ، ومتى؟">{open.filter(c=>c.stage==="assigned"||c.stage==="impact").flatMap(c=>c.tasks.map(t=><article className="desk-row" key={c.id+t.role}><div><Link href={link(c)}>{t.action}</Link><small>{t.owner} · {t.due} · {c.title}</small></div><span>{t.proof||(t.due<today?"تجاوزت الموعد · بانتظار المرجع":"بانتظار المرجع")}</span></article>))}</Panel></>:
    <Panel title="أي قضية تحتاج إلى مراجعة؟">{page==="deviations"&&detected.length>0&&<details className="cc-details"><summary>الاكتشافات · آخر رصد {detected[0].d.date}</summary><label>حالة الاكتشاف<select value={filters.detect||""} onChange={e=>setFilters({...filters,detect:e.target.value})}><option value="">الكل</option><option value="case_created">ارتبط بقضية</option><option value="ignored">رُفضت قضيته</option></select></label>{detected.filter(({d})=>!filters.detect||d.status===filters.detect).map(({c,d})=><article className="desk-row" key={d.id}><Link href={link(c)}>{c.title}</Link><small>{topics[c.topic]} · {d.date} · {d.source}</small></article>)}</details>}<div className="desk-filters"><label>رمز العميل<input value={customer} onChange={e=>setCustomer(e.target.value)} placeholder="بحث برمز العميل"/></label>{(["topic","city","zone","product","stage","severity"] as const).map((key,i)=><label key={key}>{["المجال","المدينة","المنطقة","المنتج","المرحلة","الخطورة"][i]}<select value={filters[key]||""} onChange={e=>setFilters({...filters,[key]:e.target.value})}><option value="">الكل</option>{Array.from(new Set(all.map(c=>c[key]))).map(x=><option key={x} value={x}>{({...topics,...stages,red:"خطر",amber:"متابعة",green:"مستقر"} as Record<string,string>)[x]||x}</option>)}</select></label>)}</div>{list(ranked.filter(c=>(!customer||c.topic==="cash"&&c.subjectId?.includes(customer.trim()))&&Object.entries(filters).every(([k,v])=>!v||(k==="detect"?c.detections?.some(d=>d.status===v):Reflect.get(c,k)===v))))}</Panel>}
  </WorkspaceShell>;
}
