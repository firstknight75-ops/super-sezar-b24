import {existsSync,mkdirSync,writeFileSync} from "node:fs";
import {spawn,spawnSync} from "node:child_process";
import {randomBytes} from "node:crypto";
import {once} from "node:events";
import {join,resolve} from "node:path";
import {fileURLToPath} from "node:url";

const root=fileURLToPath(new URL("../",import.meta.url));
const data=join(root,"runtime","company");
const accounts=join(data,"accounts.sqlite");
const port=3001;
const address="localhost:3443";
const siteEnv={...process.env,SEZAR_SITE_ADDRESS:address,SEZAR_UPSTREAM_PORT:String(port)};
const build=join(root,".next","standalone","server.js");
const checkOnly=process.argv.includes("--check-caddy");
const config=join(root,"deploy","Caddyfile.windows");

function validateCaddy(){
  const configured=process.env.SEZAR_CADDY_BIN?.trim();
  const executable=process.platform==="win32"?"caddy.exe":"caddy";
  const local=join(root,executable);
  const wingetLinks=[process.env.LOCALAPPDATA,process.env.ProgramFiles]
    .filter(Boolean).map(dir=>join(dir,"Microsoft","WinGet","Links",executable));
  const caddy=configured?resolve(configured):[local,...wingetLinks].find(existsSync)||executable;
  const validation=spawnSync(caddy,["validate","--config",config,"--adapter","caddyfile"],{
    cwd:root,env:siteEnv,stdio:"inherit",windowsHide:true,
  });
  if(validation.error?.code==="ENOENT"){
    console.error("[CADDY_NOT_FOUND] Could not find "+caddy+".");
    console.error("PowerShell: winget install --exact --id CaddyServer.Caddy --source winget");
    console.error("Reopen PowerShell after installing. Alternatively, download caddy.exe from https://caddyserver.com/download and place it next to START_COMPANY_WINDOWS.cmd.");
    console.error("If SEZAR_CADDY_BIN is set, it must point to the full path of caddy.exe.");
    return null;
  }
  if(validation.error){
    console.error(`[CADDY_START_FAILED] ${caddy}: ${validation.error.message}`);
    return null;
  }
  if(validation.status!==0){
    console.error(`[CADDY_CONFIG_INVALID] Caddy was found, but validation failed (exit=${validation.status}, signal=${validation.signal||"none"}).`);
    console.error(`Config: ${config}. See Caddy's output above for the cause.`);
    return null;
  }
  return caddy;
}

if(!checkOnly&&!existsSync(build)){
  console.error("Build the application first with npm ci --ignore-scripts and npm run build.");
  process.exitCode=1;
}else{
  const caddy=validateCaddy();
  if(!caddy)process.exit(1);
  if(checkOnly){
    console.info(`Caddy validation succeeded: ${caddy}`);
    process.exit(0);
  }
  process.chdir(root);
  mkdirSync(data,{recursive:true,mode:0o700});
  const keyFile=process.env.SEZAR_MFA_KEY_FILE||join(data,"mfa.key");
  if(!process.env.SEZAR_MFA_KEY_FILE&&!process.env.SEZAR_MFA_KEY){
    try{writeFileSync(keyFile,randomBytes(32).toString("hex")+"\n",{mode:0o600,flag:"wx"});}
    catch(error){if(error.code!=="EEXIST")throw error;}
    process.env.SEZAR_MFA_KEY_FILE=keyFile;
  }
  Object.assign(process.env,{
    SEZAR_DEMO:"0",
    SEZAR_COMMERCIAL:"1",
    SEZAR_SECURE_COOKIES:"1",
    SEZAR_TRUST_CADDY:"1",
    SEZAR_BOOTSTRAP:"0",
    SEZAR_BOOTSTRAP_LOCAL_OWNER:"1",
    SEZAR_ACCOUNTS_DB:accounts,
    SEZAR_CYCLE_DB:join(data,"decision-cycle.sqlite"),
    SEZAR_LICENSE_DIR:process.env.SEZAR_LICENSE_DIR||join(data,"license"),
    SEZAR_LICENSE_PUBLIC_KEY:process.env.SEZAR_LICENSE_PUBLIC_KEY||join(data,"issuer-public.pem"),
    SEZAR_HOST:"127.0.0.1",
    PORT:String(port),
  });
  const python=join(root,".venv","Scripts","python.exe");
  if(!process.env.SEZAR_PYTHON&&existsSync(python))process.env.SEZAR_PYTHON=python;
  const proxy=spawn(caddy,["run","--config",config,"--adapter","caddyfile"],{env:siteEnv,stdio:"inherit"});
  try{await once(proxy,"spawn");}
  catch(error){
    console.error(`[CADDY_START_FAILED] ${caddy}: ${error.message}`);
    process.exit(1);
  }
  proxy.once("exit",(code)=>{
    if(code!==0)console.error("Caddy stopped. Review its output above, including any error binding HTTPS port 3443.");
    process.exit(code||0);
  });
  process.once("exit",()=>proxy.kill());
  for(const signal of ["SIGINT","SIGTERM"])process.once(signal,()=>{proxy.kill();process.exit(0);});
  console.info(`Company application: https://${address}/`);
  console.info(`First-use owner login file: ${accounts}.initial-logins.json`);
  console.info(`Public key location: ${process.env.SEZAR_LICENSE_PUBLIC_KEY}`);
  await import("./start-local.mjs");
}
