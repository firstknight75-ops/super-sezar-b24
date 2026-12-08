import { existsSync, readFileSync, statSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { isAbsolute } from "node:path";

export function productionSettings(){
  if(process.env.SEZAR_DEMO==="1"||process.env.SEZAR_SECURE_COOKIES!=="1"||process.env.SEZAR_TRUST_CADDY!=="1")
    throw new Error("Commercial mode requires live data and secure cookies over HTTPS.");
  if((process.env.SEZAR_HOST||"127.0.0.1")!=="127.0.0.1")
    throw new Error("The commercial upstream must listen on 127.0.0.1 behind the HTTPS proxy.");
  const keyFile=process.env.SEZAR_MFA_KEY_FILE;
  const mfaKey=(keyFile?readFileSync(keyFile,"utf8"):process.env.SEZAR_MFA_KEY||"").trim();
  if(!/^[a-f0-9]{64}$/i.test(mfaKey))throw new Error("Configure a dedicated 32-byte MFA key using SEZAR_MFA_KEY_FILE or SEZAR_MFA_KEY.");
  const paths=[process.env.SEZAR_ACCOUNTS_DB,process.env.SEZAR_CYCLE_DB];
  if(paths.some(path=>!path||!isAbsolute(path))||paths[0]===paths[1])
    throw new Error("Specify distinct absolute paths for the account and decision databases.");
  const [accounts,cycle]=paths;
  if(paths.every(existsSync)){
    const [first,second]=paths.map(path=>statSync(path));
    if(first.dev===second.dev&&first.ino===second.ino)throw new Error("Database paths resolve to the same file.");
  }
  if(existsSync(cycle)){
    const database=new DatabaseSync(cycle,{readOnly:true});
    try{
      const metadata=database.prepare("SELECT name FROM sqlite_master WHERE name='metadata'").get();
      const legacy=database.prepare("SELECT name FROM sqlite_master WHERE name='cycle_state'").get();
      if(legacy||(metadata&&database.prepare("SELECT value FROM metadata WHERE key='mode'").get()?.value!=="live"))
        throw new Error("Commercial mode requires a live decision database.");
    }finally{database.close();}
  }
  return {accounts,cycle};
}
