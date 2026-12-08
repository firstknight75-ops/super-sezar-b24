import {Desk} from "@/components/cycle/desk";
import {demoPagesEnabled} from "@/lib/cycle/demo-pages-server";

export const dynamic="force-dynamic";

export default function MyWorkPage(){
  return <Desk page="me" demoPages={demoPagesEnabled()}/>;
}
