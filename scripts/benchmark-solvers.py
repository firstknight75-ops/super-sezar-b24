"""Compare the same B24 transfer problem and sensitivities on both solvers."""
import json
import sys
from pathlib import Path
from time import perf_counter

sys.path.insert(0,str(Path(__file__).resolve().parents[1] / 'python'))
from decision_worker import transfer


def benchmark(values):
    rows = []
    for name, change in [
        ('baseline', lambda _: None),
        ('donor_margin_plus_25pct',
         lambda v: [d['economics'].update(margin=d['economics']['margin']*1.25)
                    for d in v['donors'] if 'economics' in d]),
        ('recipient_need_minus_25pct',
         lambda v: [r.update(units=r['units']*3//4) for r in v['receivers']]),
        ('trip_cost_plus_25pct',
         lambda v: [row.update(fixed=row['fixed']*1.25) for row in v['lanes']]),
    ]:
        for backend in ('highs','gurobi'):
            case = json.loads(json.dumps(values))
            case.update(backend=backend,strategy='milp')
            change(case)
            start = perf_counter()
            try:
                result = transfer(case)
                cert = result.get('certificate', {})
                row = {key:result.get(key) for key in ('status','total_cost','saving_vs_do_nothing','donor_lost_contribution')}
                row.update(bound=cert.get('dual_bound'),gap=cert.get('gap'),
                           verified=bool(result.get('verification',{}).get('feasible')),
                           moved=sum(move['units'] for move in result.get('moves',[])))
            except ValueError as exc:
                row = {'status':'ERROR','error':str(exc)}
            rows.append({'scenario':name,'backend':backend,'elapsed_s':round(perf_counter()-start,4),**row})
    return rows


if __name__=='__main__':
    if len(sys.argv)!=2:
        raise SystemExit('python scripts/benchmark-solvers.py examples/transfer-gurobi.json')
    print(json.dumps(benchmark(json.loads(Path(sys.argv[1]).read_text(encoding='utf-8'))),
                     ensure_ascii=False, indent=2))
