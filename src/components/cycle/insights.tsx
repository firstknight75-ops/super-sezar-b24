"use client";
/* تحليلات بصرية للقرار: خريطة العراق التفاعلية + رسوم recharts بموضوع الواجهة الفاتح */
import {useMemo} from "react";
import {
  Bar, BarChart, CartesianGrid, Cell, ComposedChart, Legend, Line,
  Pie, PieChart, ReferenceLine, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis, ZAxis,
} from "recharts";
import {axisProps, gridProps, palette} from "@/lib/chart-theme";
import {age, cities, daysFrom, loss, topics, terminal, type Case} from "@/lib/cycle/domain";
import {GeoCanvas} from "./geo-map";
import {CITY_POINTS, CYCLE_CITY_TO_PROVINCE, countryGeo, DEFAULT_COUNTRY} from "@/lib/geo/registry";
import {projectPoint} from "@/lib/geo/projection";

const nf = new Intl.NumberFormat("ar-IQ", {maximumFractionDigits: 1});
const money = (value:number) => nf.format(value);

export type MapCity = {
  name:string; province:string; x:number; y:number;
  openCases:number; redCases:number;
  gapMillion:number; visits?:number; visitDebtMillion?:number; visitRiskMillion?:number;
};

const severityColor = (red:number, amber:number) => red ? palette.red : amber ? palette.amber : palette.emerald;

/* ————— خريطة العراق الجغرافية —————
   حدود المحافظات من geoBoundaries (ADM1) بإسقاط Web Mercator، ومواقع المدن بإحداثياتها الحقيقية.
   حجم الدائرة = فجوة المساهمة المفتوحة، واللون = أعلى خطورة، والحلقة المتقطعة = زيارات معرّضة. */
export function IraqMap({cityData, onCityClick, selectedCity, height=320}:{cityData:MapCity[]; onCityClick?:(city:string)=>void; selectedCity?:string; height?:number}) {
  const country = countryGeo(DEFAULT_COUNTRY);
  const maxGap = Math.max(1, ...cityData.map(c=>c.gapMillion));
  const maxVisits = Math.max(1, ...cityData.map(c=>c.visits??0));
  const values = new Map(country.provinces.map(province=>{
    const city = cityData.find(item=>item.province===province.code);
    const severity = city ? (city.redCases ? "red" as const : city.openCases ? "amber" as const : "green" as const) : null;
    return [province.code, {
      value: city ? city.gapMillion : null,
      severity,
      label: city ? `${city.name} — ${city.openCases} قضية · فجوة ${money(city.gapMillion)} مليون د.ع` : "لا قضايا في نطاق الحساب",
    }];
  }));
  const markers = cityData.map(city=>{
    const r = 4 + 9*Math.sqrt(city.gapMillion/maxGap);
    return {
      id: city.name, x: city.x, y: city.y, r,
      color: severityColor(city.redCases, city.openCases-city.redCases),
      label: `${city.name} · قضايا مفتوحة ${city.openCases} · فجوة ${money(city.gapMillion)} مليون د.ع${city.visits?` · زيارات معرّضة ${city.visits}`:""}`,
      ring: city.visits ? r + 2.4 + 2.6*(city.visits/maxVisits) : undefined,
      name: city.name, showName: true,
      onClick: onCityClick ? ()=>onCityClick(city.name) : undefined,
    };
  });
  const active = cityData.find(city=>city.name===selectedCity);
  return <figure className="cc-panel" style={{padding:12,maxWidth:660,marginInline:"auto"}} aria-label="خريطة العراق — القضايا وفجوة المساهمة">
    <GeoCanvas country={country} layer="issues" values={values} height={height} showCityLabels={false} emptyFill="plain" markerScale={2.4} showProvinceLabels={false}
      activeProvince={active?.province ?? null} detail={null} overlay="none" markers={markers}
      onProvince={(code)=>{ if(!code) return; const city=cityData.find(item=>item.province===code); if(city) onCityClick?.(city.name); }}/>
    <figcaption style={{fontSize:12,color:"#6f7a89",marginTop:8,lineHeight:1.7}}>
      حجم الدائرة = فجوة المساهمة المفتوحة · اللون = أعلى خطورة (أحمر/عنبري/أخضر) · الحلقة المتقطعة الزرقاء = زيارات معرّضة للخطر.
      {onCityClick && " انقر مدينة لتصفية القضايا حسبها."}
      الحدود: geoBoundaries ADM1 (CC0 1.0) مبسطة للعرض، ومواقع المدن بإحداثياتها الحقيقية.
    </figcaption>
  </figure>;
}

