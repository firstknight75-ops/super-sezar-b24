import {existsSync} from "node:fs";
import {join} from "node:path";
import {DatabaseSync} from "node:sqlite";
import {licenseStatus} from "../src/lib/licensing/server.mjs";
import {productionSettings} from "./commercial-profile.mjs";

if(process.env.SEZAR_DEMO!=="1"||process.env.SEZAR_COMMERCIAL==="1"){
  process.env.SEZAR_COMMERCIAL="1";
  productionSettings();
  if(!licenseStatus().active)console.info("Activation required. Open /activation and sign in as the company owner.");
}else{
  const path=process.env.SEZAR_CYCLE_DB||join(process.cwd(),"runtime","decision-cycle.sqlite");
  if(existsSync(path)){
    const db=new DatabaseSync(path,{readOnly:true});
    try{
      const metadata=db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='metadata'").get();
      const legacy=db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='cycle_state'").get();
      if(metadata?db.prepare("SELECT value FROM metadata WHERE key='mode'").get()?.value!=="demo":!legacy)
        throw new Error("Use a separate demo decision database. Live databases require commercial activation.");
    }finally{db.close();}
  }
}
process.env.HOSTNAME = process.env.SEZAR_HOST || "127.0.0.1";
await import("../.next/standalone/server.js");
