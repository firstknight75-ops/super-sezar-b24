// فحص قبول الإنتاج: يُشغَّل من مضيف القبول بعد النشر، ولا يكتب شيئًا.
//   node scripts/acceptance-check.mjs --base=https://sezar.example \
//     --cookie="sezar_session=…" [--month=2026-11 --source=month.json] [--load=40] [--allow-http]
// month.json: {"rows":[{"branch":"…","product":"…","units":0,"revenue":0,"expense":0}]}
// يطبع تقرير JSON ويخرج بغير صفر إن فشل أي بند.
import {readFile,writeFile} from "node:fs/promises";

const args=Object.fromEntries(process.argv.slice(2).map(item=>{
  const [key,...rest]=item.replace(/^--/,"").split("=");
  return [key,rest.length?rest.join("="):true];
}));
const base=args.base&&String(args.base).replace(/\/$/,"");
const report={at:new Date().toISOString(),base:base??null,checks:[],evidence:{}};
const fail=(name,detail)=>report.checks.push({name,status:"fail",detail});
const pass=(name,detail)=>report.checks.push({name,status:"pass",detail});

if(!base)fail("base-url","مرّر --base=https://…");
else if(!base.startsWith("https://")&&!args["allow-http"])fail("https",`${base} ليس HTTPS — بيئة القبول تتطلب HTTPS (أو --allow-http محليًا).`);
else pass("https",base.startsWith("https://")?"HTTPS":"HTTP مسموح صراحة للفحص المحلي");

if(base){
  try{
    const health=await (await fetch(base+"/api/health",{cache:"no-store"})).json();
    report.evidence.health=health;
    if(health.ready===true)pass("ready",`database=${health.database} administrator=${health.administrator} mode=${health.mode}`);
    else fail("ready",JSON.stringify(health));
    if(health.database)pass("database","القاعدتان مفتوحتان");else fail("database","قاعدة غير مفتوحة");
    if(health.administrator)pass("administrator","يوجد حساب إدارة فعّال");else fail("administrator","لا يوجد حساب إدارة فعّال");
    if(health.mode==="live")pass("mode","live");else fail("mode",`mode=${health.mode}: نسخة العرض لا تُقبل للإنتاج`);
  }catch(error){fail("health","تعذر قراءة /api/health: "+error.message);}
}

if(base&&args.cookie){
  const headers={Cookie:String(args.cookie)};
  try{
    const state=await (await fetch(base+"/api/cycle",{headers,cache:"no-store"})).json();
    report.evidence.mode=state.mode;report.evidence.cases=state.cases?.length??0;
    if(state.mode==="live")pass("cycle-mode","سجل القرار في وضع live");else fail("cycle-mode",`mode=${state.mode}`);
  }catch(error){fail("cycle-mode",error.message);}
  if(args.month){
    const month=String(args.month);
    try{
      const kpis=await (await fetch(base+"/api/plan-kpis?month="+month,{headers,cache:"no-store"})).json();
      report.evidence.reconciliation=kpis.reconciliation;
      const source=args.source?JSON.parse(await readFile(String(args.source),"utf8")):null;
      if(!source)fail("month-match","مرّر --source بملف مصدر الشهر لمطابقته");
      else{
        const sums=source.rows.reduce((total,row)=>({
          units:total.units+(row.units??0),revenue:total.revenue+(row.revenue??0),expense:total.expense+(row.expense??0)}),
          {units:0,revenue:0,expense:0});
        const diffs=[];
        for(const key of ["units","revenue","expense"])
          if(kpis.reconciliation?.["source"+key[0].toUpperCase()+key.slice(1)]!==sums[key])
            diffs.push(`${key}: المصدر ${sums[key]} · التطبيق ${kpis.reconciliation?.["source"+key[0].toUpperCase()+key.slice(1)]}`);
        for(const row of source.rows){
          const found=kpis.rows?.find(item=>item.branch===row.branch&&item.product===row.product);
          if(!found){diffs.push(`صف مفقود: ${row.branch} / ${row.product}`);continue;}
          for(const key of ["units","revenue","expense"])
            if(row[key]!==undefined&&row[key]!==found[key])diffs.push(`${row.branch}/${row.product} ${key}: ${row[key]} ≠ ${found[key]}`);
        }
        if(diffs.length)fail("month-match",diffs.slice(0,10).join(" | "));
        else pass("month-match",`${month}: ${source.rows.length} صفًا طابق المصدر`);
        report.evidence.monthDiffs=diffs;
      }
    }catch(error){fail("month-match",error.message);}
  }
}else if(base)fail("cycle-mode","تمرير --cookie مطلوب لقراءة سجل القرار ومطابقة الشهر");

if(base&&args.load){
  const total=Math.max(1,Number(args.load)||40),paths=args.cookie?["/api/health","/api/cycle"]:["/api/health"],times=[],errors=[];
  const headers=args.cookie?{Cookie:String(args.cookie)}:{};
  await Promise.all(Array.from({length:total},async(_,index)=>{
    const started=performance.now();
    try{
      const response=await fetch(base+paths[index%paths.length],{headers,cache:"no-store"});
      if(!response.ok)errors.push(response.status);
    }catch(error){errors.push(error.message);}
    times.push(performance.now()-started);
  }));
  times.sort((a,b)=>a-b);
  const p95=times[Math.min(times.length-1,Math.floor(times.length*0.95))];
  report.evidence.load={requests:total,p50:Math.round(times[Math.floor(times.length/2)]),p95:Math.round(p95),errors};
  if(errors.length)fail("load",`${errors.length} طلبًا فشل: ${errors.slice(0,5).join(", ")}`);
  else pass("load",`${total} طلبًا · p95 ${Math.round(p95)}ms`);
}

const output=args.out?String(args.out):"acceptance-report.json";
await writeFile(output,JSON.stringify(report,null,2)+"\n");
console.log(JSON.stringify(report,null,2));
const failed=report.checks.filter(check=>check.status==="fail");
console.log(`\n${report.checks.length-failed.length}/${report.checks.length} بندًا ناجحًا · التقرير في ${output}`);
process.exit(failed.length?1:0);
