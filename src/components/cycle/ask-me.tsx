"use client";

import Link from "next/link";
import {useState} from "react";
import {ArrowUpLeft, SlidersHorizontal} from "lucide-react";
import {compareCases, displayOutcome, loss, projectedGap, stages, terminal, topics, type Case, type Topic} from "@/lib/cycle/domain";
import {Badge, money, n, Panel} from "./ui";

type Subject=Topic|"all";
type Status="all"|"open"|"closed"|"rejected";
type QuestionId="records"|"priority"|"evidence"|"next"|"result"|"changes"|"projection"|"repeat";

const statuses:Record<Status,string>={
  all:"كل الحالات",open:"المفتوحة",closed:"المغلقة",rejected:"المرفوضة",
};

const questions:Record<QuestionId,string>={
  records:"ما القضايا المسجّلة؟",
  priority:"ما القضايا الأعلى خطورة؟",
  evidence:"ما الأدلة والأسباب المسجّلة؟",
  next:"ما الإجراء التالي ومن المسؤول؟",
  result:"ما الأثر الذي قِيس فعليًا؟",
  changes:"ما الذي تغيّر منذ الرصد السابق؟",
  projection:"ما فجوة المبيعات المقدّرة خلال أسبوع؟",
  repeat:"أي عروض مغلقة سجّلت أثرًا موجبًا؟",
};

const bySubject:Record<Subject,QuestionId[]>={
  all:["priority","next","result","evidence"],
  sales:["changes","projection","evidence","next"],
  stock:["priority","evidence","next","result"],
  coverage:["changes","next","evidence","priority"],
  cash:["priority","changes","next","result"],
  offer:["repeat","result","next","evidence"],
};

const subjectQuestions:Partial<Record<Topic,Partial<Record<QuestionId,string>>>>={
  sales:{changes:"أين تغيّرت المبيعات منذ الرصد السابق؟"},
  stock:{priority:"أي قضايا المخزون تتطلب تدخّلًا؟",evidence:"ما الأدلة المسجّلة على مشكلات المخزون؟"},
  coverage:{changes:"أين تغيّرت تغطية السوق؟",next:"ما إجراءات التغطية ومن المسؤول عنها؟"},
  cash:{priority:"ما قضايا التحصيل الأكثر خطورة؟",changes:"كيف تغيّر التحصيل منذ الرصد السابق؟"},
  offer:{next:"ما العروض التي تنتظر إجراءً؟",result:"ما الأثر المقاس للعروض؟"},
};

const priority={red:0,amber:1,green:2};
const nextTask=(record:Case)=>record.tasks.filter(task=>!task.proof).sort((a,b)=>a.due.localeCompare(b.due))[0];
const measured=(record:Case)=>displayOutcome(record)??0;

function matches(record:Case,question:QuestionId){
  switch(question){
    case "priority": return !terminal(record);
    case "evidence": return record.proofs.length>0;
    case "next": return !terminal(record);
    case "result": return displayOutcome(record)!==undefined;
    case "changes": return record.actual!==record.previousActual;
    case "projection": return record.topic==="sales"&&!terminal(record)&&projectedGap(record,7)!==null;
    case "repeat": return record.topic==="offer"&&record.stage==="closed"&&measured(record)>0;
    default: return true;
  }
}

function compare(a:Case,b:Case,question:QuestionId){
  switch(question){
    case "priority": return priority[a.severity]-priority[b.severity]||compareCases(a,b);
    case "result":
    case "repeat": return measured(b)-measured(a)||compareCases(a,b);
    case "changes": return Math.abs(b.actual-b.previousActual)-Math.abs(a.actual-a.previousActual)||compareCases(a,b);
    case "projection": return (projectedGap(b,7)??0)-(projectedGap(a,7)??0)||compareCases(a,b);
    case "next": return (nextTask(a)?.due||"9999").localeCompare(nextTask(b)?.due||"9999")||compareCases(a,b);
    default: return b.opened.localeCompare(a.opened)||a.id.localeCompare(b.id);
  }
}

function Answer({record,question}:{record:Case;question:QuestionId}){
  const task=nextTask(record);
  const measure=record.measures.at(-1);
  const projected=projectedGap(record,7);
  switch(question){
    case "priority":
      return <p>الخطورة {record.severity==="red"?"عالية":record.severity==="amber"?"متوسطة":"منخفضة"} · قيمة الفجوة {money(loss(record))}</p>;
    case "evidence":
      return <ul className="ask-me-evidence">{record.proofs.map((proof,index)=><li key={index}>
        <strong>{proof.label}</strong> · {proof.metric} <small>{proof.source} · {proof.basis==="documented"?"موثّق":"مؤشر"}</small>
      </li>)}</ul>;
    case "next":
      return <><p>{task?.action||record.plan}</p>{task&&<small>المسؤول {task.owner} · الموعد {task.due}</small>}</>;
    case "result":
    case "repeat":
      return <p>الأثر المقاس <strong>{money(measured(record))}</strong>{measure&&<small>مرجع القياس {measure.source}</small>}</p>;
    case "projection":
      return <p>الفجوة المقدّرة خلال 7 أيام <strong>{projected===null?"—":money(projected)}</strong>
        <small>على أساس استمرار المعدل المسجّل خلال {n(record.periodDays??0)} أيام.</small></p>;
    case "changes":
      return <p>الرصد السابق {money(record.previousActual)} · الحالي {money(record.actual)} · الفرق <strong>{money(record.actual-record.previousActual)}</strong></p>;
    default:
      return <p>{record.plan}</p>;
  }
}

