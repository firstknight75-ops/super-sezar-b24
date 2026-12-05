import {validDecisionIQD} from "./money";
import {schedule,finalWindow, daysFrom, measureMet, roles, type Case, type Role, type State } from "./domain";

export class CycleError extends Error {
  constructor(public status:number, message:string) { super(message); }
}
function need(check:unknown,message:string,status=422):asserts check {
  if(!check) throw new CycleError(status,message);
}
function note(value:unknown,name:string) {
  need(typeof value==="string"&&value.trim().length>0&&value.trim().length<=250,`أدخل ${name} بحد أقصى 250 محرفاً.`);
  return value.trim();
}
function integer(value:unknown, max:number) {
  need(validDecisionIQD(value,0,max),"راجع المبلغ المدخل.");
  return value;
}
function only(role:Role,allowed:Role) { need(role===allowed,`الإجراء من اختصاص ${roles[allowed].label} في العرض.`,403); }

function event(c:Case,actor:string,at:string,action:string,detail:string) {
  c.log.push({actor,at,action,note:detail}); c.version++;
}
export function apply(state:State, command:Record<string,unknown>,today:string,at:string) {
  const role=command.role;
  need(typeof role==="string"&&Object.hasOwn(roles,role),"اختر منظور عرض معروف.",403);
  const actor=role as Role;
  const actorName=typeof command.actorLabel==="string"?command.actorLabel:roles[actor].person;
  const action=note(command.action,"الإجراء");
  const request=command.request;
  need(typeof request==="string"&&/^[a-f0-9-]{36}$/i.test(request),"معرّف الطلب غير صالح.");
  const encoded=JSON.stringify(command);
  if(Object.hasOwn(state.requests,request)) {
    need(state.requests[request]===encoded,"معرّف الطلب مرتبط بإجراء مختلف.",409);
    return state;
  }
  if(action==="visits-assign") {
    only(actor,"sales");
    const city=note(command.city,"المدينة");
    const list=state.visits.filter(row=>row.city===city).sort((a,b)=>b.risk-a.risk||a.id.localeCompare(b.id)).slice(0,15);
    need(list.length>0,"لا توجد زيارات مجدولة لهذه المدينة.");
    list.forEach(row=>{ row.assigned=true; });
  } else if(action==="visit-proof") {
    only(actor,"sales");
    const row=state.visits.find(x=>x.id===command.id);
    need(row?.assigned,"كلّف الزيارة أولاً.",409);
    need(!row.sold,"وثّق الأثر من قبل.",409);
    const sold=integer(command.sold,1e11);
    row.proof=note(command.source,"مرجع الزيارة أو الفاتورة");
    row.sold=sold;
    if(sold===0) row.noSale=note(command.reason,"سبب عدم البيع");
    else delete row.noSale;
  } else {
    const c=state.cases.find(x=>x.id===command.id);
    need(c,"القضية غير موجودة.",404);
    need(c.version===command.version,"تغيرت القضية. حدّثها قبل إرسال الإجراء.",409);
    if(action==="request-opinion"){
      only(actor,"gm");need(c.stage==="proposed","خرجت القضية من مرحلة المراجعة.",409);
      event(c,actorName,at,"طلب رأي المالية",note(command.note,"سؤال المالك"));
    } else if(action==="finance-review"){
      need(c.stage==="proposed","انتهت مراجعة المقترح.",409);
      event(c,actorName,at,"رأي المالية",note(command.note,"الرأي المالي"));
    } else if(action==="approve"||action==="reject"||action==="change"){
      only(actor,"gm");
      need(c.stage==="proposed","القضية خرجت من مرحلة المراجعة.",409);
      if(action==="approve") {
        if(c.offer) need(!state.cases.some(prior=>prior.id!==c.id&&prior.stage==="closed"&&prior.city===c.city&&prior.product===c.product&&prior.offer?.channel===c.offer?.channel&&prior.measures.length&&prior.measures.at(-1)!.actual<prior.budget),"هناك عرض مماثل انتهى بخسارة. عدّل الاستهداف قبل الاعتماد.");
        c.stage="approved"; c.approvedAt=today;
        event(c,actorName,at,"اعتماد الخطة",c.plan);
      } else if(action==="reject") {
        c.stage="rejected";event(c,actorName,at,"رفض الخطة",note(command.note,"سبب الرفض"));
      } else {
        c.plan=note(command.note,"الخطة المعدلة");event(c,actorName,at,"تعديل الخطة",c.plan);
      }
    } else if(action==="assign") {
      only(actor,"gm");
      need(c.stage==="approved","اعتمد الخطة أولاً.",409);
      const entries=command.tasks;
      need(Array.isArray(entries)&&entries.length===c.tasks.length,"حدّد مكلفاً وموعداً لكل إجراء.");
      for(const task of c.tasks) {
        const t=entries.find(x=>x?.role===task.role);
        task.owner=note(t?.owner,"اسم المكلف");
        task.ownerId=typeof t?.ownerId==="string"?t.ownerId:undefined;
        need(task.owner.length<=90,"اسم المكلف يتجاوز 90 محرفاً.");
        const due=t?.due;
        need(typeof due==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(due)&&due>=today&&due<=daysFrom(today,90),"موعد التكليف يجب أن يقع خلال 90 يوماً قادمة.");
        const parsed=new Date(due+"T00:00:00Z");
        need(Number.isFinite(+parsed)&&parsed.toISOString().slice(0,10)===due,"موعد التكليف غير صالح.");
        task.due=due;
      }
      c.assignedAt=today;c.stage="assigned"; event(c,actorName,at,"تكليف التنفيذ",c.tasks.map(x=>x.owner+" · "+x.due).join("، "));
    } else if(action==="proof") {
      need(c.stage==="assigned","لا توجد مهمة مفتوحة لإثبات التنفيذ.",409);
      const task=c.tasks.find(x=>x.role===actor);
      need(task&&!task.proof,"أُثبت تنفيذ هذا الإجراء من قبل.",409);
      const ref=note(command.source,"مرجع التنفيذ");
      need(!state.cases.some(item=>item.tasks.some(t=>t.proof===ref)||item.measures.some(m=>m.source===ref)),"استُخدم هذا المرجع سابقاً.");
      task.proof=ref;task.completedAt=today;
      if(c.tasks.every(x=>x.proof))c.stage="impact";
      event(c,actorName,at,"إثبات التنفيذ",task.proof);
    } else if(action==="measure") {
      only(actor,"gm");
      need(c.stage==="impact"&&c.measurementStart,"أكمل التنفيذ قبل قياس الأثر.",409);
      const offset=command.offset;
      need(typeof offset==="number"&&schedule(c).includes(offset),"نافذة القياس غير صالحة.");
      need(today>=daysFrom(c.measurementStart,offset),"يوم القياس لم يحن بعد.",409);
      const prev=c.measures.at(-1);
      need(!prev||offset>prev.offset,"اختر نافذة أحدث من القياس المسجل.",409);
      const source=note(command.source,"مرجع دليل الأثر");
      need(!state.cases.some(item=>item.tasks.some(t=>t.proof===source)||item.measures.some(m=>m.source===source)),"استخدم مرجع قياس مستقل وغير مكرر.");
      const min=c.approval?.operation==="case_lab"?-1e13:0;
      need(validDecisionIQD(command.actual,min),"راجع قيمة الأثر المسجلة.");
      const actual=command.actual;
      c.measures.push({offset,actual,source,at});
      event(c,actorName,at,"قياس الأثر",`${offset} أيام · ${source} · ${actual}`);
      if(offset===finalWindow(c)&&measureMet(c,actual)) {
        c.stage="closed";c.closedAt=today;event(c,actorName,at,"إغلاق بالأثر",c.measureKind==="daily-sales"?"بلغت المبيعات اليومية 90٪ من الهدف في نافذة القياس النهائية":"تحقق الأثر الصافي المستهدف في نافذة القياس النهائية");
      } else if(offset===finalWindow(c)) {
        event(c,actorName,at,"الأثر دون المستهدف","أبقِ القضية مفتوحة وحدد دورة معالجة جديدة");
      }
    } else if(action==="retry") {
      only(actor,"gm");
      need(c.stage==="impact"&&c.measures.at(-1)?.offset===finalWindow(c),"أكمل القياس النهائي أولاً.",409);
      const oldMeasures=c.measures.map(x=>`${x.offset}:${x.actual} (${x.source})`).join("، ");
      c.plan=note(command.note,"خطة التصحيح");
      c.stage="approved";c.approvedAt=today;delete c.assignedAt;delete c.measurementStart;
      c.measures=[];c.tasks.forEach(task=>{delete task.proof;delete task.completedAt;});
      event(c,actorName,at,"فتح دورة تصحيح",oldMeasures+" | "+c.plan);
    } else if(action==="stop") {
      only(actor,"gm");
      need(c.topic==="offer"&&(c.stage==="impact"||c.stage==="assigned"),"العرض غير جارٍ.",409);
      c.stage="rejected";event(c,actorName,at,"إيقاف العرض",note(command.note,"سبب الإيقاف"));
    } else throw new CycleError(422,"الإجراء غير معروف.");
  }
  state.requests[request]=encoded;
  const keys=Object.keys(state.requests);
  if(keys.length>500)delete state.requests[keys[0]];
  return state;
}
