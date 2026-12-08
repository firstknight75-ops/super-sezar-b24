import type {DatabaseSync} from "node:sqlite";
import {dateInBaghdad,daysFrom} from "./domain";
import {catalog} from "./intake-catalog";

const feeds=[
  {id:"sales",name:"المبيعات والخطط",weight:20,sources:["invoices","salesTargets"]},
  {id:"stock",name:"المخزون والتحويلات",weight:15,sources:["batches","transfers"]},
  {id:"cash",name:"التحصيل والذمم",weight:15,sources:["collections","receivables"]},
  {id:"finance",name:"الميزانية والتكاليف",weight:15,sources:["budgets","expenses","costs"]},
  {id:"commercial",name:"التسعير والعروض",weight:10,sources:["pricing","campaigns"]},
  {id:"field",name:"التغطية والمنافسة",weight:10,sources:["visits","competition"]},
  {id:"supply",name:"الموردون والسعات",weight:10,sources:["supplierDeliveries","logistics"]},
  {id:"master",name:"البيانات الأساسية",weight:5,sources:["products","branches","customers","vendors"]},
] as const;

const staticSources=new Set(["products","branches","customers","vendors","logistics"]);
const monthlySources=new Set(["salesTargets","budgets"]);
export const sourceStaleScore=50;

type Row={dataset:string;date:string|null;reference:string|null;city:string|null};
type Measure={records:number;latest:string|null};

export function reliabilityReport(db:DatabaseSync,cities:string[],today=dateInBaghdad()){
  const scoped=cities.length>0;
  // Resolve a branch or customer only when a location is explicitly registered.
  const rows=db.prepare(`SELECT r.dataset,
      coalesce(json_extract(r.data,'$.date'),json_extract(r.data,'$.month'),json_extract(r.data,'$.received')) AS date,
      json_extract(r.data,'$.source') AS reference,
      coalesce(json_extract(r.data,'$.city'),json_extract(branch.data,'$.city'),json_extract(customer.data,'$.city')) AS city
    FROM intake_register r
    LEFT JOIN intake_register branch ON branch.dataset='branches'
      AND branch.record_key=json_array(json_extract(r.data,'$.branch'))
    LEFT JOIN intake_register customer ON customer.dataset='customers'
      AND customer.record_key=json_array(json_extract(r.data,'$.customer'))`).all() as unknown as Row[];
  const received=new Map<string,Measure>();
  for(const row of rows){
    if(!row.reference?.trim()||(scoped&&(!row.city||!cities.includes(row.city))))continue;
    const old=received.get(row.dataset)??{records:0,latest:null};
    const date=row.date&&row.date<=today?row.date:null;
    old.records++;
    if(date&&(!old.latest||date>old.latest))old.latest=date;
    received.set(row.dataset,old);
  }
  const groups=feeds.map(group=>{
    const sources=group.sources.map(id=>{
      const current=received.get(id)??{records:0,latest:null};
      const maxAge=staticSources.has(id)?null:monthlySources.has(id)?62:30;
      const currentWindow=maxAge===null||!!current.latest&&current.latest>=daysFrom(today,-maxAge);
      const level=current.records?(currentWindow?100:sourceStaleScore):0;
      return {id,name:catalog[id].label,records:current.records,latest:current.latest,maxAge,level,
        potential:(100-level)*group.weight/(100*group.sources.length)};
    });
    const level=sources.reduce((sum,item)=>sum+item.level,0)/sources.length;
    return {id:group.id,name:group.name,weight:group.weight,sources,level};
  });
  return {today,scoped,groups,score:groups.reduce((sum,group)=>sum+group.level*group.weight/100,0)};
}
