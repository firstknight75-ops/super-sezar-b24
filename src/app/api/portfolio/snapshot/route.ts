import {timingSafeEqual} from "node:crypto";
import {activeAccounts,failed,respond,traceRequest} from "@/lib/access/server";
import {mayEditStrategy} from "@/lib/access/policy";
import {portfolioView} from "@/lib/portfolio/service";

export const runtime="nodejs";
export async function POST(request:Request){
  traceRequest(request);
  const value=process.env.SEZAR_PORTFOLIO_REPORT_TOKEN??"";
  const expected=Buffer.from("Bearer "+value);
  const actual=Buffer.from(request.headers.get("authorization")??"");
  if(!/^[a-fA-F0-9]{64}$/.test(value)||actual.length!==expected.length||!timingSafeEqual(actual,expected))
    return respond({error:"مفتاح التقارير المجدولة غير صحيح."},401);
  try{
    const lead=activeAccounts().find(mayEditStrategy);
    if(!lead)return respond({error:"لا يوجد حساب مدير عام مفعّل."},503);
    const {today}=await portfolioView(lead);
    return respond({ok:true,day:today});
  }catch(error){return failed(error);}
}