/* دونات الخطورة */
export function SeverityDonut({cases}:{cases:Case[]}) {
  const data = useMemo(()=>{
    const open = cases.filter(c=>!terminal(c));
    return [
      {name:"خطر",value:open.filter(c=>c.severity==="red").length,color:palette.red},
      {name:"متابعة",value:open.filter(c=>c.severity==="amber").length,color:palette.amber},
      {name:"مستقر",value:open.filter(c=>c.severity==="green").length,color:palette.emerald},
    ].filter(item=>item.value>0);
  },[cases]);
  const total = data.reduce((n,item)=>n+item.value,0);
  if(!total) return <p className="erp-list-empty">لا توجد قضايا مفتوحة لعرض الخطورة.</p>;
  return <div style={{position:"relative",height:200}}>
    <ResponsiveContainer width="100%" height="100%">
      <PieChart>
        <Pie data={data} dataKey="value" nameKey="name" innerRadius="62%" outerRadius="88%" paddingAngle={3} strokeWidth={2} stroke="#fff">
          {data.map(item=><Cell key={item.name} fill={item.color}/>)}
        </Pie>
        <Tooltip formatter={(value:number)=>[value+" قضية", ""]} contentStyle={{direction:"rtl",borderRadius:10,border:"1px solid #e0dbce",fontSize:13}}/>
        <Legend verticalAlign="bottom" height={28} formatter={(value)=>value} />
      </PieChart>
    </ResponsiveContainer>
    <div style={{position:"absolute",inset:"38% 0 auto 0",textAlign:"center",pointerEvents:"none"}}>
      <div style={{fontSize:24,fontWeight:700,lineHeight:1.1}}>{total}</div>
      <div style={{fontSize:11,color:"#6f7a89"}}>قضايا مفتوحة</div>
    </div>
  </div>;
}

/* أعمدة أفقية قابلة لإعادة الاستخدام */
export function HorizontalBars({data, unit, labelKey="name", valueKey="value", height, colorByValue}:{data:Record<string,number|string>[]; unit:string; labelKey?:string; valueKey?:string; height?:number; colorByValue?:(value:number)=>string}) {
  if(!data.length) return <p className="erp-list-empty">لا توجد بيانات كافية للرسم.</p>;
  return <ResponsiveContainer width="100%" height={height??Math.max(140, data.length*38+40)}>
    <BarChart data={data} layout="vertical" margin={{top:4,right:28,left:4,bottom:0}}>
      <CartesianGrid {...gridProps} horizontal={false}/>
      <XAxis type="number" {...axisProps} tickFormatter={v=>money(v)}/>
      <YAxis type="category" dataKey={labelKey} orientation="right" width={92} {...axisProps}/>
      <Tooltip formatter={(value:number)=>[money(value)+" "+unit,""]} contentStyle={{direction:"rtl",borderRadius:10,border:"1px solid #e0dbce",fontSize:13}} cursor={{fill:"#efe9da55"}}/>
      <Bar dataKey={valueKey} radius={[0,6,6,0]} barSize={16} isAnimationActive={false}>
        {data.map((item,i)=><Cell key={i} fill={colorByValue?colorByValue(Number(item[valueKey])):palette.teal}/>)}
      </Bar>
    </BarChart>
  </ResponsiveContainer>;
}

