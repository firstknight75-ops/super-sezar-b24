import {z} from "zod";

export const distributionDepartments={
  warehouse:"المستودع",logistics:"اللوجستيات",sales:"المبيعات",service:"خدمة العملاء",
  purchasing:"المشتريات",finance:"المالية",
} as const;
export type DistributionDepartment=keyof typeof distributionDepartments;
export const departments=z.enum(["warehouse","logistics","sales","service","purchasing","finance"]);
export const workKinds={programme:"برنامج",project:"مشروع",initiative:"مبادرة"} as const;
// نسبة الأثر المنسوب للعمل على القضية. القيمة القديمة legacy للسجلات التي سبقت إضافة النسبة.
export const impactBasisInput=z.enum(["direct","shared","allocated","estimated"]);
export type ImpactBasis=z.infer<typeof impactBasisInput>|"legacy";
export const impactBasisLabels:Record<ImpactBasis,string>={
  direct:"أثر كامل منسوب لهذا العمل",
  shared:"نتيجة مشتركة بين عدة أعمال",
  allocated:"توزيع نسبي بحسب مساهمة موثقة",
  estimated:"تقدير موثق بلا قياس مباشر",
  legacy:"غير مذكور (سجل سابق)",
};

export const distributionLibrary=[
  {id:"units-hour",area:"مركز التوزيع",title:"الوحدات لكل ساعة عمل",unit:"وحدة/ساعة",direction:"increase",teams:["warehouse"]},
  {id:"pick-accuracy",area:"مركز التوزيع",title:"دقة الانتقاء",unit:"٪",direction:"increase",teams:["warehouse"]},
  {id:"perfect-order",area:"مركز التوزيع",title:"نسبة الطلب المثالي",unit:"٪",direction:"increase",teams:["warehouse","sales","service"]},
  {id:"cube",area:"مركز التوزيع",title:"استغلال المساحة",unit:"٪",direction:"increase",teams:["warehouse"]},
  {id:"downtime",area:"مركز التوزيع",title:"توقف معدات المناولة",unit:"ساعة",direction:"decrease",teams:["warehouse"]},
  {id:"on-time",area:"الميل الأخير",title:"التسليم في الموعد",unit:"٪",direction:"increase",teams:["logistics","warehouse"]},
  {id:"first-attempt",area:"الميل الأخير",title:"نجاح التسليم من المحاولة الأولى",unit:"٪",direction:"increase",teams:["logistics","service"]},
  {id:"exceptions",area:"الميل الأخير",title:"استثناءات التسليم",unit:"طلب",direction:"decrease",teams:["logistics","service"]},
  {id:"delivery-cost",area:"الميل الأخير",title:"تكلفة التوصيل الواحد",unit:"د.ع/توصيل",direction:"decrease",teams:["logistics","finance"]},
  {id:"route-density",area:"الميل الأخير",title:"كثافة المسار",unit:"توقف/مسار",direction:"increase",teams:["logistics"]},
  {id:"delivery-csat",area:"الميل الأخير",title:"رضا العميل عن التوصيل",unit:"٪",direction:"increase",teams:["logistics","service"]},
  {id:"matrix-price",area:"هامش الخدمة",title:"البنود تحت سعر المصفوفة دون مبرر",unit:"٪",direction:"decrease",teams:["sales","finance"]},
  {id:"first-pick",area:"هامش الخدمة",title:"التلبية من الانتقاء الأول",unit:"٪",direction:"increase",teams:["warehouse","sales"]},
  {id:"unprofitable",area:"هامش الخدمة",title:"العملاء غير المربحين بعد تكلفة الخدمة",unit:"٪",direction:"decrease",teams:["finance","sales","logistics"]},
] as const;

const id=z.string().uuid();
const text=z.string().trim().min(1).max(180);
const delta=z.number().finite().min(-1e9).max(1e9);
const funding=z.number().int().min(0).max(1e12);
const capacity=z.number().int().min(0).max(1e7);

