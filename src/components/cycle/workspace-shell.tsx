"use client";
import Link from "next/link";

import type {ReactNode} from "react";
import {Activity, BellRing, ChartNoAxesCombined, ClipboardCheck, CreditCard, Database, FileText, Gauge, ChevronLeft, LayoutGrid, LogOut, MessageCircleQuestion, Package, Percent, SlidersHorizontal, Users} from "lucide-react";
import {Sheet,SheetContent,SheetHeader,SheetTitle} from "@/components/ui/sheet";
import {useEffect,useState} from "react";
import {PasswordButton,endSession,restoreOwnerPermissions} from "../dcb/account-session";
import {permissionPresets,roleLabels} from "@/lib/access/seed";
import type {AppUser,PermissionKey} from "@/lib/dcb/types";

const groups=[
  {label:"اليوم",links:{me:ClipboardCheck,"command-room":Gauge,cases:FileText}},
  {label:"التشغيل",links:{deviations:BellRing,inventory:Package,collection:CreditCard,"field-execution":ClipboardCheck,offers:Percent}},
  {label:"التحليل والقرار",links:{raid:ClipboardCheck,strategy:LayoutGrid,"plan-kpis":ChartNoAxesCombined,"mind-lab":SlidersHorizontal,ask:MessageCircleQuestion,"weekly-report":FileText,memory:Activity}},
  {label:"النظام",links:{"data-center":Database,rules:SlidersHorizontal,settings:Users}},
];
type Props={
  user:AppUser;page:string;title:string;today:string;demo:boolean;
  nav:[string,[string,PermissionKey[]]][];children:ReactNode;
};

export function WorkspaceShell({user,page,title,today,demo,nav,children}:Props){
  const [menuOpen,setMenuOpen]=useState(false);
  useEffect(()=>{
    const root=document.documentElement;
    root.dataset.role=user.role;
    return()=>{delete root.dataset.role;};
  },[user.role]);
  const labels=new Map(nav.map(([key,[label]])=>[key,label]));
  const groupLabel=groups.find(g=>Object.hasOwn(g.links,page))?.label;
  // Only a withdrawal the owner cannot undo by hand needs the recovery button.
  const missingBaseline=user.role==="gm"&&permissionPresets.gm.some(key=>!user.permissions.includes(key));
  function menu(){
    return <>
      <nav aria-label="الشاشات" className="sezar-nav">
        {groups.map(({label,links})=>{
          const items=Object.entries(links).filter(([key])=>labels.has(key));
          return items.length>0&&<div key={label}>
            <h2>{label}</h2><ul>{items.map(([key,Icon])=><li key={key}>
              <Link href={"/"+key} onClick={()=>setMenuOpen(false)} aria-current={key===page?"page":undefined}><Icon size={18} aria-hidden="true"/>{labels.get(key)}</Link>
            </li>)}</ul>
          </div>;
        })}
        {demo&&<Link href="/workbench" onClick={()=>setMenuOpen(false)}><LayoutGrid size={18} aria-hidden="true"/>أدوات B24 التجريبية</Link>}
      </nav>
      <div className="sezar-account">
        <div className="sezar-identity"><i className="sezar-role-dot" aria-hidden="true"/><span><small>{roleLabels[user.role]}</small><strong>{user.name}</strong></span></div>
        {missingBaseline&&<button type="button" className="erp-account-link" onClick={()=>void restoreOwnerPermissions()}>استعادة صلاحياتي الأساسية</button>}
        <PasswordButton/>
        <button type="button" className="erp-account-link" onClick={()=>void endSession()}><LogOut size={15} aria-hidden="true"/> تسجيل الخروج</button>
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
        <button type="button" className="sezar-menu-toggle" aria-label="القائمة" onClick={()=>setMenuOpen(true)}><LayoutGrid size={22}/></button>
        <div><small className="sezar-crumbs">{groupLabel&&<><span>{groupLabel}</span>{today&&<ChevronLeft size={12} aria-hidden="true"/>}</>}{today&&<time dir="ltr">{today}</time>}</small><h1>{title}</h1></div>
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
