"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import {caseLabForecast,type Case} from "@/lib/cycle/domain";
import { CaseLab } from "./case-lab";
import { Card, ScreenHeader } from "@/components/dcb/bits";
import {DataBars} from "@/components/dcb/analytics";
import {downloadFile,readInput} from "@/components/cycle/intake-files";
import {alternativeNames, comparisonGroups, comparisonReferences} from "@/lib/decision-core/comparison";
import { examples, operationNames, type CoreOperation } from "@/lib/decision-core/examples";

type Cell = string | number;
type Row = Cell[];
type Payload = Record<string, unknown>;
type CoreReply<T> = {
  input_mode: "manual" | "example"; operation: CoreOperation; data_reference: string;
  input_basis?:{quantityUnit?:string};
  scenario_input?:Payload; projection?:{days:number;exposure:number;budget:number;source:string;unitPrice:number;margin:number};
  engine: string; read_only: boolean; result: T;
};
type SolverCertificate = {status?:string; backend?:string; gap?: number; bound?: number; dual_bound?:number; bound_source?: string; candidates_evaluated?: number; timed_out?:boolean};
type SolverOutput = {
  status: string; reason?: string; formula?: string; model_used?: string; available?: number;
  excluded_on_hand?: number; excluded_inbound?: number; eligible_inbound?: number;
  expiry_cutoff?: string; outside_window_inbound?: number;
  missing_lots?: { kind: string; reference: string; units: number }[];
  observed_days?: number; first_forecast_day?: string; levels?: number[]; daily?: number[][];
  moves?: { from: string; to: string; product: string; units: number }[];
  unmet?: { warehouse: string; product: string; units: number }[];
  recommendation?: string; horizon_days?: number;
  alternatives?: {key:string;units:number;budget_cost:number;net:number;delta:number;donor_loss:number;eligible:boolean;note:string;certificate?:SolverCertificate}[];
  period_days?:number; solver?:string; budget?:number; spend?:number; donor_loss?:number;
  objective_mode?:string; termination?:string; selected?:string[];
  expected_net?:number|null; risk_limit?:number|null; probabilities?:{low:number;base:number;high:number}|null;
  input_id?:string; best_solver?:string|null;
  runs?:{solver:string;status:string;elapsed_ms?:number;reason?:string;score?:number;delta_vs_best?:number;
    selected?:string[];spend?:number;net_scenarios?:{low:number;base:number;high:number}}[];
  search?:{evaluations:number;seed:number;timed_out:boolean};
  budget_comparison?:{budget:number;status:string;spend?:number;selected?:string[];
    net_scenarios?:{low:number;base:number;high:number};expected_net?:number|null}[];
  net_scenarios?:{low:number;base:number;high:number};
  actions?:{id:string;kind:string;cost:number;gross_base:number;source:string;reason:string}[];
  resources?:{id:string;used:number;capacity:number;lost_units:number;lost_contribution:number;source:string}[];
  donor_lost_contribution?: number;
  donors_without_economics?: {warehouse:string;product:string}[];
  donor_impact?: {warehouse:string;product:string;lost_units:number;lost_contribution:number;source:string}[];
  total_cost?: number; do_nothing_cost?: number; saving_vs_do_nothing?: number;
  certificate?: SolverCertificate;
  verification?: { feasible: boolean; objective_recomputed: number };
  current_price?: number; recommended_price?: number; units_at_recommended?: number;
  profit_at_recommended?: number; profit_at_current?: number; profit_gain?: number;
  robustness?: { cases: { elasticity: number; best_price: number; profit_at_current: number; profit_at_recommended: number }[] };
};

