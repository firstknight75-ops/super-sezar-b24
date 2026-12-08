import {readFileSync} from "node:fs";
import {applyActivation,licenseStatus,prepareInstallation} from "../src/lib/licensing/server.mjs";

try{
  const [command,file]=process.argv.slice(2);
  if(command==="request")console.log(JSON.stringify(prepareInstallation(),null,2));
  else if(command==="apply"&&file)console.log(JSON.stringify(applyActivation(readFileSync(file,"utf8").trim()),null,2));
  else if(command==="status"){
    const status=licenseStatus({...process.env,SEZAR_LICENSE_REQUIRED:"1"});
    console.log(JSON.stringify(status,null,2));
    if(!status.active)process.exitCode=1;
  }else throw new Error("Usage: node scripts/activate-license.mjs request | apply CODE_FILE | status");
}catch(error){console.error(error.message);process.exitCode=1;}
