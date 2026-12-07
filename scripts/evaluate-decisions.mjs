import {DatabaseSync} from "node:sqlite";

const file=process.argv[2];
if(!file)throw new Error("Usage: node scripts/evaluate-decisions.mjs <read-only snapshot.sqlite>");
const db=new DatabaseSync(file,{readOnly:true});
const round=value=>Math.round(value*100)/100;
try {
  const counts=db.prepare(`
    SELECT r.operation,
           coalesce(json_extract(r.snapshot,'$.provenance.origin'),'legacy-unknown') AS origin,
           count(*) AS runs,
           sum(EXISTS(SELECT 1 FROM approved_choices a WHERE a.run_id=r.id)) AS approved_runs
      FROM scenario_runs r
     GROUP BY r.operation, origin ORDER BY r.operation, origin
  `).all();
  const measured=db.prepare(`
    SELECT c.topic,
           sum(p.start_day IS NOT NULL) AS documented_periods,
           sum(p.start_day IS NULL) AS unknown_periods,
           sum(CASE WHEN p.start_day IS NOT NULL THEN
             (CASE WHEN c.measureKind='daily-sales' THEN m.actual ELSE m.actual-c.budget END)>0
             AND (CASE WHEN c.measureKind='daily-sales' THEN m.actual ELSE m.actual-c.budget END)>=c.expected
             ELSE 0 END) AS documented_observations_at_or_above_target
      FROM case_measures m JOIN cases c ON c.id=m.case_id
      LEFT JOIN accepted_measure_period p ON p.reference=m.source
     GROUP BY c.topic ORDER BY c.topic
  `).all();
  const ambiguousSourceKeys=db.prepare(`
    SELECT topic,count(*) AS keysWithMultipleLocations
    FROM (SELECT topic,subject FROM observation_location_seen GROUP BY topic,subject HAVING count(*)>1)
    GROUP BY topic ORDER BY topic
  `).all();

  // A closed case is calibrated against the lab forecast it was approved on: the
  // final measured net impact versus the selected alternative's expected impact
  // and its low/high interval. Only cases with both a lab approval and a final
  // measure count; the sample size is reported instead of hiding a small one.
  const forecasts=db.prepare(`
    SELECT a.case_id AS caseId, a.snapshot AS snapshot, c.topic AS topic
      FROM approved_choices a JOIN cases c ON c.id=a.case_id
     WHERE a.version=(SELECT MAX(b.version) FROM approved_choices b WHERE b.case_id=a.case_id)
       AND json_extract(a.snapshot,'$.operation')='case_lab'
  `).all();
  const calibrations=[];
  for(const row of forecasts){
    let snapshot;
    try{snapshot=JSON.parse(String(row.snapshot));}catch{continue;}
    const selected=snapshot?.result?.selected;
    if(!selected||typeof selected.expectedImpact!=="number")continue;
    const final=db.prepare("SELECT actual,offset FROM case_measures WHERE case_id=? ORDER BY offset DESC LIMIT 1").get(row.caseId);
    if(!final)continue;
    const expectedImpact=Number(selected.expectedImpact),actual=Number(final.actual);
    const low=typeof selected.low==="number"?Number(selected.low):null;
    const high=typeof selected.high==="number"?Number(selected.high):null;
    calibrations.push({
      caseId:String(row.caseId),topic:String(row.topic),offset:Number(final.offset),
      expectedImpact,actual,bias:round(actual-expectedImpact),
      absoluteError:round(Math.abs(actual-expectedImpact)),
      absolutePct:expectedImpact?round(Math.abs(actual-expectedImpact)/Math.abs(expectedImpact)*100):null,
      withinInterval:low===null||high===null?null:actual>=low&&actual<=high,
      low,high,
    });
  }
  const pctRows=calibrations.filter(row=>row.absolutePct!==null);
  const intervalRows=calibrations.filter(row=>row.withinInterval!==null);
  const forecastAccuracy=calibrations.length?{
    linkedCases:calibrations.length,
    meanBias:round(calibrations.reduce((sum,row)=>sum+row.bias,0)/calibrations.length),
    meanAbsoluteError:round(calibrations.reduce((sum,row)=>sum+row.absoluteError,0)/calibrations.length),
    mapePct:pctRows.length?round(pctRows.reduce((sum,row)=>sum+row.absolutePct,0)/pctRows.length):null,
    withinIntervalPct:intervalRows.length?round(intervalRows.filter(row=>row.withinInterval).length/intervalRows.length*100):null,
    rows:calibrations,
  }:{linkedCases:0,status:"insufficient-linked-actuals"};

  const sourceCoverage=db.prepare(`
    SELECT topic,count(*) AS detections,count(DISTINCT case_id) AS cases,count(DISTINCT source) AS sources
      FROM detections GROUP BY topic ORDER BY topic
  `).all();
  const intakeCoverage=db.prepare(`
    SELECT dataset,count(*) AS records,count(DISTINCT json_extract(data,'$.source')) AS sources
      FROM intake_register GROUP BY dataset ORDER BY dataset
  `).all();

  console.log(JSON.stringify({approvalCounts:counts,measurementPeriodCounts:measured,ambiguousSourceKeys,
    forecastAccuracy,forecastAccuracyByBranch:forecastAccuracy.status??"measured",
    sourceCoverage,intakeCoverage},null,2));
} finally {
  db.close();
}
