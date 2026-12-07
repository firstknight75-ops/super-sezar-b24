import {AccessError,bodyOf,failed,requirePrincipal,respond} from "@/lib/access/server";
import {createImportRun,importRunInput,listImportRuns} from "@/lib/dcb/import-runs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function unavailable(error:unknown){
  if(error instanceof AccessError)return failed(error);
  console.error("Import run history unavailable");
  return respond({error:"تعذّر الوصول إلى سجل تمارين الاستيراد."},503);
}

export async function GET(request:Request){
  try{requirePrincipal(request,"sources_admin");return respond({runs:await listImportRuns()});}
  catch(error){return unavailable(error);}
}

export async function POST(request:Request){
  try{
    const user=requirePrincipal(request,"sources_admin");
    const input=importRunInput.safeParse(await bodyOf(request));
    if(!input.success)return respond({error:"راجع حقول نتيجة الاستيراد."},422);
    return respond({run:await createImportRun(input.data,user.id)});
  }catch(error){return unavailable(error);}
}