const num = new Intl.NumberFormat("ar-IQ-u-nu-latn", { maximumFractionDigits: 3 });
const show = (value: unknown) => typeof value === "number" ? num.format(value) : typeof value === "string" ? value : "غير متاح";
const portfolioSolvers:Record<string,string> = {
  highs:"HiGHS عبر Pyomo", gurobi:"Gurobi عبر Pyomo",
  mha_pso:"MHA Flow · PSO", mha_gwo:"MHA Flow · GWO",
};
const statusLabel: Record<string, string> = {
  FEASIBLE_SEARCH:"أفضل خطة متحققة وجدها البحث",
  TIME_LIMIT_BEST_FOUND:"أفضل خطة متحققة ضمن المهلة", TIME_LIMIT_NO_SOLUTION:"انتهت المهلة قبل إيجاد خطة", STOPPED_BEST_FOUND:"أفضل خطة متحققة عند التوقف",
  VERIFICATION_FAILED: "فشل التحقق من الخطة", OK: "اكتمل الحساب", OPTIMAL: "الأمثل ضمن النموذج", FEASIBLE: "حل قابل للتنفيذ",
  FEASIBLE_NOT_PROVEN: "حل متحقق ضمن المهلة", SEARCH_BEST_FOUND: "أفضل حل متحقق وجده البحث", INFEASIBLE: "القيود تمنع الحل",
  PERISHABLE_DATED: "الصلاحية مؤرخة", PERISHABLE_UNDATED: "توجد دفعات بلا تاريخ صلاحية",
  INSUFFICIENT_DATA: "بيانات غير كافية", TIME_LIMIT: "انتهت مهلة المحلّل",
};
const formClass = "grid grid-cols-1 gap-3 sm:grid-cols-2";
const fieldClass = "w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-800";
const btn = "rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm font-semibold text-stone-700 disabled:opacity-50";
const arithmeticHint: Record<CoreOperation, string> = {
  portfolio_batch:"شغّل نموذج المحفظة نفسه على المحللات المحددة، وقارن القيمة والمدة وحالة التحقق لكل خطة.",
  portfolio:"اختر حزمة إجراءات جاهزة من فروع متعددة ضمن ميزانية ومخزون مشتركين. قدّم لكل إجراء المساهمة الإضافية قبل كلفة التدخل في ثلاثة سيناريوهات، وحدد استهلاكه من الموارد. تكلفة الإجراء تشمل النقل أو الخصم والهدايا والتفعيل بحسب نوعه.",

  comparison:"قارن ثلاثة بدائل لصنف واحد وفرع مستقبِل واحد في الفترة نفسها. الهدف أعلى مساهمة ضمن سقف التدخل. أدخل البيع الممكن بعد وصول التحويل من مصدر موثق أو فرضية. سقف العرض يشمل الخصم والهدايا والتفعيل.",

  transfer: "أدخل الفائض بعد الحجز ومخزون الأمان، والحاجة المتبقية لكل وجهة. وزن الوحدة وسعة الرحلة والاستقبال تستخدم مقياساً واحداً. زمن الوصول معلومة للمسار؛ هذا النموذج لا يوزع الطلب حسب يوم الوصول.",
  expiry: "تستبعد المقارنة الدفعات التي لا تبلغ نهاية الأفق مع الصلاحية المطلوبة، وتقرأ الوارد المؤكد فقط. الحسبة تقيس الأهلية ولا تتوقع البيع أو الإتلاف.",
  demand: "أدخل كمية كل يوم بالتسلسل من تاريخ أول يوم. استخدم «ناقص» لليوم غير الموثق وصفراً للطلب الصفري. تحتاج المقارنة إلى سجل يومي كافٍ. نفاد المخزون غير الموثق قد يخفض التوقع.",
  pricing: "مقارنة افتراضية لصنف واحد وفق مرونة يحددها المستخدم. WP5 لتحسين محفظة الأسعار يتطلب جاهزية بيانات الشركة ومعايرتها واعتمادها.",
};

function Field({ name, label, type = "number", min = 0, max, step = "1", value, optional = false }: {
  name: string; label: string; type?: "number" | "date" | "text"; min?: number; max?: number;
  step?: string; value?: string | number; optional?: boolean;
}) {
  return <label className="block space-y-1 text-sm font-medium text-stone-800">
    <span>{label}</span>
    <input className={fieldClass} name={name} type={type} min={type === "number" ? min : undefined}
      max={max} step={step} defaultValue={value} maxLength={type === "text" ? 100 : undefined} required={!optional} />
  </label>;
}

function GroupRows({ count, update, title, add, limit, render }: {
  count: number; update: (count: number) => void; title: string; add: string; limit: number;
  render: (index: number) => ReactNode;
}) {
  return <fieldset className="space-y-3">
    <legend className="mb-2 text-sm font-bold text-stone-800">{title}</legend>
    {Array.from({ length: count }, (_, index) => <section key={index} className="space-y-2 rounded-lg border border-stone-200 p-3">
      <h4 className="text-sm text-stone-700">{title} {num.format(index + 1)}</h4>
      <div className={formClass}>{render(index)}</div>
    </section>)}
    <div className="flex flex-wrap gap-2">
      <button type="button" className={btn} disabled={count >= limit} onClick={() => update(count + 1)}>{add}</button>
      <button type="button" className={btn} disabled={count === 1} onClick={() => update(count - 1)}>احذف السطر الأخير</button>
    </div>
  </fieldset>;
}

