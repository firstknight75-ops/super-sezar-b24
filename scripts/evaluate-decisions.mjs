import {DatabaseSync} from "node:sqlite";

const file=process.argv[2];
if(!file)throw new Error("Usage: node scripts/evaluate-decisions.mjs <read-only snapshot.sqlite>");
const db=new DatabaseSync(file,{readOnly:true});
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
  console.log(JSON.stringify({approvalCounts:counts,measurementPeriodCounts:measured,ambiguousSourceKeys,
    forecastAccuracyByBranch:"unavailable-without-linked-actuals"},null,2));
} finally {
  db.close();
}