/* فجوة المساهمة حسب المجال (مليون د.ع) */
export function TopicGapChart({cases, height}:{cases:Case[]; height?:number}) {
  const data = useMemo(()=>{
    const open = cases.filter(c=>!terminal(c));
    return Object.entries(topics).map(([key,label])=>({
      name:label,
      value:Math.round(open.filter(c=>c.topic===key).reduce((n,c)=>n+loss(c)*c.margin,0)/1e6*10)/10,
      count:open.filter(c=>c.topic===key).length,
    })).filter(item=>item.value>0).sort((a,b)=>b.value-a.value);
  },[cases]);
  return <HorizontalBars data={data} unit="مليون د.ع" height={height}
    colorByValue={v=>v>=10?palette.red:v>=4?palette.amber:palette.emerald}/>;
}

/* الفجوة حسب المدينة */
export function CityGapChart({cases, height}:{cases:Case[]; height?:number}) {
  const data = useMemo(()=>{
    const open = cases.filter(c=>!terminal(c));
    return cities.map(city=>{
      const rows = open.filter(c=>c.city===city.name);
      return {name:city.name, value:Math.round(rows.reduce((n,c)=>n+loss(c)*c.margin,0)/1e6*10)/10, count:rows.length};
    }).filter(item=>item.value>0).sort((a,b)=>b.value-a.value);
  },[cases]);
  return <HorizontalBars data={data} unit="مليون د.ع" height={height}
    colorByValue={v=>v>=10?palette.red:v>=4?palette.amber:palette.teal}/>;
}

/* عمر القضايا المفتوحة (يوم) */
export function CaseAgeChart({cases, today, height=220}:{cases:Case[]; today:string; height?:number}) {
  const data = useMemo(()=>cases.filter(c=>!terminal(c))
    .map(c=>({name:c.id, label:c.title, days:age(c, today), severity:c.severity, city:c.city}))
    .sort((a,b)=>b.days-a.days),[cases,today]);
  if(!data.length) return <p className="erp-list-empty">لا توجد قضايا مفتوحة لقياس العمر.</p>;
  return <ResponsiveContainer width="100%" height={height}>
    <BarChart data={data} margin={{top:8,right:8,left:-12,bottom:0}}>
      <CartesianGrid {...gridProps}/>
      <XAxis dataKey="name" reversed {...axisProps} interval={0} angle={-35} textAnchor="end" height={44}/>
      <YAxis {...axisProps} tickFormatter={v=>money(v)}/>
      <Tooltip formatter={(value:number)=>[value+" يوم","عمر القضية"]} labelFormatter={(id)=>data.find(item=>item.name===id)?.label??""}
        contentStyle={{direction:"rtl",borderRadius:10,border:"1px solid #e0dbce",fontSize:13}} cursor={{fill:"#efe9da55"}}/>
      <ReferenceLine y={7} stroke={palette.amber} strokeDasharray="5 4" label={{value:"٧ أيام",position:"insideTopLeft",fontSize:11,fill:palette.amber}}/>
      <Bar dataKey="days" radius={[6,6,0,0]} barSize={20} isAnimationActive={false}>
        {data.map(item=><Cell key={item.name} fill={item.severity==="red"?palette.red:item.severity==="amber"?palette.amber:palette.emerald}/>)}
      </Bar>
    </BarChart>
  </ResponsiveContainer>;
}