function readForm(operation: CoreOperation, fields: FormData, count: number, arrivals: number): Payload {
  const str = (name: string) => String(fields.get(name) || "").trim();
  const amount = (name: string) => {
    const value = str(name);
    if (!value || !Number.isFinite(Number(value))) throw new Error("أكمل الحقول الرقمية.");
    return Number(value);
  };
  if (operation === "comparison") return Object.fromEntries([
    ...comparisonGroups.flatMap(group=>group.fields.map(([key])=>[key,amount(key)])),
    ...comparisonReferences.map(([key])=>[key,str(key)]),
    ["backend",str("backend")],
  ]);
  if (operation === "transfer") {
    const product = str("product");
    const giver = str("giver");
    const source = str("ref");
    const lines = Array.from({ length: count }, (_, i) => ({
      to: str(`destination-${i}`), units: amount(`units-${i}`), penalty: amount(`penalty-${i}`),
      dock: str(`dock-${i}`)?amount(`dock-${i}`):amount(`units-${i}`), capacity: str(`capacity-${i}`)?amount(`capacity-${i}`):amount(`units-${i}`), fixed: amount(`fixed-${i}`),
      cost: amount(`cost-${i}`), eta_days: amount(`eta-${i}`),
    }));
    const weight = amount("weight");
    const donorNumbers = ["donor-stock", "donor-demand", "donor-margin"].map(str);
    const economics = donorNumbers.every(value => value !== "")
      ? {available_stock:amount("donor-stock"),demand:amount("donor-demand"),margin:amount("donor-margin"),
        source:str("donor-source") || "فرضية تقدير من المستخدم"}
      : undefined;
    return {
      donors: [{ warehouse: giver, product, units: amount("available"), economics }],
      receivers: lines.map(x => ({ warehouse: x.to, product, units: x.units, penalty: x.penalty })),
      docks: lines.map(x => ({ warehouse: x.to, capacity: x.dock })),
      lanes: lines.map(x => ({ from: giver, to: x.to, capacity: x.capacity, fixed: x.fixed, eta_days: x.eta_days,
        source, items: [{ product, cost: x.cost, weight }] })),
      strategy: str("strategy")==="wide_search"?"wide_search":"milp",
      backend: str("strategy")==="gurobi"?"gurobi":"highs",
    };
  }
  if (operation === "expiry") {
    const lots = Array.from({ length: count }, (_, i) => ({
      code: str(`lot-${i}`), units: amount(`qty-${i}`), expiry: str(`expires-${i}`) || null,
    }));
    const inbound = Array.from({ length: arrivals }, (_, i) => ({
      reference: str(`inbound-${i}`), units: amount(`in-units-${i}`),
      expected_on: str(`arrives-${i}`), expiry_on: str(`in-expiry-${i}`) || null,
    }));
    return { as_of: str("as_of"), horizon_end: str("horizon_end"), min_shelf_days: amount("min_shelf_days"),
      available: amount("available"), lots, inbound };
  }
  if (operation === "demand") {
    const history = str("history").split(/[,،\s]+/u).filter(Boolean).map(token => {
      const item = token.replace(/[٠-٩۰-۹]/g, d => String(d.charCodeAt(0) % 16));
      if (item === "ناقص" || item.toUpperCase() === "NA") return null;
      if (!/^\d+$/.test(item)) throw new Error("أدخل أعداداً صحيحة أو «ناقص»، مفصولة بسطر أو رمز فاصلة.");
      return Number(item);
    });
    return { start: str("start"), horizon: amount("horizon"), history };
  }
  return {
    price: amount("price"), base_units: amount("base_units"), elasticity: amount("elasticity"),
    unit_cost: amount("unit_cost"), floor_margin: amount("floor_margin") / 100, max_move: amount("max_move") / 100,
    stock_cap: str("stock_cap") ? amount("stock_cap") : null,
  };
}

