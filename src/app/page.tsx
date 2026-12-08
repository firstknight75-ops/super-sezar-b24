import {redirect} from "next/navigation";
import {licenseStatus} from "@/lib/licensing/server.mjs";
import { Desk } from "@/components/cycle/desk";
import { AccountSession } from "@/components/dcb/account-session";
import {demoPagesEnabled} from "@/lib/cycle/demo-pages-server";
import { CycleProvider } from "@/components/cycle/integration";

export const dynamic="force-dynamic";

export default function Home() {
  const license=licenseStatus();
  if(license.required&&!license.active)redirect("/activation");
  return (
    <AccountSession>
      <CycleProvider>
        <Desk page="me" demoPages={demoPagesEnabled()} />
      </CycleProvider>
    </AccountSession>
  );
}
