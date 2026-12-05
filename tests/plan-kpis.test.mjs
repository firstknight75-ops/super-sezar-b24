import assert from "node:assert/strict";
import {test} from "node:test";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {login,startTestServer} from "./account-fixtures.mjs";

test("monthly sales and budget baselines match actuals by period, branch and product",async()=>{
  const dir=await mkdtemp(join(tmpdir(),"b24-plan-"));
  const server=await startTestServer(dir,join(dir,"cycle.sqlite"),false);
  try{
    const admin=await login(server,"marwa.admin"), gm=await login(server,"ceasar");
    async function intake(dataset,rows,action="preview",token){
      const r=await fetch(server.base+"/api/intake",{method:"POST",
        headers:{Cookie:admin,"Content-Type":"application/json"},body:JSON.stringify({dataset,rows,action,token})});
      assert.equal(r.status,200);
      return r.json();
    }
    async function save(dataset,rows){
      const preview=await intake(dataset,rows);
      assert.equal(preview.ready,true,JSON.stringify(preview.errors));
      assert.equal((await intake(dataset,rows,"commit",preview.token)).committed,true);
    }
    const identity={branch:"BSR",product:"J1",source:"erp-reference"};
    const base={...identity,month:"2025-01-01"};
    assert.equal((await intake("salesTargets",[{...base,month:"2025-01-02",targetUnits:100,targetRevenue:1000}])).ready,false);
    await save("salesTargets",[{...base,targetUnits:100,targetRevenue:1000},{...base,product:"J2",targetUnits:50,targetRevenue:500}]);
    await save("budgets",[{...base,budgetExpense:800}]);
    await save("invoices",[
      {...identity,document:"I1",line:"1",date:"2025-01-15",customer:"C1",quantity:90,revenue:900},
      {...identity,document:"R1",line:"1",date:"2025-01-16",customer:"C1",quantity:-10,revenue:-100},
      {...identity,document:"I2",line:"1",date:"2025-02-16",customer:"C1",quantity:9,revenue:90}
    ]);
    await save("expenses",[{...identity,document:"E1",line:"1",date:"2025-01-20",expense:600}]);
    const address=server.base+"/api/plan-kpis?month=2025-01";
    assert.equal((await fetch(address)).status,401);
    const response=await fetch(address,{headers:{Cookie:gm}});
    assert.equal(response.status,200);
    const {rows}=await response.json();
    assert.deepEqual(rows.map(r=>[r.product,r.units,r.targetUnits,r.revenue,r.targetRevenue,r.expense,r.budgetExpense]),
      [["J1",80,100,800,1000,600,800],["J2",null,50,null,500,null,null]]);
  }finally{await server.close();await rm(dir,{recursive:true,force:true});}
});
