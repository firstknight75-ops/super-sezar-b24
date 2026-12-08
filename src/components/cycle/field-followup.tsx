"use client";

import Link from "next/link";
import {useState} from "react";
import {CityFilter,ReportMap} from "./reports";
import {DataBars} from "@/components/dcb/analytics";
import {type Case} from "@/lib/cycle/domain";
import {Kpi,Panel,n} from "./ui";

export function FieldFollowup({cases,today}:{cases:Case[];today:string}){
  const [city,setCity]=useState("");
  const [stage,setStage]=useState("");
  const all=cases.filter(record=>["assigned","impact","closed"].includes(record.stage)).flatMap(record=>
    record.tasks.map(task=>({record,task,status:task.proof?"completed":task.due<today?"late":"waiting"})));
  const visible=all.filter(row=>!stage||row.status===stage);
  const tasks=visible.filter(row=>!city||row.record.city===city);
  const cities=[...new Set(all.map(row=>row.record.city))].sort((a,b)=>a.localeCompare(b,"ar"));
  const completed=tasks.filter(row=>row.status==="completed").length;
  const late=tasks.filter(row=>row.status==="late").length;
  const waiting=tasks.length-completed-late;
  const byCity=new Map<string,number>();
  for(const {record,status} of tasks)if(status==="late")byCity.set(record.city,(byCity.get(record.city)??0)+1);
  return <div className="report-page">
    <Panel title="تقرير متابعة التنفيذ"><div className="desk-filters report-filters">
      <CityFilter city={city} cities={cities} onCity={setCity}/>
      <label>حالة التنفيذ<select aria-label="حالة التنفيذ" value={stage} onChange={event=>setStage(event.target.value)}>
        <option value="">كل الحالات</option><option value="completed">موثّقة التنفيذ</option>
        <option value="waiting">ضمن الموعد</option><option value="late">متأخرة</option>
      </select></label>
    </div></Panel>
    <div className="cc-kpis">
      <Kpi label="المهام المكلّفة" value={n(tasks.length)}/>
      <Kpi label="موثّقة التنفيذ" value={n(completed)} tone="ok"/>
      <Kpi label="ضمن الموعد" value={n(waiting)}/>
      <Kpi label="متأخرة" value={n(late)} tone="danger"/>
    </div>
    <div className="cc-grid2 report-visuals">
      <ReportMap title="خريطة مهام التنفيذ" rows={visible.map(row=>({city:row.record.city,value:1}))}
        city={city} onCity={setCity} unit="عدد المهام"/>
      <div className="report-page">
      <DataBars title="توزيع المهام حسب الحالة" unit="مهمة" source="المواعيد وأدلة التنفيذ في سجل القضايا"
        rows={[{id:"completed",label:"موثّقة التنفيذ",value:completed,tone:"success"},
          {id:"waiting",label:"ضمن الموعد",value:waiting,tone:"default"},{id:"late",label:"متأخرة",value:late,tone:"risk"}]}/>
      {byCity.size>0?<DataBars title="المهام المتأخرة حسب المدينة" unit="مهمة" source="المهام التي تجاوزت الموعد دون إثبات"
        rows={[...byCity].sort((a,b)=>b[1]-a[1]).map(([city,value])=>({id:city,label:city,value,tone:"risk"}))}/>:
        <Panel title="المهام المتأخرة حسب المدينة"><p>لا توجد مهام متأخرة في نطاقك.</p></Panel>}
      </div>
    </div>
    <Panel title="من ينفذ، ومتى؟">
      {!tasks.length&&<p>لا توجد مهام مكلّفة ضمن نطاقك.</p>}
      {tasks.sort((a,b)=>Number(a.status==="completed")-Number(b.status==="completed")||a.task.due.localeCompare(b.task.due))
        .map(({record,task,status},index)=><article className="desk-row" key={record.id+":"+index}>
          <div><Link href={"/cases/"+encodeURIComponent(record.id)}>{task.action}</Link>
            <small>{task.owner} · {task.due} · {record.title}</small></div>
          <span>{task.proof||(status==="late"?"تجاوزت الموعد · بانتظار المرجع":"بانتظار المرجع")}</span>
        </article>)}
    </Panel>
  </div>;
}