function Editor({operation,caseReference,cases,caseEditor}:{operation:CoreOperation;caseReference?:string;cases:Case[];caseEditor?:ReactNode}) {
  const [count, setCount] = useState(1);
  const [arrivals, setArrivals] = useState(0);
  return <CalculationForm operation={operation} count={count} arrivals={arrivals} caseReference={caseReference} cases={cases} caseEditor={caseEditor}>
    {operation === "comparison" && <>
      <label>محلّل بديل التحويل
        <select name="backend" className={fieldClass}><option value="highs">HiGHS</option><option value="gurobi">Gurobi · اختياري</option></select>
      </label>
      <p className="text-sm text-stone-600">القيم الابتدائية توضيحية؛ استبدلها ببيانات القضية قبل استخدام النتيجة.</p>
      <fieldset className={formClass}><legend>النطاق والمراجع</legend>
        {comparisonReferences.map(([key,label,value])=><Field key={key} name={key} label={label} type="text" value={value}/>)}
      </fieldset>
      {comparisonGroups.map(group=><fieldset className={formClass} key={group.title}><legend>{group.title}</legend>
        {group.fields.map(([key,label,value])=><Field key={key} name={key} label={label} value={value} min={key==="horizon_days"?1:0}/>)}
      </fieldset>)}
    </>}
    {operation === "transfer" && <>
      <div className={formClass}>
        <Field name="giver" label="المستودع المانح" type="text" />
        <Field name="product" label="الصنف" type="text" />
        <Field name="available" label="الفائض القابل للتحويل (وحدة)" max={1000000} />
      </div>
      <details className="cc-details"><summary>إعدادات سعة الرحلة وطريقة الحساب</summary><div className={formClass}>
        <Field name="weight" label="وزن الوحدة بمقياس السعة" min={1} value={1} />
        <label className="space-y-1 text-sm font-medium">
          <span>طريقة الحل</span>
          <select className={fieldClass} name="strategy"><option value="milp">تحسين رياضي · HiGHS</option><option value="gurobi">تحسين رياضي · Gurobi (اختياري)</option><option value="wide_search">بحث موجّه</option></select>
        </label>
      </div></details>
      <details className="cc-details">
        <summary>فاقد مساهمة المستودع المانح</summary>
        <p>يُحسب الأثر عند إدخال الحقول الرقمية الثلاثة، والمرجع اختياري. استخدم طلب المانح ورصيده المؤهل في الفترة نفسها التي بُنيت عليها حاجة المستقبِل.</p>
        <div className={formClass}>
          <Field name="donor-stock" label="رصيد المانح المؤهل للفترة (وحدة)" optional />
          <Field name="donor-demand" label="طلب المانح المتوقع في الفترة (وحدة)" optional />
          <Field name="donor-margin" label="هامش مساهمة وحدة المانح (د.ع)" step="0.01" optional />
          <Field name="donor-source" label="مرجع الرصيد والطلب والهامش أو فرضية تقدير" type="text" optional />
        </div>
      </details>
      <GroupRows count={count} update={setCount} title="الوجهة" add="أضف وجهة" limit={8} render={i => <>
        <Field name={`destination-${i}`} label="مستودع الاستقبال" type="text" />
        <Field name={`units-${i}`} label="الطلب المتبقي (وحدة)" />
        <Field name={`dock-${i}`} label="سعة الاستقبال (تساوي الطلب عند تركها فارغة)" optional />
        <Field name={`capacity-${i}`} label="سعة الرحلة (تساوي الطلب عند تركها فارغة)" optional />
        <Field name={`penalty-${i}`} label="كلفة نقص الوحدة (د.ع)" step="0.01" />
        <Field name={`fixed-${i}`} label="كلفة الرحلة الثابتة (د.ع)" step="0.01" value={0} />
        <Field name={`cost-${i}`} label="كلفة نقل الوحدة (د.ع)" step="0.01" />
        <Field name={`eta-${i}`} label="المدة إلى الوصول (أيام)" max={365} value={0} />
      </>} />
    </>}
    {operation === "expiry" && <>
      <div className={formClass}>
        <Field name="as_of" label="تاريخ الرصيد" type="date" />
        <Field name="horizon_end" label="نهاية الأفق" type="date" />
        <Field name="min_shelf_days" label="الصلاحية المتبقية بعد نهاية الأفق (أيام)" value={0} max={365} />
        <Field name="available" label="الرصيد المتاح بعد الحجز (وحدة)" />
      </div>
      <GroupRows count={count} update={setCount} title="الدفعة" add="أضف دفعة" limit={20} render={i => <>
        <Field name={`lot-${i}`} label="معرّف الدفعة" type="text" />
        <Field name={`qty-${i}`} label="الوحدات المتاحة" />
        <Field name={`expires-${i}`} label="تاريخ الانتهاء إذا كان مثبتاً" type="date" optional />
      </>} />
      {arrivals === 0 ? <button type="button" className={btn} onClick={() => setArrivals(1)}>أضف وارداً مؤكداً</button> :
        <GroupRows count={arrivals} update={setArrivals} title="الوارد المؤكد" add="أضف وارداً" limit={20} render={i => <>
          <Field name={`inbound-${i}`} label="مرجع الوارد" type="text" />
          <Field name={`in-units-${i}`} label="الوحدات" />
          <Field name={`arrives-${i}`} label="تاريخ الوصول" type="date" />
          <Field name={`in-expiry-${i}`} label="تاريخ الانتهاء إذا كان مثبتاً" type="date" optional />
        </>} />}
      {arrivals > 0 && <button type="button" className={btn} onClick={() => setArrivals(0)}>احذف الوارد كله</button>}
    </>}
    {operation === "demand" && <div className={formClass}>
      <Field name="start" label="تاريخ أول يوم في السجل" type="date" />
      <Field name="horizon" label="أفق التوقع (أيام)" min={1} max={28} value={14} />
      <label className="space-y-1 text-sm font-medium sm:col-span-2">
        <span>كميات الطلب اليومية بالترتيب</span>
        <textarea className={fieldClass} name="history" rows={6} maxLength={16000} required />
      </label>
    </div>}
    {operation === "pricing" && <div className={formClass}>
      <Field name="price" label="السعر الصافي الحالي (د.ع)" min={1} step="0.01" />
      <Field name="base_units" label="الوحدات المرجعية" />
      <Field name="unit_cost" label="كلفة الوحدة (د.ع)" step="0.01" />
      <Field name="elasticity" label="مرونة الطلب المفترضة" min={-10} max={-0.0001} step="any" />
      <details className="cc-details sm:col-span-2"><summary>حدود التسعير · حد الهامش 0% والتغيّر الأقصى 10% افتراضيًا</summary>
        <div className={formClass}>
          <Field name="floor_margin" label="حد الهامش (%)" max={99} step="0.01" value={0}/>
          <Field name="max_move" label="أقصى تغير للسعر (%)" max={90} step="0.01" value={10}/>
          <Field name="stock_cap" label="سقف الوحدات المتاحة عند توفره" optional/>
        </div>
      </details>
    </div>}
  </CalculationForm>;
}

