"use client";

import {useEffect} from "react";
import {toast} from "sonner";
import {ListFilter,Search,X} from "lucide-react";
import {useDcb} from "@/lib/dcb/store";
import {scale} from "@/lib/dcb/data";
import type {DemoScreen} from "@/lib/cycle/navigation";
import type {Role} from "@/lib/dcb/types";
import {Button} from "@/components/ui/button";
import {Popover,PopoverContent,PopoverTrigger} from "@/components/ui/popover";
import {cn} from "@/lib/utils";
import { RepsScreen } from "@/components/dcb/screens/reps";
import { CustomersScreen } from "@/components/dcb/screens/customers";
import { GroupScreen } from "@/components/dcb/screens/group";

export function DemoPageContent({screen}:{screen:DemoScreen}){
  const {role,filters,setFilter,clearFilters}=useDcb();
  useEffect(()=>{
    function showPowerBiReference(event:Event){
      const reference=(event as CustomEvent<string>).detail;
      toast.info(reference,{description:"مرجع Power BI توضيحي ضمن بيانات العرض."});
    }
    window.addEventListener("dcb-powerbi",showPowerBiReference);
    return ()=>window.removeEventListener("dcb-powerbi",showPowerBiReference);
  },[]);
  const activeChips=([
    ["city","المدينة","الكل"],["warehouse","المخزن","الكل"],["channel","القناة","الكل"],
    ["category","الفئة","الكل"],["period","الفترة","اليوم"],["search","بحث",""],
  ] as const).filter(([key,,initial])=>filters[key]!==initial);

  return <section>
    <div className="sezar-demo-banner" role="note">
      <b>صفحة توضيحية</b><span>تتضمن أمثلة تدريبية وبيانات عرض.</span>
    </div>
    <div className="my-3 flex flex-wrap items-center gap-2">
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" size="sm" className={cn("h-9 gap-1.5 border-stone-300 text-stone-600", activeChips.length > 0 && "border-brand-400 bg-brand-50 text-brand-700")}>
                  <ListFilter className="h-4 w-4" />
                  <span>تصفية</span>
                  {activeChips.length > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-brand-600 px-1 text-[11px] font-bold text-white">{activeChips.length}</span>}
                </Button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-[min(92vw,380px)] p-4">
                <div className="mb-3 flex items-center justify-between">
                  <span className="text-[14px] font-bold text-stone-800">تصفية الصفحات التوضيحية</span>
                  {activeChips.length > 0 && <button onClick={clearFilters} className="text-[13px] font-semibold text-red-600 hover:underline">مسح الكل</button>}
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <FilterSelect label="المدينة" value={filters.city} onChange={(v) => setFilter("city", v)} options={["الكل", ...scale.cities]} />
                  <FilterSelect label="المخزن" value={filters.warehouse} onChange={(v) => setFilter("warehouse", v)} options={["الكل", ...scale.warehousesList]} />
                  <FilterSelect label="القناة" value={filters.channel} onChange={(v) => setFilter("channel", v)} options={["الكل", ...scale.channels]} />
                  <FilterSelect label="الفئة" value={filters.category} onChange={(v) => setFilter("category", v)} options={["الكل", ...scale.categories]} />
                  <div className="col-span-2"><FilterSelect label="الفترة" value={filters.period} onChange={(v) => setFilter("period", v)} options={scale.periods} /></div>
                  <label className="col-span-2 block">
                    <span className="mb-1 block text-[12px] text-stone-500">بحث</span>
                    <div className="flex h-10 items-center gap-2 rounded-lg border border-stone-300 bg-white px-3 focus-within:border-brand-500">
                      <Search className="h-4 w-4 shrink-0 text-stone-400" />
                      <input value={filters.search} onChange={(e) => setFilter("search", e.target.value)} placeholder="منتج / عميل / مدينة" className="min-w-0 flex-1 bg-transparent text-[14px] placeholder:text-stone-400 focus:outline-none" />
                    </div>
                  </label>
                </div>
              </PopoverContent>
            </Popover>

      {activeChips.map(([key,label,initial])=><button key={key} type="button" onClick={()=>setFilter(key,initial)}
        className="inline-flex items-center gap-1 rounded-full border px-2 py-1 text-sm">
        {label} {filters[key]} <X size={14} aria-hidden="true"/>
      </button>)}
    </div>
    {renderBody(screen,role)}
  </section>;
}

function renderBody(id:DemoScreen,role:Role){
  switch(id){
    case "reps":return <RepsScreen/>;
    case "customers":return <CustomersScreen role={role}/>;
    case "group":return <GroupScreen role={role}/>;
  }
}

/** قائمة منسدلة صغيرة لشريط الفلاتر العامة */
function FilterSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: string[];
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-[12px] text-stone-500">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-10 w-full rounded-lg border border-stone-300 bg-white px-2 text-[14px] text-stone-800 focus:border-brand-500 focus:outline-none"
      >
        {options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
    </label>
  );
}