function choices(values:string[]){
  return [...new Set(values.filter(Boolean))].sort((a,b)=>a.localeCompare(b,"ar"));
}

export function Ask({cases}:{cases:Case[]}){
  const [subject,setSubject]=useState<Subject>("all");
  const [city,setCity]=useState("");
  const [zone,setZone]=useState("");
  const [status,setStatus]=useState<Status>("all");
  const [selected,setSelected]=useState<QuestionId>("records");
  const topicCases=cases.filter(record=>subject==="all"||record.topic===subject);
  const cities=choices(topicCases.map(record=>record.city));
  const selectedCity=cities.includes(city)?city:"";
  const cityCases=topicCases.filter(record=>!selectedCity||record.city===selectedCity);
  const zones=choices(cityCases.map(record=>record.zone));
  const selectedZone=zones.includes(zone)?zone:"";
  const scope=cityCases.filter(record=>(!selectedZone||record.zone===selectedZone)&&
    (status==="all"||(status==="open"?!terminal(record):record.stage===status)));

  const preferred=bySubject[subject].filter(question=>
    (status==="all"||(status==="open"?question!=="repeat":!["priority","next","projection"].includes(question))));
  const available:QuestionId[]=["records",...preferred];
  if(available.length<4){
    const related:QuestionId[]=status==="closed"||status==="rejected"?["result","evidence","changes"]:["evidence","changes","priority"];
    for(const question of related)if(!available.includes(question))available.push(question);
  }
  const active=available.includes(selected)?selected:"records";
  const label=(question:QuestionId)=>(subject==="all"?undefined:subjectQuestions[subject]?.[question])??questions[question];
  const suggested=available.map(question=>({question,count:scope.filter(record=>matches(record,question)).length}))
    .sort((a,b)=>Number(b.count>0)-Number(a.count>0));
  const results=scope.filter(record=>matches(record,active)).sort((a,b)=>compare(a,b,active));
  const location=[selectedCity,selectedZone].filter(Boolean).join("، ");

  return <div className="ask-me">
    <Panel title="حدد نطاق السؤال" tail={<SlidersHorizontal size={17} aria-hidden="true"/>}>
      <div className="ask-me-filters">
        <label>الموضوع<select aria-label="الموضوع" value={subject} onChange={event=>{setSubject(event.target.value as Subject);setSelected("records");}}>
          <option value="all">كل الموضوعات</option>
          {Object.entries(topics).map(([key,title])=><option value={key} key={key}>{title}</option>)}
        </select></label>
        <label>المدينة<select aria-label="المدينة" value={selectedCity} onChange={event=>{setCity(event.target.value);setZone("");}}>
          <option value="">كل المدن</option>
          {cities.map(name=><option key={name}>{name}</option>)}
        </select></label>
        <label>المنطقة<select aria-label="المنطقة" value={selectedZone} onChange={event=>setZone(event.target.value)}>
          <option value="">كل المناطق</option>
          {zones.map(name=><option key={name}>{name}</option>)}
        </select></label>
        <label>حالة القضية<select aria-label="حالة القضية" value={status} onChange={event=>setStatus(event.target.value as Status)}>
          {Object.entries(statuses).map(([key,title])=><option value={key} key={key}>{title}</option>)}
        </select></label>
      </div>
    </Panel>
    <div className="ask-me-workspace">
      <Panel title="أسئلة مقترحة">
        <p className="ask-me-scope">{subject==="all"?"كل الموضوعات":topics[subject]} · {location||"كل المواقع"} · {statuses[status]}</p>
        <div className="ask-me-questions">
          {suggested.map(({question,count})=><button key={question} type="button" aria-pressed={active===question}
            onClick={()=>setSelected(question)}>
            <span>{label(question)}</span>
            <small>{n(count)} قضية</small>
          </button>)}
        </div>
      </Panel>
      <div className="ask-me-results" aria-live="polite">
        <Panel title={label(active)} tail={<Badge>{n(results.length)} نتيجة</Badge>}>
          {!results.length?<p className="ask-me-scope">لا توجد قضايا تطابق هذا السؤال ضمن الفلاتر الحالية. وسّع النطاق أو اختر سؤالًا آخر.</p>:
            <ul className="ask-me-records">
              {results.map(record=><li key={record.id}>
                <div className="ask-me-record-head">
                  <h3><Link href={"/cases/"+encodeURIComponent(record.id)}>{record.title} <ArrowUpLeft size={15} aria-hidden="true"/></Link></h3>
                  <Badge>{stages[record.stage]}</Badge>
                </div>
                <p className="ask-me-scope">{record.city}{record.zone?`، ${record.zone}`:""} · {topics[record.topic]}</p>
                <Answer record={record} question={active}/>
                <small>المصدر: سجل القضية <bdi>{record.id}</bdi></small>
              </li>)}
            </ul>}
        </Panel>
      </div>
    </div>
  </div>;
}