function CalculationForm({operation,count,arrivals,caseReference,cases,children,caseEditor}: {
  operation: CoreOperation; count: number; arrivals: number; caseReference?:string; cases:Case[]; children:ReactNode; caseEditor?:ReactNode;
}) {
  const [result,setResult]=useState<CoreReply<SolverOutput>|null>(null);
  const [source,setSource]=useState<"manual"|"file"|"erp">(caseReference&&!caseEditor?"erp":"manual");
  const [erpCase,setErpCase]=useState(caseReference??"");
  const scopedCases=cases.filter(record=>operation==="demand"?record.topic==="sales":
    operation==="pricing"?record.topic==="offer":operation==="transfer"||operation==="expiry"?record.topic==="stock":true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [checkpoint,setCheckpoint]=useState<{iterations:number;total_cost:number;moves:NonNullable<SolverOutput["moves"]>}|null>(null);
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);

  async function calculate(input: Payload, reference: string, mode: "manual" | "example") {
    if (pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    setError("");
    setResult(null);setCheckpoint(null);
    try {
      const response = await fetch("/api/decision-core"+(caseReference?"?case="+encodeURIComponent(caseReference):""), {
        method: "POST", headers: { "Content-Type": "application/json",Accept:input.strategy==="wide_search"&&!caseReference?"application/x-ndjson":"application/json" },
        body: JSON.stringify({ operation, input, reference, input_mode: mode }), signal: controller.signal,
      });
      if(response.headers.get("content-type")?.includes("ndjson")&&response.body){
        const reader=response.body.pipeThrough(new TextDecoderStream()).getReader();
        let buffer="",complete=false;
        while(true){
          const {value,done}=await reader.read();if(done)break;
          buffer+=value;const lines=buffer.split("\n");buffer=lines.pop()??"";
          for(const line of lines){
            const message=JSON.parse(line);
            if(message.error)throw new Error(message.error);
            if(message.checkpoint)setCheckpoint(message.checkpoint);
            if(message.reply){setResult(message.reply);complete=true;}
          }
        }
        if(!complete)throw new Error("انقطع البحث قبل وصول النتيجة النهائية.");return;
      }
      const reply = await response.json();
      if (!response.ok) throw new Error(reply.error || "تعذر إجراء الحساب.");
      setResult(reply);
    } catch (err) {
      if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "تعذر إجراء الحساب.");
    } finally {
      if (pending.current === controller) {
        pending.current = null;
        if (!controller.signal.aborted) setBusy(false);
      }
    }
  }

  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    const form=new FormData(event.currentTarget);
    try{
      if(source==="file"){
        const file=form.get("scenario-file");
        if(!(file instanceof File)||!file.size)throw new Error("اختر ملف Excel أو CSV.");
        const {headers,rows}=await readInput(file);
        if(rows.length!==1||new Set(headers).size!==headers.length)throw new Error("استخدم صفًا واحدًا للسيناريو وأسماء أعمدة فريدة.");
        const values=new FormData();
        headers.forEach((header,index)=>values.set(header,String(rows[0][index]??"")));
        void calculate(readForm(operation,values,1,0),"ملف: "+file.name.slice(0,85),"manual");
      }else{
        void calculate(readForm(operation,form,count,arrivals),String(form.get("ref")||"").trim()||"إدخال يدوي","manual");
      }
    }catch(error){
      setResult(null);setError(error instanceof Error?error.message:"راجع المدخلات.");
    }
  }

  return <>
    <Card>
      {busy&&checkpoint&&<p role="status">الخطة المتحققة حتى التكرار {checkpoint.iterations} · الكلفة {show(checkpoint.total_cost)} · {checkpoint.moves.map(m=>m.from+" ← "+m.to+" ("+m.units+")").join("، ")}</p>}
      <label className="block space-y-1">مرجع المدخلات
        <select className={fieldClass} aria-label="مرجع المدخلات" value={source} disabled={busy}
          onChange={event=>{setSource(event.target.value as typeof source);setResult(null);setError("");}}>
          <option value="erp">ربط مع ERP</option><option value="file">تحميل ملف</option><option value="manual">إدخال يدوي</option>
        </select>
      </label>
      {source==="erp"&&<div className="my-3 space-y-2">
        <p>احسب من بيانات المصدر المرتبطة بالقضية. اربط البيانات أولًا عبر مركز استيراد البيانات.</p>
        {!caseReference&&<label>القضية<select aria-label="القضية" value={erpCase} onChange={event=>setErpCase(event.target.value)}>
          <option value="">اختر القضية</option>{scopedCases.map(record=><option key={record.id} value={record.id}>{record.title}</option>)}
        </select></label>}
        {erpCase?<CaseSimulation key={erpCase+operation} id={erpCase} operation={operation}/>:<p>اختر قضية لحساب هذا السيناريو.</p>}
      </div>}
      {source==="manual"&&caseEditor}
      <form className="my-3 space-y-4" hidden={source==="erp"||source==="manual"&&!!caseEditor} onSubmit={event=>void submit(event)}>
        {source==="manual"&&<><Field name="ref" label="مرجع الأرقام (اختياري)" type="text" optional/>
          <details className="cc-details"><summary>أساس الحساب</summary><p>{arithmeticHint[operation]}</p></details></>}
        <fieldset disabled={source!=="manual"} hidden={source!=="manual"} className="space-y-4" data-scenario-fields>{children}</fieldset>
        {source==="file"&&<div className="space-y-2">
          <label>ملف السيناريو<input type="file" name="scenario-file" accept=".xlsx,.csv" required/></label>
          <p>استعمل القالب وضع القيم في صف واحد. لتوقع الطلب اكتب القيم اليومية في عمود history.</p>
          <button type="button" className={btn} onClick={event=>{
            const fields=event.currentTarget.form?.querySelectorAll<HTMLInputElement>("[data-scenario-fields] [name]");
            const columns=Array.from(fields??[]).filter(field=>!/-[1-9]\d*$/.test(field.name)&&!/^(inbound-|in-units-|arrives-|in-expiry-)/.test(field.name));
            const csv=(text:string)=>'"'+text.replaceAll('"','""')+'"';
            downloadFile("sezar-"+operation+".csv",new Blob(["\uFEFF"+columns.map(field=>csv(field.name)).join(",")+"\r\n"+
              columns.map(field=>csv(field.value)).join(",")+"\r\n"],{type:"text/csv;charset=utf-8"}));
          }}>نزّل قالب المدخلات</button>
        </div>}
        <div className="flex flex-wrap gap-2">
          <button className="cc-btn" disabled={busy} type="submit">{busy?"جارٍ الحساب…":"احسب من المدخلات"}</button>
          {source==="manual"&&<button type="button" className={btn} disabled={busy}
            onClick={()=>void calculate(examples[operation],"تمرين اصطناعي من التطبيق","example")}>احسب مثالاً اصطناعياً</button>}
        </div>
      </form>
    </Card>
    <div className="mt-3" aria-live="polite">
      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm font-semibold text-red-800">{error}</p>}
      {result && <CoreResults reply={result} />}
    </div>
  </>;
}

