"use client";
import Link from "next/link";

import type {ReactNode} from "react";
import {Activity, BellRing, ChartNoAxesCombined, ClipboardCheck, CreditCard, Database, FileText, Gauge, ChevronLeft, LayoutGrid, LockKeyhole, LogOut, MessageCircleQuestion, Package, Percent, SlidersHorizontal, Users} from "lucide-react";
import {Sheet,SheetContent,SheetHeader,SheetTitle} from "@/components/ui/sheet";
import {useEffect,useState} from "react";
import {PasswordButton,endSession,restoreOwnerPermissions} from "../dcb/account-session";
import {permissionPresets,roleLabels} from "@/lib/access/seed";
import type {AppUser} from "@/lib/dcb/types";
import {accountCopy,defaultPreferences,navigationLabel} from "@/lib/access/preferences";
import {featureForPath} from "@/lib/licensing/features.mjs";
import {demoEntries,permittedPages} from "@/lib/cycle/navigation";

const groups=[
  {label:"اليوم",id:"today",links:{me:ClipboardCheck,"command-room":Gauge,cases:FileText}},
  {label:"التشغيل",id:"operations",links:{deviations:BellRing,"company-map":LayoutGrid,inventory:Package,collection:CreditCard,"field-execution":ClipboardCheck,offers:Percent}},
  {label:"التحليل والقرار",id:"analysis",links:{raid:ClipboardCheck,strategy:LayoutGrid,portfolio:ChartNoAxesCombined,"plan-kpis":ChartNoAxesCombined,"mind-lab":SlidersHorizontal,ask:MessageCircleQuestion,"weekly-report":FileText,memory:Activity}},
  {label:"النظام",id:"system",links:{reliability:Gauge,"data-center":Database,rules:SlidersHorizontal,settings:Users}},
];
type Props={
  user:AppUser;page:string;title:string;today:string;demo:boolean;
  nav:[string,string][];children:ReactNode;
};

export function WorkspaceShell({user,page,title,today,demo,nav,children}:Props){
  const [menuOpen,setMenuOpen]=useState(false);
  const prefs=user.preferences??defaultPreferences;
  const t=accountCopy[prefs.language];
  useEffect(()=>{
    const root=document.documentElement;
    root.dataset.role=user.role;
    if(prefs.reduceMotion)root.dataset.reduceMotion="true";
    return()=>{delete root.dataset.role;delete root.dataset.reduceMotion;};
  },[user.role,prefs.reduceMotion]);
  const labels=new Map(nav.map(([key,label])=>[key,navigationLabel(key,label,prefs.language)]));
  const locked=new Map(user.licenseFeatures===undefined?[]:
    permittedPages({...user,licenseFeatures:undefined},false).filter(([key])=>{
      const feature=featureForPath("/"+key);
      return feature&&!user.licenseFeatures?.includes(feature)&&!user.hiddenPages?.includes(key);
    }).map(([key,label])=>[key,navigationLabel(key,label,prefs.language)]));
  const groupLabel=groups.find(g=>Object.hasOwn(g.links,page)||demoEntries.some(([id,meta])=>page==="view-"+id&&meta.group===g.id));
  const shownGroup=groupLabel?navigationLabel(groupLabel.id,groupLabel.label,prefs.language):null;
  // Only a withdrawal the owner cannot undo by hand needs the recovery button.
  const missingBaseline=user.role==="gm"&&permissionPresets.gm.some(key=>!user.permissions.includes(key));
  function menu(){
    return <>
      <nav aria-label="الشاشات" className="sezar-nav">
        {groups.map(({label,id,links})=>{
          const items=[
            ...Object.entries(links),
            ...demoEntries.filter(([,meta])=>meta.group===id).map(([screen])=>["view-"+screen,FileText] as const),
          ].filter(([key])=>labels.has(key)||locked.has(key));
          return items.length>0&&<div key={label}>
            <h2>{navigationLabel(id,label,prefs.language)}</h2><ul>{items.map(([key,Icon])=><li key={key}>
              {locked.has(key)
                ?<span className="sezar-nav-locked" aria-disabled="true"><LockKeyhole size={16} aria-hidden="true"/>{locked.get(key)} <small>غير مفعّلة</small></span>
                :<Link href={"/"+key} onClick={()=>setMenuOpen(false)} aria-current={key===page?"page":undefined}><Icon size={18} aria-hidden="true"/>{labels.get(key)}</Link>}
            </li>)}</ul>
          </div>;
        })}
      </nav>
      <div className="sezar-account">
        <div className="sezar-identity"><i className="sezar-role-dot" aria-hidden="true"/><span><small>{roleLabels[user.role]}</small><strong>{user.name}</strong></span></div>
        {missingBaseline&&<button type="button" className="erp-account-link" onClick={()=>void restoreOwnerPermissions()}>استعادة صلاحياتي الأساسية</button>}
        <Link href="/account-settings" className="erp-account-link" onClick={()=>setMenuOpen(false)} aria-current={page==="account-settings"?"page":undefined}><SlidersHorizontal size={15} aria-hidden="true"/> {t.settings}</Link>
        {user.role==="gm"&&user.licenseFeatures!==undefined&&<Link href="/activation" className="erp-account-link" onClick={()=>setMenuOpen(false)}>تفعيل الشركة</Link>}
        <PasswordButton label={t.password}/>
        <button type="button" className="erp-account-link" onClick={()=>void endSession()}><LogOut size={15} aria-hidden="true"/> {t.logout}</button>
      </div>
    </>;
  }

  return <div className="desk">
    <aside className="sezar-sidebar">
      <Link href="/me" className="sezar-brand"><span><Activity size={20} aria-hidden="true"/></span><div><strong>سوبر سيزار</strong><small>منصة القرار التجاري</small></div></Link>
      {menu()}
    </aside>
    <div className="sezar-workspace">
      <header className="desk-title">
        <button type="button" className="sezar-menu-toggle" aria-label={t.menu} onClick={()=>setMenuOpen(true)}><LayoutGrid size={22}/></button>
        <div><small className="sezar-crumbs">{shownGroup&&<><span>{shownGroup}</span>{today&&<ChevronLeft size={12} aria-hidden="true"/>}</>}{today&&<time dir="ltr">{today}</time>}</small><h1>{title}</h1></div>
      </header>
      {demo&&<div className="sezar-demo-banner" role="note"><b>بيانات عرض (DEMO)</b><span>الأرقام والقضايا في هذه الشاشات توضيحية وليست من سجلات الشركة.</span></div>}
      <main className="cc-integrated">{children}</main>
    </div>
    <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
      <SheetContent side="right" dir="rtl" className="sezar-drawer" aria-describedby={undefined}>
        <SheetHeader><SheetTitle className="sezar-drawer-title">سوبر سيزار</SheetTitle></SheetHeader>
        {menu()}
      </SheetContent>
    </Sheet>
  </div>;
}
