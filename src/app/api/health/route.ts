import {ensureAccounts,respond} from "@/lib/access/server";
import {db} from "@/lib/cycle/repository";

export const dynamic="force-dynamic";

export function GET(){
  try{
    ensureAccounts();
    const mode=db().prepare("SELECT value FROM metadata WHERE key='mode'").get()?.value;
    if(process.env.SEZAR_COMMERCIAL==="1"&&mode!=="live")return respond({ready:false},503);
    return respond({ready:true});
  }catch(error){
    console.error("Readiness check failed:",error);
    return respond({ready:false},503);
  }
}