function Metrics({ items }: { items: [string, unknown][] }) {
  return <dl className="my-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
    {items.map(([key,value]) => <div className="rounded-md bg-stone-100 p-2" key={key}>
      <dt className="text-xs text-stone-600">{key}</dt><dd className="mt-1 font-bold text-stone-800">{show(value)}</dd>
    </div>)}
  </dl>;
}

function Grid({ title, head, rows }: { title: string; head: string[]; rows: Row[] }) {
  if (!rows.length) return null;
  return <div className="my-4 overflow-auto">
    <table className="w-full border-collapse text-right text-sm">
      <caption className="mb-2 text-right font-bold">{title}</caption>
      <thead className="bg-stone-100"><tr>{head.map(x => <th scope="col" className="whitespace-nowrap p-2" key={x}>{x}</th>)}</tr></thead>
      <tbody>{rows.map((row,i) => <tr key={i} className="border-b border-stone-200">
        {row.map((cell,k) => <td className="p-2" key={k}>{show(cell)}</td>)}
      </tr>)}</tbody>
    </table>
  </div>;
}

function dateAfter(first: string, days: number) {
  const date = new Date(first + "T00:00:00Z");
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0,10);
}

function CertificateMetrics({certificate}:{certificate:SolverCertificate}) {
  return <Metrics items={[
    ["المحلّل",certificate.backend==="gurobi"?"Gurobi":certificate.backend==="highs"?"HiGHS":"البحث الموجّه"],
    ["حالة الحل",certificate.status ? statusLabel[certificate.status] ?? certificate.status : null],
    ["حد الكلفة الأدنى (د.ع)",certificate.dual_bound??certificate.bound],
    ["فجوة المثالية (%)",certificate.gap==null?null:certificate.gap*100],
    ["التوقف عند المهلة",certificate.timed_out?"نعم":"لا"],
  ]}/>;
}

