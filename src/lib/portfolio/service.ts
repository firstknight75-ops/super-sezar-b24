import {randomUUID} from "node:crypto";
import type {SQLInputValue} from "node:sqlite";
import {db} from "../cycle/repository";
import {dateInBaghdad,daysFrom} from "../cycle/domain";
import {AccessError,activeAccounts} from "../access/server";
import {mayEditPortfolio,mayEditStrategy} from "../access/policy";
import type {AppUser} from "../dcb/types";
import type {StrategyDocument} from "../cycle/strategy";
import {licenseStatus} from "../licensing/server.mjs";
import {raidView} from "../raid/service";
import {measuredObjectives} from "./metrics";
import {widgets,type PortfolioCommand} from "./model";

type Plan={work:string;parent:string|null;unit:string|null;start:string|null;due:string|null};
type Unit={id:string;name:string;parent:string|null};
type Activity={id:string;work:string;label:string;kind:"activity"|"milestone";due:string;role:string|null;state:string;proof:string;updated:string};
type Link={before:string;after:string;why:string};
type Benefit={id:string;work:string;label:string;unit:string;due:string;baseline:number;target:number;direction:string};
type Reading={entity:string;kind:string;day:string;actual:number;reference:string};
type Role={id:string;name:string;department:string;unit:string|null;holder:string|null};
type Alert={id:string;label:string;detail:string;tab:string};
const get=<T>(sql:string,...args:SQLInputValue[])=>db().prepare(sql).all(...args) as T[];
const exec=(sql:string,...args:SQLInputValue[])=>db().prepare(sql).run(...args);
const requireThat=(ok:unknown,message:string,status=422)=>{
  if(!ok)throw new AccessError(status,message);
};
function document(){
  const row=db().prepare("SELECT payload FROM strategy_revisions ORDER BY version DESC LIMIT 1").get();
  return row?JSON.parse(String(row.payload)) as StrategyDocument:{vision:"",mission:"",objectives:[]};
}
function workList(doc:StrategyDocument){return doc.portfolio?.work??[];}
function companyAccounts(){
  return activeAccounts().filter(u=>!u.cities?.length&&u.role!=="admin");
}
function roleList(today:string){
  const allowed=new Set(companyAccounts().map(u=>u.id));
  return get<Role>(`SELECT f.*,m.unit,h.user_id AS holder FROM functional_role f
    LEFT JOIN portfolio_role_unit m ON m.role=f.id
    LEFT JOIN role_holder h ON h.role_id=f.id AND h.starts<=? AND h.ends>? ORDER BY f.name`,today,today)
    .map(role=>({...role,holder:role.holder&&allowed.has(role.holder)?role.holder:null}));
}
function reaches(start:string,target:string,edges:Link[]){
  const seen=new Set<string>(),pending=[start];
  while(pending.length){
    const next=pending.pop()!;
    if(next===target)return true;
    if(seen.has(next))continue;
    seen.add(next);
    for(const edge of edges)if(edge.before===next)pending.push(edge.after);
  }
  return false;
}
function hasGovernance(){
  const license=licenseStatus();
  return !license.required||license.features.includes("governance");
}
function update(actor:AppUser,c:PortfolioCommand){
  const today=dateInBaghdad(), now=new Date().toISOString(), doc=document();
  const work=workList(doc);
  const manager=mayEditStrategy(actor),planner=mayEditPortfolio(actor);
  const workItem=(id:string)=>work.find(item=>item.id===id);
  const units=get<Unit>("SELECT * FROM portfolio_unit");
  const checkUnit=(unit:string|null)=>requireThat(!unit||units.some(item=>item.id===unit),"الوحدة التنظيمية غير موجودة.");
  const roles=roleList(today);
  const checkRole=(role:string|null)=>requireThat(!role||hasGovernance()&&roles.some(item=>item.id===role),"الدور الوظيفي غير متاح.");
  const activities=get<Activity>("SELECT * FROM portfolio_activity");
  const links=get<Link>("SELECT * FROM portfolio_dependency");
  const plans=get<Plan>("SELECT * FROM portfolio_plan");
  const ordering=[...links,...activities.map(a=>({before:a.id,after:a.work,why:""})),
    ...plans.flatMap(p=>p.parent?[{before:p.work,after:p.parent,why:""}]:[])];
  const completed=(id:string)=>workItem(id)?.status==="complete"||activities.some(a=>a.id===id&&a.state==="done");
  const activeWork=(id:string)=>requireThat(workItem(id)&&!completed(id),"اختر عملاً موجودًا وغير مكتمل.");
  let entity:string|null=null;
  switch(c.action){
    case "unit": {
      requireThat(manager,"تعديل الهيكل من صلاحية المدير العام.",403);
      const id=c.id??randomUUID();
      checkUnit(c.parent);
      requireThat(!c.id||units.some(u=>u.id===c.id),"الوحدة غير موجودة.",404);
      requireThat(!c.parent||!reaches(id,c.parent,units.flatMap(u=>u.parent?[{before:u.parent,after:u.id,why:""}]:[])),
        "اختيار هذه الوحدة الأم يسبب حلقة.");
      requireThat(!units.some(u=>u.id!==id&&u.name===c.name&&u.parent===c.parent),"اسم الوحدة مستخدم ضمن المستوى نفسه.",409);
      exec("INSERT INTO portfolio_unit VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,parent=excluded.parent",id,c.name,c.parent);
      entity=id;
      break;
    }
    case "role-unit":
      requireThat(manager,"ربط الأدوار من صلاحية المدير العام.",403);
      checkRole(c.role);
      checkUnit(c.unit);
      if(c.unit)exec("INSERT INTO portfolio_role_unit VALUES(?,?) ON CONFLICT(role) DO UPDATE SET unit=excluded.unit",c.role,c.unit);
      else exec("DELETE FROM portfolio_role_unit WHERE role=?",c.role);
      entity=c.role;
      break;
    case "plan": {
      requireThat(planner,"تخطيط المحفظة يتطلب صلاحية إدارة الأعمال.",403);
      activeWork(c.work);
      checkUnit(c.unit);
      requireThat(!c.start||!c.due||c.start<=c.due,"نهاية العمل تسبق بدايته.");
      if(c.parent){
        const parent=workItem(c.parent);
        const child=workItem(c.work)!;
        const levels={initiative:1,programme:2,project:3};
        requireThat(!reaches(c.parent,c.work,ordering),"ترتيب الأعمال يسبب حلقة مع التبعيات.",409);
        requireThat(parent&&parent.status!=="complete"&&levels[parent.kind]<levels[child.kind]&&parent.resultId===child.resultId,
          "اختر مبادرة أو برنامجًا أعلى مرتبطًا بالنتيجة نفسها.");
      }
      if(c.parent||c.unit||c.start||c.due)exec(`INSERT INTO portfolio_plan VALUES(?,?,?,?,?)
        ON CONFLICT(work) DO UPDATE SET parent=excluded.parent,unit=excluded.unit,start=excluded.start,due=excluded.due`,
        c.work,c.parent,c.unit,c.start,c.due);
      else exec("DELETE FROM portfolio_plan WHERE work=?",c.work);
      entity=c.work;
      break;
    }
    case "activity": {
      requireThat(planner,"تخطيط النشاط يتطلب صلاحية إدارة الأعمال.",403);
      activeWork(c.work);
      checkRole(c.role);
      const id=c.id??randomUUID();
      const existing=activities.find(a=>a.id===id);
      requireThat(!c.id||existing?.work===c.work&&existing.state!=="done","النشاط المكتمل أو التابع لعمل آخر غير قابل للتعديل.");
      requireThat(!activities.some(a=>a.id!==id&&a.work===c.work&&a.kind===c.kind&&a.label===c.label),"يوجد نشاط بهذا الاسم والنوع ضمن العمل.",409);
      exec(`INSERT INTO portfolio_activity(id,work,label,kind,due,role,state,updated) VALUES(?,?,?,?,?,?,'pending',?)
        ON CONFLICT(id) DO UPDATE SET label=excluded.label,kind=excluded.kind,due=excluded.due,role=excluded.role,updated=excluded.updated`,
        id,c.work,c.label,c.kind,c.due,c.role,now);
      entity=id;
      break;
    }
    case "progress": {
      const a=activities.find(a=>a.id===c.id);
      if(!a)throw new AccessError(404,"النشاط غير موجود.");
      requireThat(planner||!!a.role&&hasGovernance()&&roles.some(role=>role.id===a.role&&role.holder===actor.id),"هذا النشاط خارج مسؤوليتك.",403);
      activeWork(a.work);
      if(c.state==="done"){
        requireThat(c.proof.length>=3,"أدخل مرجع إثبات الإنجاز.");
        requireThat(!links.some(l=>l.after===a.id&&!completed(l.before)),"لا يمكن إكمال النشاط قبل إنجاز التبعيات.",409);
      }else if(completed(a.id)){
        requireThat(planner,"إعادة فتح النشاط تحتاج صلاحية التخطيط.",403);
        requireThat(!links.some(l=>l.before===a.id&&completed(l.after)),"هناك بند مكتمل يعتمد على هذا النشاط.",409);
      }
      exec("UPDATE portfolio_activity SET state=?,proof=?,updated=? WHERE id=?",c.state,c.proof,now,a.id);
      entity=a.id;
      break;
    }
    case "link":
      requireThat(planner,"تعديل التبعيات يتطلب صلاحية إدارة الأعمال.",403);
      requireThat([c.before,c.after].every(id=>workItem(id)||activities.some(a=>a.id===id)),"اختر بندين موجودين.");
      requireThat(!completed(c.after)||completed(c.before),"لا يمكن تعليق بند مكتمل على بند مفتوح.",409);
      requireThat(!reaches(c.after,c.before,ordering),"هذه التبعية تسبب حلقة.",409);
      exec("INSERT INTO portfolio_dependency VALUES(?,?,?) ON CONFLICT(before,after) DO UPDATE SET why=excluded.why",c.before,c.after,c.why);
      entity=c.after;
      break;
    case "unlink":
      requireThat(planner,"إزالة التبعية تتطلب صلاحية إدارة الأعمال.",403);
      exec("DELETE FROM portfolio_dependency WHERE before=? AND after=?",c.before,c.after);
      entity=c.after;
      break;
    case "benefit": {
      requireThat(planner,"تعريف المنافع يتطلب صلاحية إدارة الأعمال.",403);
      requireThat(workItem(c.work),"اختر عملاً موجودًا.");
      requireThat(c.direction==="increase"?c.target>c.baseline:c.target<c.baseline,"راجع اتجاه المستهدف وخط الأساس.");
      const old=c.id?get<Benefit>("SELECT * FROM portfolio_benefit WHERE id=?",c.id)[0]:undefined;
      const recorded=c.id&&!!get<Reading>("SELECT day FROM portfolio_reading WHERE entity=? AND kind='benefit' LIMIT 1",c.id).length;
      requireThat(!c.id||old?.work===c.work&&(!recorded||old.unit===c.unit&&old.direction===c.direction),
        "لا يمكن نقل المنفعة أو تغيير وحدة قياسها بعد تسجيل القراءة.");
      const id=c.id??randomUUID();
      exec(`INSERT INTO portfolio_benefit VALUES(?,?,?,?,?,?,?,?)
        ON CONFLICT(id) DO UPDATE SET label=excluded.label,unit=excluded.unit,due=excluded.due,baseline=excluded.baseline,
        target=excluded.target,direction=excluded.direction`,id,c.work,c.label,c.unit,c.due,c.baseline,c.target,c.direction);
      entity=id;
      break;
    }
    case "reading": {
      requireThat(c.day<=today,"تاريخ القراءة في المستقبل.");
      if(c.kind==="metric"){
        requireThat(manager,"اعتماد القراءة الاستراتيجية من صلاحية المدير العام.",403);
        const owner=doc.objectives.find(o=>o.metrics.some(m=>m.id===c.id&&m.source.mode==="manual"));
        requireThat(owner&&c.day>=owner.start&&c.day<=owner.end,"اختر مؤشرًا يدويًا وتاريخًا داخل فترة الهدف.");
      }else{
        requireThat(planner,"تسجيل تحقق المنفعة يتطلب صلاحية إدارة الأعمال.",403);
        requireThat(get("SELECT id FROM portfolio_benefit WHERE id=?",c.id).length,"المنفعة غير موجودة.");
      }
      exec(`INSERT INTO portfolio_reading VALUES(?,?,?,?,?,?)
        ON CONFLICT(entity,kind,day) DO UPDATE SET actual=excluded.actual,reference=excluded.reference,actor=excluded.actor`,
        c.id,c.kind,c.day,c.actual,c.reference,actor.id);
      entity=c.id;
      break;
    }
    case "seen":
      exec("INSERT OR IGNORE INTO portfolio_seen VALUES(?,?)",actor.id,c.alert);
      break;
    case "dashboard":
      requireThat(c.view!=="board"||manager,"لوحة مجلس الإدارة مخصصة للمدير العام.",403);
      checkUnit(c.unit);
      exec("INSERT INTO portfolio_board VALUES(?,?,?,?) ON CONFLICT(user,view) DO UPDATE SET unit=excluded.unit,widgets=excluded.widgets",
        actor.id,c.view,c.unit,JSON.stringify([...new Set(c.widgets)]));
      break;
  }
  if(entity)exec("INSERT INTO portfolio_event(entity,action,actor,at,detail) VALUES(?,?,?,?,?)",
    entity,c.action,actor.id,now,JSON.stringify(c));
}
export function applyPortfolio(actor:AppUser,c:PortfolioCommand){
  const d=db();
  d.exec("BEGIN IMMEDIATE");
  try{update(actor,c);d.exec("COMMIT");}
  finally{if(d.isTransaction)d.exec("ROLLBACK");}
}

