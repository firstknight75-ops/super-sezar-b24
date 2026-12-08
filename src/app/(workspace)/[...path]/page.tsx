import {notFound,redirect} from "next/navigation";
import {Desk} from "@/components/cycle/desk";
import {demoScreenFor,pageTitle} from "@/lib/cycle/navigation";
import {demoPagesEnabled} from "@/lib/cycle/demo-pages-server";

export default async function Page({params,searchParams}:{params:Promise<{path:string[]}>;searchParams:Promise<Record<string,string|string[]|undefined>>}){
  const {path}=await params;
  const query=await searchParams;
  if(path.length===1&&path[0]==="mind-lab"&&(query.operation==="portfolio"||query.operation==="portfolio_batch"))redirect("/strategy");
  if(path[0]==="workbench"&&path.length<=2)redirect("/me");
  if(!pageTitle(path[0])||path.length>(path[0]==="cases"?2:1))notFound();
  const demoPages=demoPagesEnabled();
  if(demoScreenFor(path[0])&&!demoPages)notFound();
  return <Desk page={path[0]} id={path[1]} query={query} demoPages={demoPages}/>;
}