function CoreResults({reply}:{reply:CoreReply<SolverOutput>}) {
  const r = reply.result;
  if(r.status==="VERIFICATION_FAILED"||r.verification?.feasible===false)return <p role="alert" className="text-red-800">فشل التحقق المستقل من الخطة. راجع القيود والمدخلات.</p>;
  return <Card>
    <h3 className="text-lg font-bold" data-testid="core-result">نتيجة {operationNames[reply.operation]}</h3>
    <p className="mt-1 text-sm text-stone-600">
      {reply.input_mode === "example" ? "تمرين اصطناعي" : "مرجع الحساب"} · {reply.data_reference}
      {" · "}<bdi>{reply.engine}</bdi>
    </p>
    <p className="mt-2 font-semibold text-emerald-800">{statusLabel[r.status] || r.status}</p>
    {reply.input_basis?.quantityUnit==="unverified"&&<p role="status">وحدة سجل الطلب غير مثبتة في المصدر.</p>}
    {reply.projection&&<div><p>إسقاط استرشادي · أساس سعر الوحدة غير مثبت.</p><Metrics items={[["أفق التوقع بالأيام",reply.projection.days],["فجوة المساهمة التراكمية دون تدخل (د.ع)",reply.projection.exposure],["ميزانية التدخل (د.ع)",reply.projection.budget]]}/><p>بافتراض ثبات سعر الوحدة {show(reply.projection.unitPrice)} والهامش {show(reply.projection.margin*100)}٪ وتحقق وسيط توقع الطلب. المرجع {reply.projection.source}.</p></div>}
    {reply.operation==="portfolio_batch" && r.runs && <>
      <p className="my-2 font-semibold">{r.best_solver
        ? "أفضل نتيجة بين الخطط المتحققة · "+(portfolioSolvers[r.best_solver]??r.best_solver)
        : "لم ينتج التشغيل الجماعي خطة متحققة."}</p>
      <DataBars title="قيمة الهدف حسب المحلّل" unit="د.ع" source={reply.data_reference}
        rows={r.runs.filter(x=>x.score!==undefined).map(x=>({id:x.solver,label:portfolioSolvers[x.solver]??x.solver,value:x.score!}))}/>
      <Grid title="نتائج التشغيل الجماعي" head={["المحلّل","الحالة","قيمة الهدف (د.ع)","الفرق عن الأفضل (د.ع)","المدة (مللي ثانية)","التدخلات / سبب التعثر"]}
        rows={r.runs.map(x=>[portfolioSolvers[x.solver]??x.solver,statusLabel[x.status]??({
          UNAVAILABLE:"غير متاح",RUN_ERROR:"خطأ تشغيل",BATCH_TIME_LIMIT:"انتهت مهلة الدفعة",NO_PROVEN_PLAN:"خطة غير مثبتة",
        } as Record<string,string>)[x.status]??x.status,x.score??"—",x.delta_vs_best??"—",x.elapsed_ms??"—",
          x.reason??(x.selected ? x.selected.join("، ")||"الاستمرار" : "—")])}/>
      <small>بصمة المدخلات <bdi>{r.input_id}</bdi></small>

    </>}
    {reply.operation === "portfolio" && (["OPTIMAL","FEASIBLE_SEARCH"].includes(r.status) && r.net_scenarios ? <>
      <Metrics items={[["فترة الخطة (يوم)",r.period_days],["هدف الاختيار",r.objective_mode==="worst_case"?"أعلى مساهمة في أسوأ سيناريو":r.objective_mode==="expected"?"أعلى مساهمة مرجّحة":"أعلى مساهمة في الحالة الأساسية"],
        ["الميزانية (د.ع)",r.budget],["الكلفة المختارة (د.ع)",r.spend],["فاقد المساهمة (د.ع)",r.donor_loss],["المحلّل",portfolioSolvers[r.solver??"highs"]]]}/>
      <Metrics items={[["الأثر الصافي · طلب منخفض",r.net_scenarios.low],["الأثر الصافي · الحالة الأساسية",r.net_scenarios.base],["الأثر الصافي · طلب مرتفع",r.net_scenarios.high],["المساهمة المرجّحة (د.ع)",r.expected_net],
        ["أقصى خسارة مسموحة في الحالة المنخفضة (د.ع)",r.risk_limit]]}/>
      {r.search&&<p>بحث تقريبي · {show(r.search.evaluations)} تقييم · بذرة {show(r.search.seed)}{r.search.timed_out?" · توقف عند المهلة":""}. تحققت قيود الخطة، والمثالية غير مثبتة.</p>}
      {r.probabilities && <p>أوزان السيناريوهات المدخلة · منخفض {r.probabilities.low}% · أساسي {r.probabilities.base}% · مرتفع {r.probabilities.high}%</p>}
      <Grid title="الإجراءات المرشحة" head={["الإجراء","الاختيار","الكلفة (د.ع)","المساهمة الأساسية قبل التدخل (د.ع)","سبب عدم الإضافة","المرجع"]}
        rows={(r.actions??[]).map(x=>[x.id,r.selected?.includes(x.id)?"ضمن الخطة":"خارج الخطة",x.cost,x.gross_base,x.reason||"—",x.source])}/>
      <Grid title="استهلاك الموارد وفاقد المساهمة" head={["المورد","المستخدم","السقف","الفاقد (وحدة)","الفاقد (د.ع)","المرجع"]}
        rows={(r.resources??[]).map(x=>[x.id,x.used,x.capacity,x.lost_units,x.lost_contribution,x.source])}/>
    </> : <p role="status">لم يثبت المحلّل خطة مثلى ضمن المهلة. حالة المحلّل {r.termination}.</p>)}
    {reply.operation === "portfolio" && !!r.budget_comparison?.length && <Grid
      title="مقارنة مستويات الميزانية (د.ع)"
      head={["سقف الميزانية","الكلفة المختارة","المساهمة المرجّحة","الحالة المنخفضة","الحالة الأساسية","الإجراءات"]}
      rows={r.budget_comparison.map(x=>[
        x.budget,x.spend??"—",x.expected_net??"—",x.net_scenarios?.low??"—",x.net_scenarios?.base??"—",
        ["OPTIMAL","FEASIBLE_SEARCH"].includes(x.status)?(x.selected?.join("، ")||"الاستمرار"):"لم تثبت الخطة",
      ])}/>}
    {reply.operation === "comparison" && r.alternatives && <>
      <p className="my-2 font-bold">البديل الموصى به · {alternativeNames[r.recommendation ?? "stay"]} · {show(r.horizon_days)} يوماً</p>
      <Grid title="المقارنة المالية (د.ع)" head={["البديل","الوحدات","كلفة التدخل","فاقد المانح","صافي المساهمة","الفرق عن الاستمرار","القابلية والسبب"]}
        rows={r.alternatives.map(x=>[alternativeNames[x.key],x.units,x.budget_cost,x.donor_loss,x.net,x.delta,(x.eligible?"متاح":"مستبعد")+" · "+x.note])}/>
      {r.alternatives.find(x=>x.key==="transfer")?.certificate && <CertificateMetrics certificate={r.alternatives.find(x=>x.key==="transfer")!.certificate!}/>}
    </>}
    {reply.operation === "transfer" && <>
      <Metrics items={[["خط أساس الإبقاء (د.ع)",r.do_nothing_cost],["كلفة الخطة المقدّرة (د.ع)",r.total_cost],
        ["الوفر مقارنة بالإبقاء (د.ع)",r.saving_vs_do_nothing],["حد النموذج (د.ع)",r.certificate?.bound ?? r.certificate?.dual_bound],
        ["كلفة الحل المعاد التحقق منها",r.verification?.objective_recomputed],["فجوة الحل (%)",r.certificate?.gap == null ? null : r.certificate.gap * 100],
        ["التحقق المستقل",r.verification?.feasible ? "مطابق للقيود" : "غير متاح"]]} />
      {r.donor_impact?.length ? <>
        <p>فاقد مساهمة المانح المدرج في كلفة الخطة · {show(r.donor_lost_contribution)} د.ع</p>
        <Grid title="المبيعات المعرضة للفقد بسبب التحويل" head={["المانح","الصنف","وحدات مفقودة","المساهمة المفقودة (د.ع)","مرجع المدخلات"]}
          rows={r.donor_impact.map(x=>[x.warehouse,x.product,x.lost_units,x.lost_contribution,x.source])}/>
      </> : null}
      {!!r.donors_without_economics?.length && <p className="text-sm text-amber-800">فاقد المساهمة غير محسوب للمانحين التاليين في السيناريو · {r.donors_without_economics.map(x=>x.warehouse+" / "+x.product).join("، ")}</p>}
      {r.certificate && <CertificateMetrics certificate={r.certificate}/>}
      <Grid title="الكميات المقترحة" head={["المانح","المستقبِل","الصنف","الوحدات"]}
        rows={(r.moves || []).map(x => [x.from,x.to,x.product,x.units])} />
      <Grid title="النقص المتبقي" head={["المستودع","الصنف","الوحدات"]}
        rows={(r.unmet || []).map(x => [x.warehouse,x.product,x.units])} />
    </>}
    {reply.operation === "expiry" && <>
      <Metrics items={[["الرصيد المؤهل",r.available],["الرصيد المستبعد",r.excluded_on_hand],
        ["الوارد المؤهل",r.eligible_inbound],["الوارد المستبعد ضمن الأفق",r.excluded_inbound],
        ["تاريخ الصلاحية المطلوب",r.expiry_cutoff],["عدد أوامر الوارد خارج الأفق",r.outside_window_inbound]]} />
      <Grid title="سجلات بلا تاريخ صلاحية" head={["النوع","المرجع","الوحدات"]}
        rows={(r.missing_lots || []).map(x => [x.kind === "on_hand" ? "رصيد الدفعات" : "وارد",x.reference,x.units])} />
    </>}
    {reply.operation === "demand" && (r.first_forecast_day && r.daily ? <>
      <Metrics items={[["النموذج",r.model_used],["أول يوم توقع",r.first_forecast_day]]} />
      <Grid title="الكميات اليومية المتوقعة" head={["التاريخ",...(r.levels || []).map(q => `P${Math.round(q*100)}`)]}
        rows={r.daily.map((row,i) => [dateAfter(r.first_forecast_day!,i),...row])} />
    </> : <p className="my-2 text-sm text-amber-800">راجع عدد الأيام وترابط السجل. سجّل الطلب المفقود صراحةً.</p>)}
    {reply.operation === "pricing" && <>
      <Metrics items={[["السعر الحالي (د.ع)",r.current_price],["سعر السيناريو (د.ع)",r.recommended_price],
          ["الوحدات المقدّرة",r.units_at_recommended],["المساهمة عند السعر الحالي (د.ع)",r.profit_at_current],
          ["مساهمة السيناريو (د.ع)",r.profit_at_recommended],["فرق المساهمة (د.ع)",r.profit_gain]]} />
      <Grid title="حساسية النتيجة للافتراض" head={["المرونة","السعر (د.ع)","مساهمة السعر المرشّح (د.ع)"]}
        rows={(r.robustness?.cases || []).map(x => [x.elasticity,x.best_price ?? "غير متاح",x.profit_at_recommended])} />
      {r.reason && <p className="text-sm text-amber-800">{r.reason}</p>}
    </>}
    <p className="mt-2 text-xs text-stone-600">حساب للقراءة فقط. لا ينشئ حركة أو اعتماداً في ERP.</p>
  </Card>;
}

