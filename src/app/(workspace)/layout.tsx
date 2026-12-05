import { AccountSession } from "@/components/dcb/account-session";
import { CycleProvider } from "@/components/cycle/integration";
import type { ReactNode } from "react";

export default function WorkspaceLayout({ children }: { children: ReactNode }) {
  return <AccountSession><CycleProvider>{children}</CycleProvider></AccountSession>;
}
