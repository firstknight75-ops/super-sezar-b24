import {failed,requirePrincipal,respond} from "@/lib/access/server";
import {db} from "@/lib/cycle/repository";
import {reliabilityReport} from "@/lib/cycle/reliability";

export const runtime="nodejs";
export const dynamic="force-dynamic";

export function GET(request:Request){
  try{
    const actor=requirePrincipal(request,"reliability");
    return respond(reliabilityReport(db(),actor.cities??[]));
  }catch(error){return failed(error);}
}
