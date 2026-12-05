import type {contributionBridge} from "@/lib/cycle/case-lab-economics";

const labels={
  volume:"حجم المبيعات",price:"سعر البيع",discount:"الخصم",purchase:"كلفة الشراء",
  exchange:"سعر الصرف",freight:"النقل",service:"الخدمة",
};
const money=new Intl.NumberFormat("ar-IQ",{maximumFractionDigits:2});
type Bridge=ReturnType<typeof contributionBridge>;

export function ContributionWaterfall({bridge}:{bridge:Bridge}) {
  const steps=[{label:"المساهمة المخططة",before:0,after:bridge.planned,value:bridge.planned,total:true}];
  let running=bridge.planned;
  for(const driver of bridge.drivers){
    if(driver.key==="exchange"&&!bridge.usesExchange)continue;
    const after=running+driver.value;
    steps.push({label:labels[driver.key],before:running,after,value:driver.value,total:false});
    running=after;
  }
  steps.push({label:"المساهمة الفعلية",before:0,after:bridge.observed,value:bridge.observed,total:true});
  const min=Math.min(0,...steps.flatMap(step=>[step.before,step.after]));
  const max=Math.max(0,...steps.flatMap(step=>[step.before,step.after]));
  const span=max-min||1;
  return <figure className="cc-panel">
    <figcaption><h4>تفسير فرق المساهمة</h4>
      <p>{bridge.delta>0?"تحسن":bridge.delta<0?"تراجع":"لا فرق"} · {money.format(bridge.delta)} د.ع</p></figcaption>
    <ol>{steps.map(step=><li key={step.label} className="grid grid-cols-[minmax(7rem,1fr)_2fr_auto] items-center gap-2 py-1">
      <span>{step.label}</span>
      <span className="relative h-3 rounded bg-stone-100" aria-hidden="true">
        <span className={`absolute h-3 rounded ${step.total?"bg-stone-500":step.value<0?"bg-red-600":"bg-emerald-600"}`}
          style={{left:`${100*(Math.min(step.before,step.after)-min)/span}%`,width:`${100*Math.abs(step.after-step.before)/span}%`}}/>
      </span>
      <bdi>{money.format(step.value)} د.ع</bdi>
    </li>)}</ol>
    <p>الخطة: {bridge.sources.plan} · الفعلي: {bridge.sources.actual}</p>
    <p>يُحسب أثر الحجم بهامش الخطة أولًا، ثم آثار السعر والخصم والشراء والصرف والنقل والخدمة على كمية المبيعات الفعلية.</p>
  </figure>;
}
