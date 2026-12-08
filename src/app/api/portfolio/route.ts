import {AccessError,bodyOf,failed,requirePrincipal,respond} from "@/lib/access/server";
import {mayReadPortfolio,mayReceivePortfolioTasks} from "@/lib/access/policy";
import {portfolioCommand} from "@/lib/portfolio/model";
import {applyPortfolio,portfolioInbox,portfolioTasks,portfolioView} from "@/lib/portfolio/service";

export const runtime="nodejs";
export async function GET(request:Request){
  try{
    const actor=requirePrincipal(request);
    if(new URL(request.url).searchParams.has("inbox")&&mayReceivePortfolioTasks(actor))
      return respond({alerts:portfolioInbox(actor),tasks:portfolioTasks(actor)});
    if(!mayReadPortfolio(actor))throw new AccessError(403,"المحفظة الاستراتيجية مخصصة للحسابات المخولة بنطاق الشركة.");
    return respond(await portfolioView(actor));
  }catch(error){return failed(error);}
}
export async function POST(request:Request){
  try{
    const actor=requirePrincipal(request);
    const command=portfolioCommand.safeParse(await bodyOf(request));
    if(!command.success)return respond({error:"راجع الحقول المطلوبة والتواريخ والأرقام."},422);
    const input=command.data;
    const personal=input.action==="seen"||input.action==="progress";
    if(personal?!mayReceivePortfolioTasks(actor):!mayReadPortfolio(actor))
      throw new AccessError(403,"هذا الإجراء خارج صلاحية الحساب.");
    if(input.action==="seen"&&!portfolioInbox(actor).some(alert=>alert.id===input.alert)){
      return respond({error:"التنبيه لم يعد متاحًا."},404);
    }
    applyPortfolio(actor,input);
    return respond({ok:true});
  }catch(error){return failed(error);}
}
