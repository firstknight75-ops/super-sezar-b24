const base=new URL(process.env.SEZAR_PORTFOLIO_REPORT_ORIGIN||"");
const token=process.env.SEZAR_PORTFOLIO_REPORT_TOKEN||"";
if(base.protocol!=="https:"||base.username||base.password||!(/^[0-9a-f]{64}$/i.test(token)))
  throw new Error("Set the HTTPS origin and a 32-byte hex report token.");
const response=await fetch(new URL("/api/portfolio/snapshot",base),{method:"POST",
  headers:{Authorization:"Bearer "+token},redirect:"error",signal:AbortSignal.timeout(30_000)});
if(!response.ok)throw new Error(`Portfolio snapshot failed (HTTP ${response.status}).`);
const result=await response.json();
console.log(JSON.stringify({ok:true,day:result.day}));
