import {notFound} from "next/navigation";
import {Desk} from "@/components/cycle/desk";
import {DcbShell} from "@/components/dcb/shell";
import {destinations} from "@/lib/cycle/navigation";
export default async function Page({params,searchParams}:{params:Promise<{path:string[]}>;searchParams:Promise<Record<string,string|string[]|undefined>>}){
  const {path}=await params;
  if(path[0]==="workbench"&&path.length<=2){if(process.env.SEZAR_DEMO!=="1")notFound();return <DcbShell/>;}
  if(!Object.hasOwn(destinations,path[0])||path.length>(path[0]==="cases"?2:1))notFound();
  return <Desk page={path[0]} id={path[1]} query={await searchParams}/>;
}