/* أعمار الذمم من الزيارات المعرّضة — أعمدة مكدسة حسب المدينة */
export function DebtAgingChart({visits, height=230}:{visits:{city:string;debt:number;last:number;value:number;risk:number}[]; height?:number}) {
  const buckets = ["حتى ٣٠ يوم","٣١–٦٠","٦١–٩٠","فوق ٩٠"] as const;
  const colors = [palette.teal, palette.emerald, palette.amber, palette.red];
  const data = useMemo(()=>{
    const byCity = new Map<string,Record<string,number|string>>();
    for(const visit of visits){
      const index = visit.last<=30?0:visit.last<=60?1:visit.last<=90?2:3;
      const row: Record<string,number|string> = byCity.get(visit.city)??{city:visit.city};
      row[buckets[index]] = Math.round((((row[buckets[index]] as number|undefined)??0) + visit.debt/1e6)*10)/10;
      byCity.set(visit.city,row);
    }
    return [...byCity.values()];
  },[visits]);
  if(!data.length) return <p className="erp-list-empty">لا توجد بيانات ذمم معرّضة لعرض أعمارها.</p>;
  return <ResponsiveContainer width="100%" height={height}>
    <BarChart data={data} margin={{top:8,right:8,left:-12,bottom:0}}>
      <CartesianGrid {...gridProps}/>
      <XAxis dataKey="city" reversed {...axisProps}/>
      <YAxis {...axisProps} tickFormatter={v=>money(v)}/>
      <Tooltip formatter={(value:number,name:string)=>[money(value)+" مليون د.ع",name]}
        contentStyle={{direction:"rtl",borderRadius:10,border:"1px solid #e0dbce",fontSize:13}} cursor={{fill:"#efe9da55"}}/>
      <Legend wrapperStyle={{fontSize:12}}/>
      {buckets.map((bucket,i)=><Bar key={bucket} dataKey={bucket} stackId="debt" fill={colors[i]} barSize={26} isAnimationActive={false}/>)}
    </BarChart>
  </ResponsiveContainer>;
}

/* مبعثر المخاطرة: أيام آخر زيارة × المديونية (حجم الفقاعة = قيمة المخاطرة) */
export function VisitsRiskScatter({visits, height=230}:{visits:{customer:string;last:number;debt:number;risk:number;city:string}[]; height?:number}) {
  const data = useMemo(()=>visits.map(visit=>({
    x:visit.last, y:Math.round(visit.debt/1e6*10)/10, z:Math.round(visit.risk/1e6*10)/10, name:visit.customer, city:visit.city,
  })),[visits]);
  if(!data.length) return <p className="erp-list-empty">لا توجد بيانات زيارات لعرض المخاطرة.</p>;
  return <ResponsiveContainer width="100%" height={height}>
    <ScatterChart margin={{top:10,right:16,left:-8,bottom:4}}>
      <CartesianGrid {...gridProps}/>
      <XAxis type="number" dataKey="x" name="أيام آخر زيارة" reversed domain={["dataMin - 1","dataMax + 1"]} {...axisProps}
        label={{value:"أيام آخر زيارة",position:"insideBottom",offset:-2,fontSize:11,fill:palette.stone}}/>
      <YAxis type="number" dataKey="y" name="المديونية (مليون)" {...axisProps} tickFormatter={v=>money(v)}/>
      <ZAxis type="number" dataKey="z" range={[30,320]} name="المخاطرة (مليون)"/>
      <Tooltip formatter={(value:number,name:string)=>name.includes("مليون")?money(value)+" مليون د.ع":value}
        labelFormatter={()=>""} contentStyle={{direction:"rtl",borderRadius:10,border:"1px solid #e0dbce",fontSize:13}}/>
      <ReferenceLine x={8} stroke={palette.red} strokeDasharray="5 4"
        label={{value:"حد التجاهل · ٨ أيام",position:"insideTopRight",fontSize:11,fill:palette.red}}/>
      <Scatter data={data} isAnimationActive={false}>
        {data.map((item,i)=><Cell key={i} fill={item.x>8?palette.red:item.x>5?palette.amber:palette.teal} fillOpacity={0.55}/>)}
      </Scatter>
    </ScatterChart>
  </ResponsiveContainer>;
}