const work=z.object({
  id,title:text,kind:z.enum(["programme","project","initiative"]),resultId:id,
  mechanism:z.string().trim().min(8).max(600),department:departments,market:text,
  budget:funding,hours:capacity,status:z.enum(["candidate","active","complete"]),
  estimate:delta.nullable(),estimateSource:z.string().trim().max(180),
  secondary:z.object({resultId:id,impact:delta}).nullable(),
  observation:z.object({impact:delta,reference:text,day:z.string().regex(/^\d{4}-\d{2}-\d{2}$/)}).nullable(),
});
const synergy=z.object({first:id,second:id,impact:delta,reference:text});

export const strategicPortfolio=z.object({work:z.array(work).max(100),synergies:z.array(synergy).max(100)});
export type StrategicPortfolio=z.infer<typeof strategicPortfolio>;
export type StrategicWork=StrategicPortfolio["work"][number];
export const emptyPortfolio:StrategicPortfolio={work:[],synergies:[]};
export const allocationInput=z.object({resultId:id,secondaryId:id.nullable(),budget:funding,hours:capacity,
  cut:z.number().int().min(0).max(100)});

type AllocationInput=z.infer<typeof allocationInput>;

// For small decision groups, enumerate every feasible subset, including pairs
// whose modeled combined impact can exceed either standalone contribution.
export function allocateStrategicPortfolio(portfolio:StrategicPortfolio,input:AllocationInput){
  const group=portfolio.work.filter(item=>item.resultId===input.resultId&&item.status==="candidate");
  const candidates=group.filter(item=>item.estimate!==null);
  if(candidates.length>16)return null;
  const indices=new Map(candidates.map((item,index)=>[item.id,index]));
  const bonuses=portfolio.synergies.flatMap(pair=>{
    const first=indices.get(pair.first),second=indices.get(pair.second);
    return first===undefined||second===undefined?[]:[{mask:(1<<first)|(1<<second),impact:pair.impact}];
  });

  function solve(budget:number){
    let best={items:[] as StrategicWork[],budget:0,hours:0,impact:0,synergy:0};
    for(let mask=1;mask<(1<<candidates.length);mask++){
      const items=candidates.filter((_,i)=>(mask&(1<<i))!==0);
      const spend=items.reduce((sum,item)=>sum+item.budget,0);
      const hours=items.reduce((sum,item)=>sum+item.hours,0);
      if(spend>budget||hours>input.hours)continue;
      const synergy=bonuses.reduce((sum,bonus)=>sum+((mask&bonus.mask)===bonus.mask?bonus.impact:0),0);
      const impact=items.reduce((sum,item)=>sum+(item.estimate??0),synergy);
      if(impact>best.impact||(impact===best.impact&&(spend<best.budget||(spend===best.budget&&hours<best.hours))))
        best={items,budget:spend,hours,impact,synergy};
    }
    const secondary=best.items.filter(item=>item.secondary?.resultId===input.secondaryId);
    return {...best,limit:budget,secondaryImpact:secondary.reduce((sum,item)=>sum+(item.secondary?.impact??0),0),
      secondaryMissing:best.items.length-secondary.length};
  }

  const reducedBudget=Math.floor(input.budget*(100-input.cut)/100);
  return {base:solve(input.budget),reduced:solve(reducedBudget),missingEstimates:group.length-candidates.length};
}

export function portfolioHeatmap(portfolio:StrategicPortfolio,groupBy:"department"|"market"){
  const entries=new Map<string,{resultId:string;group:string;budget:number;hours:number;count:number}>();
  for(const item of portfolio.work){
    const group=item[groupBy];
    const key=JSON.stringify([item.resultId,group]);
    const row=entries.get(key)??{resultId:item.resultId,group,budget:0,hours:0,count:0};
    row.budget+=item.budget;
    row.hours+=item.hours;
    row.count++;
    entries.set(key,row);
  }
  return [...entries.values()];
}
