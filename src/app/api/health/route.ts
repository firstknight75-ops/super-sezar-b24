import {accountList,ensureAccounts,respond} from "@/lib/access/server";
import {db} from "@/lib/cycle/repository";

export const dynamic="force-dynamic";

// Readiness answers three questions separately: the two databases open, the
// fiscal database is live in commercial mode, and an active administrator
// account can actually sign in. A restored or half-installed host fails here
// before users see a broken login screen.
export function GET(){
  let opened=false,administrator=false;
  try{
    ensureAccounts();
    opened=true;
    const mode=db().prepare("SELECT value FROM metadata WHERE key='mode'").get()?.value;
    administrator=accountList().users.some(user=>user.active&&(user.role==="gm"||user.role==="admin"));
    if(process.env.SEZAR_COMMERCIAL==="1"&&mode!=="live")
      return respond({ready:false,database:opened,administrator,mode:mode??null},503);
    return respond({ready:opened&&administrator,database:opened,administrator,mode:mode??null});
  }catch(error){
    console.error("Readiness check failed:",error);
    return respond({ready:false,database:opened,administrator},503);
  }
}