function notificationRows(actor:AppUser,today:string,activity:Activity[],roles:Role[],plans:Plan[],titles:ReadonlyMap<string,string>){
  const lead=mayEditStrategy(actor);
  const ownRoles=new Set(roles.filter(role=>role.holder===actor.id).map(role=>role.id));
  const seen=new Set(get<{alert:string}>("SELECT alert FROM portfolio_seen WHERE user=?",actor.id).map(r=>r.alert));
  const upcoming=daysFrom(today,7);
  const alerts:Alert[]=activity.filter(a=>a.state!=="done"&&
    (lead&&a.due<=upcoming||!!a.role&&ownRoles.has(a.role)))
    .map(a=>{
      const status=a.due<today?"late":a.due<=upcoming?"near":"assigned";
      return {id:`${a.id}:${a.role??""}:${a.due}:${status}`,label:a.label,
        detail:`${status==="late"?"متأخر":status==="near"?"موعد قريب":"نشاط مسند"} · ${a.due}`,tab:"execution"};
    });
  if(lead){
    const benefits=get<Benefit>("SELECT * FROM portfolio_benefit WHERE due<? ORDER BY due LIMIT 100",today);
    for(const b of benefits){
      const reading=get<Reading>("SELECT actual FROM portfolio_reading WHERE entity=? AND kind='benefit' ORDER BY day DESC LIMIT 1",b.id)[0];
      if(!reading||(b.direction==="increase"?reading.actual<b.target:reading.actual>b.target))
        alerts.push({id:`${b.id}:${b.due}:benefit`,label:b.label,detail:"تأخر تحقق المنفعة · "+b.due,tab:"value"});
    }
    for(const p of plans)if(p.due&&p.due<today){
      alerts.push({id:`${p.work}:${p.due}:late`,label:titles.get(p.work)??"عمل استراتيجي متأخر",detail:"تأخر العمل · "+p.due,tab:"execution"});
    }
  }
  return alerts.filter(a=>!seen.has(a.id)).sort((a,b)=>a.detail.localeCompare(b.detail)).slice(0,80);
}

