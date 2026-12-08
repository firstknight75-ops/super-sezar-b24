import {AccountSession} from "@/components/dcb/account-session";
import {CompanyActivation,ActivationWelcome} from "@/components/cycle/company-activation";

export default function ActivationPage(){
  return <AccountSession signedOutContent={<ActivationWelcome/>}><CompanyActivation/></AccountSession>;
}
