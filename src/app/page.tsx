import { Desk } from "@/components/cycle/desk";
import { AccountSession } from "@/components/dcb/account-session";
import { CycleProvider } from "@/components/cycle/integration";

/** الجذر يعرض مساحة العمل مباشرة (200) — نفس محتوى /me بلا إعادة توجيه */
export default function Home() {
  return (
    <AccountSession>
      <CycleProvider>
        <Desk page="me" />
      </CycleProvider>
    </AccountSession>
  );
}