export function portfolioInbox(actor:AppUser){
  const today=dateInBaghdad();
  const work=new Map(workList(document()).filter(w=>w.status!=="complete").map(w=>[w.id,w.title]));
  return notificationRows(actor,today,get<Activity>("SELECT * FROM portfolio_activity").filter(a=>work.has(a.work)),
    hasGovernance()?roleList(today):[],get<Plan>("SELECT * FROM portfolio_plan").filter(p=>work.has(p.work)),work);
}

export function portfolioTasks(actor:AppUser){
  if(!hasGovernance())return [];
  const today=dateInBaghdad();
  const roles=new Set(roleList(today).filter(r=>r.holder===actor.id).map(r=>r.id));
  const work=new Set(workList(document()).filter(w=>w.status!=="complete").map(w=>w.id));
  return get<Activity>("SELECT * FROM portfolio_activity ORDER BY due")
    .filter(a=>a.role&&roles.has(a.role)&&work.has(a.work)&&a.state!=="done")
    .map(a=>({id:a.id,label:a.label,due:a.due,state:a.state,proof:a.proof}));
}

export async function portfolioView(actor:AppUser){
  const today=dateInBaghdad(),doc=document();
  const objectives=measuredObjectives(doc,today);
  const governance=hasGovernance();
  const roleRows=governance?roleList(today):[];
  const units=get<Unit>("SELECT * FROM portfolio_unit ORDER BY name");
  const plans=get<Plan>("SELECT * FROM portfolio_plan");
  const all=workList(doc);
  const tasks=get<Activity>("SELECT * FROM portfolio_activity ORDER BY due,label");
  const rawLinks=get<Link>("SELECT * FROM portfolio_dependency");
  const done=(id:string)=>all.some(w=>w.id===id&&w.status==="complete")||tasks.some(a=>a.id===id&&a.state==="done");
  const blockers=(id:string)=>rawLinks.filter(l=>l.after===id&&!done(l.before)).map(l=>l.before);
  const activities=tasks.map(a=>({...a,late:a.state!=="done"&&a.due<today,blockers:blockers(a.id)}));
  const work=all.map(item=>{
    const plan=plans.find(p=>p.work===item.id);
    const children=activities.filter(a=>a.work===item.id);
    return {...item,plan,late:!!plan?.due&&plan.due<today&&item.status!=="complete",
      blockers:blockers(item.id),done:children.filter(a=>a.state==="done").length,total:children.length};
  });
  const histories=get<Reading>("SELECT entity,kind,day,actual,reference FROM portfolio_reading ORDER BY day DESC");
  const benefits=get<Benefit>("SELECT * FROM portfolio_benefit ORDER BY due,label").map(item=>{
    const history=histories.filter(r=>r.kind==="benefit"&&r.entity===item.id);
    const latest=history[0]??null;
    const progress=latest?(latest.actual-item.baseline)/(item.target-item.baseline)*100:null;
    return {...item,history,latest,progress,late:item.due<today&&(progress===null||progress<100)};
  });
  const raid=governance?await raidView(actor):null;
  const ids=new Set([...work.map(w=>w.id),...objectives.flatMap(o=>o.metrics.map(m=>m.id))]);
  const raidItems=(raid?.items??[]).filter(item=>ids.has(item.nodeId));
  const accountNames=new Map(companyAccounts().map(u=>[u.id,u.name]));
  const roles=roleRows.map(role=>({...role,holderName:role.holder?accountNames.get(role.holder)??null:null}));
  const settings=get<{view:string;unit:string|null;widgets:string}>("SELECT view,unit,widgets FROM portfolio_board WHERE user=?",actor.id)
    .map(s=>({...s,widgets:JSON.parse(s.widgets) as typeof widgets[number][]}));
  const visibleMetricIds=new Set(objectives.flatMap(o=>o.metrics.map(m=>m.id)));
  const audit=get<{seq:number;entity:string;action:string;actor:string;at:string}>("SELECT seq,entity,action,actor,at FROM portfolio_event ORDER BY seq DESC LIMIT 80")
    .map(row=>({...row,actor:accountNames.get(String(row.actor))??"حساب سابق"}));
  const metrics={
    works:work.length,completed:work.filter(w=>w.status==="complete").length,
    late:work.filter(w=>w.late).length,blocked:work.filter(w=>w.blockers.length).length,
    milestones:activities.filter(a=>a.kind==="milestone").length,lateActivities:activities.filter(a=>a.late).length,
    objectives:objectives.length,offTrack:objectives.filter(o=>o.progress.rag==="red").length,
    openRaid:raidItems.filter(r=>r.status==="open"||r.status==="submitted").length,
    benefits:benefits.length,realized:benefits.filter(b=>b.progress!==null&&b.progress>=100).length,
  };
  // Preserve one daily company report, replacing that day's live snapshot when refreshed.
  if(mayEditStrategy(actor)){
    const at=new Date().toISOString(),payload=JSON.stringify(metrics);
    exec(`INSERT INTO portfolio_snapshot VALUES(?,?,?)
      ON CONFLICT(day) DO UPDATE SET at=excluded.at,metrics=excluded.metrics WHERE metrics<>excluded.metrics`,today,at,payload);
  }
  const snapshots=get<{day:string;at:string;metrics:string}>("SELECT * FROM portfolio_snapshot ORDER BY day DESC LIMIT 60")
    .map(s=>{
      const values=JSON.parse(s.metrics) as typeof metrics;
      return {...s,metrics:governance?values:{...values,openRaid:0}};
    });
  const participants=governance?get<{item_id:string;kind:string;role_id:string;addressed_user:string|null;requested_at:string|null;replied_at:string|null;seen_at:string|null}>(`
    SELECT item_id,kind,role_id,addressed_user,requested_at,replied_at,seen_at FROM raid_participant`):[];
  const raci=raidItems.map(r=>({
    id:r.id,title:r.title,nodeId:r.nodeId,kind:r.kind,status:r.status,due:r.due,
    accountable:r.accountability.roleId,executor:r.executorRole,actualOwner:r.accountability.userId?accountNames.get(r.accountability.userId)??null:null,
    source:r.accountability.source,
    consulted:participants.filter(p=>p.item_id===r.id&&p.kind==="C").map(p=>({role:p.role_id,done:!!p.replied_at})),
    informed:participants.filter(p=>p.item_id===r.id&&p.kind==="I").map(p=>({role:p.role_id,done:!!p.seen_at})),
  }));
  return {today,actor:actor.id,manager:mayEditStrategy(actor),planner:mayEditPortfolio(actor),governance,
    units,roles,work,activities,links:rawLinks,benefits,objectives,settings,audit,metrics,snapshots,raci,
    readings:histories.filter(r=>r.kind==="metric"&&visibleMetricIds.has(r.entity)),
    alerts:notificationRows(actor,today,tasks,roleRows,plans.filter(p=>!done(p.work)),new Map(work.map(w=>[w.id,w.title])))};
}
export type PortfolioView=Awaited<ReturnType<typeof portfolioView>>;