export function CaseSimulation({id,operation}:{id:string;operation:CoreOperation}){
  const [reply,setReply]=useState<CoreReply<SolverOutput>|null>(null);
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  async function run(){
    setBusy(true);setError("");setReply(null);
    try{
      const response=await fetch("/api/cases/"+encodeURIComponent(id)+"/scenario?operation="+operation,{method:"POST"});
      const data=await response.json();if(!response.ok)throw new Error(data.error);
      setReply(data);
    }catch(e){setError(e instanceof Error?e.message:"تعذرت المحاكاة.");}finally{setBusy(false);}
  }
  return <section className="cc-panel"><button className="cc-btn" disabled={busy} onClick={run}>{busy?"جارٍ الحساب…":"احسب من مدخلات القضية"}</button>{error&&<p role="alert">{error}</p>}{reply&&<CoreResults reply={reply} />}</section>;
}

export function DecisionCoreScreen({initial="transfer",context,onReturn,cases=[]}: {
  initial?: CoreOperation;
  context?: { id: string; title: string; approval?:Case["approval"];period?:number;budget?:number };
  onReturn?: () => void;
  cases?:Case[];
}) {
  const [operation,setOperation]=useState<CoreOperation>(initial==="portfolio"||initial==="portfolio_batch"?"transfer":initial);
  return <section dir="rtl">
    <ScreenHeader title="مختبر القرارات" purpose="قارن أثر البدائل التجارية ضمن القضية." />
    {context && <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-brand-200 bg-brand-50 px-3 py-2 text-sm">
      <span>سياق المحاكاة · {context.title} · <bdi>{context.id}</bdi></span>
      <button type="button" className={btn} onClick={onReturn}>العودة إلى سجل القضية</button>
    </div>}
    <label className="mb-3 block max-w-lg">نوع الحساب
      <select className={fieldClass} aria-label="نوع الحساب" value={operation} onChange={event=>setOperation(event.target.value as CoreOperation)}>
        {Object.entries(operationNames).filter(([key])=>key!=="portfolio"&&key!=="portfolio_batch").map(([key,title])=><option key={key} value={key}>{title}</option>)}
      </select>
    </label>
    <Editor key={operation} operation={operation} caseReference={context?.id} cases={cases}
      caseEditor={context&&operation==="comparison"?<CaseLab key={context.id} id={context.id}
        target={caseLabForecast(context.approval)} approvedInput={context.approval?.input}
        period={context.period} budget={context.budget}/>:undefined}/>

  </section>;
}