/* نتيجة القرارات المقاسة: الأساس ← الفعلي قبل ← بعد القياس */
export function OutcomeCompareChart({cases, height=250}:{cases:Case[]; height?:number}) {
  const data = useMemo(()=>cases.filter(c=>c.measures.length)
    .map(c=>({
      name:c.id, title:c.title,
      baseline:Math.round(c.baseline/1e6*10)/10,
      before:Math.round(c.actual/1e6*10)/10,
      after:Math.round((c.measures.at(-1)!.actual)/1e6*10)/10,
      stage:c.stage,
    })),[cases]);
  if(!data.length) return <p className="erp-list-empty">لا توجد قضايا مقاسة بعد لعرض قبل/بعد.</p>;
  return <ResponsiveContainer width="100%" height={height}>
    <ComposedChart data={data} margin={{top:8,right:8,left:-12,bottom:0}}>
      <CartesianGrid {...gridProps}/>
      <XAxis dataKey="name" reversed {...axisProps} interval={0} angle={-30} textAnchor="end" height={48}/>
      <YAxis {...axisProps} tickFormatter={v=>money(v)}/>
      <Tooltip labelFormatter={(id)=>data.find(item=>item.name===id)?.title??""}
        formatter={(value:number,name:string)=>[money(value)+" مليون د.ع",name]}
        contentStyle={{direction:"rtl",borderRadius:10,border:"1px solid #e0dbce",fontSize:13}} cursor={{fill:"#efe9da55"}}/>
      <Legend wrapperStyle={{fontSize:12}}/>
      <Bar dataKey="baseline" name="الأساس" fill={palette.stone} radius={[5,5,0,0]} barSize={14} isAnimationActive={false}/>
      <Bar dataKey="before" name="قبل التدخل" fill={palette.amber} radius={[5,5,0,0]} barSize={14} isAnimationActive={false}/>
      <Bar dataKey="after" name="بعد القياس" fill={palette.emerald} radius={[5,5,0,0]} barSize={14} isAnimationActive={false}/>
      <Line type="monotone" dataKey="after" stroke={palette.role} strokeWidth={2} dot={{r:3}} isAnimationActive={false}/>
    </ComposedChart>
  </ResponsiveContainer>;
}

/* تجميع المدن للخريطة من القضايا والزيارات — الموضع من إحداثيات المدينة الحقيقية */
export function buildCityData(cases:Case[], visits?:Array<{city:string;risk:number;debt:number}>):MapCity[] {
  const open = cases.filter(c=>!terminal(c));
  const country = countryGeo(DEFAULT_COUNTRY);
  return cities.map(city=>{
    const rows = open.filter(c=>c.city===city.name);
    const cityVisits = visits?.filter(v=>v.city===city.name)??[];
    const province = CYCLE_CITY_TO_PROVINCE[city.name] ?? "";
    const point = CITY_POINTS[province];
    const [x,y] = point ? projectPoint(country.projection, point.lon, point.lat)
      : country.provinces.find(item=>item.code===province)?.centroid ?? [0,0];
    return {
      name:city.name, province, x, y,
      openCases:rows.length,
      redCases:rows.filter(c=>c.severity==="red").length,
      gapMillion:Math.round(rows.reduce((n,c)=>n+loss(c)*c.margin,0)/1e6*10)/10,
      visits:cityVisits.filter(v=>v.risk>0).length||undefined,
      visitDebtMillion:cityVisits.length?Math.round(cityVisits.reduce((n,v)=>n+v.debt,0)/1e6*10)/10:undefined,
      visitRiskMillion:cityVisits.length?Math.round(cityVisits.reduce((n,v)=>n+v.risk,0)/1e6*10)/10:undefined,
    };
  });
}

/* لوحة تحليلات جاهزة للإدراج في الشاشات: عنوان + مكون */
export function InsightPanel({title, note, source, children}:{title:string; note?:string; source?:string; children:React.ReactNode}) {
  return <figure className="cc-panel">
    <figcaption><h4>{title}</h4>{note&&<p>{note}</p>}</figcaption>
    {children}
    {source&&<p className="cc-evidence-source" style={{fontSize:11,color:"#6f7a89",marginTop:6}}>{source}</p>}
  </figure>;
}
