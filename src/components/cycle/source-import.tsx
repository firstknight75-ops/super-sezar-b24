"use client";
import {useEffect,useState} from "react";
import {catalog} from "@/lib/cycle/intake-catalog";
import {downloadFile,readInput} from "./intake-files";

type Result={rows:number;ready:boolean;committed:boolean;alreadyImported?:boolean;token?:string;
  errors:{row:number;message:string}[];sample:Record<string,unknown>[]};
type History={id:string;dataset:string;created:string;rows:number}[];

export function SourceImport(){
  const [dataset,setDataset]=useState("sales"),[file,setFile]=useState<Awaited<ReturnType<typeof readInput>>|null>(null);
  const [mapping,setMapping]=useState<Record<string,number>>({}),[result,setResult]=useState<Result|null>(null);
  const [history,setHistory]=useState<History>([]),[error,setError]=useState(""),[busy,setBusy]=useState(false);
  const template=catalog[dataset];
  const visibleFields=template.fields.filter(field=>field.type!=="json");
  const [historyFailed,setHistoryFailed]=useState(false);
  async function fetchHistory(signal?:AbortSignal) {
    const response=await fetch("/api/intake",{signal});
    if(!response.ok)throw new Error();
    const output=await response.json();
    if(!Array.isArray(output.batches))throw new Error();
    return output.batches as History;
  }
  async function loadHistory(signal?:AbortSignal) {
    try {
      setHistory(await fetchHistory(signal));
      setHistoryFailed(false);
    } catch {
      if(!signal?.aborted)setHistoryFailed(true);
    }
  }
  useEffect(()=>{
    const controller=new AbortController();
    fetchHistory(controller.signal)
      .then(batches=>{setHistory(batches);setHistoryFailed(false);})
      .catch(()=>{if(!controller.signal.aborted)setHistoryFailed(true);});
    return ()=>controller.abort();
  },[]);
  function remap(headers:string[],id:string){
    setMapping(Object.fromEntries(catalog[id].fields.map(f=>[f.key,headers.indexOf(f.key)])));
  }
  async function run(action:"preview"|"commit"){
    if(!file)return;
    setError("");setBusy(true);
    try{
      const rows=file.rows.map(row=>Object.fromEntries(visibleFields
        .filter(f=>(mapping[f.key]??-1)>=0).map(f=>[f.key,row[mapping[f.key]]])));
      const response=await fetch("/api/intake",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({dataset,action,rows,token:result?.token})});
      const output=await response.json();
      if(!response.ok)throw new Error(output.error);
      setResult(output);
      if(output.committed)await loadHistory();
    }catch(e){setError(e instanceof Error?e.message:"تعذر الاستيراد.");}
    finally{setBusy(false);}
  }
  async function templateFile(){
    setError("");
    try{
      const Excel=await import("exceljs"), book=new Excel.Workbook();
      const sheet=book.addWorksheet(dataset,{views:[{rightToLeft:true}]});
      sheet.addRow(visibleFields.map(f=>f.key)).font={bold:true};
      for(const [i,field] of visibleFields.entries()){
        sheet.getColumn(i+1).width=Math.max(16,field.key.length+4);
        if(field.type==="date"||field.type==="text")sheet.getColumn(i+1).numFmt="@";
      }
      const guide=book.addWorksheet("دليل",{views:[{rightToLeft:true}]});
      guide.addRows([["الحقل","النوع","إلزامي"],...visibleFields.map(f=>[f.key,f.type,f.required?"نعم":"اختياري"])]);
      const bytes=await book.xlsx.writeBuffer();
      downloadFile(dataset+".xlsx",new Blob([new Uint8Array(bytes)],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}));
    }catch(e){setError(e instanceof Error?e.message:"تعذر إنشاء القالب.");}
  }
  return <section className="cc-panel cc-form">
    <h2>مركز استيراد البيانات</h2>
    <label>نوع البيانات<select disabled={busy} value={dataset} onChange={e=>{setDataset(e.target.value);setResult(null);if(file)remap(file.headers,e.target.value);}}>
      {Object.entries(catalog).filter(([key])=>key!=="scenarios").map(([key,item])=><option key={key} value={key}>{item.label}</option>)}</select></label>
    <p>{template.target==="observation"?"يُغذّي رصد الانحرافات الفعلي.":template.target==="evidence"?"يربط المرجع بالقضية.":["salesTargets","budgets","invoices","expenses"].includes(dataset)?"يغذّي مؤشرات المبيعات والميزانية حسب الشهر والفرع والصنف.":"يُحفظ في سجل المصادر للمطابقة. تشغيل المحركات يحتاج إلى رصد أو سيناريو مرتبط."}</p>
    <div className="flex flex-wrap gap-2">
      <button className="cc-btn" type="button" onClick={()=>void templateFile()}>نزّل قالب Excel</button>
      <button className="cc-btn" type="button" onClick={()=>downloadFile(dataset+".csv",new Blob(["\uFEFF"+visibleFields.map(f=>f.key).join(",")+"\n"],{type:"text/csv;charset=utf-8"}))}>نزّل قالب CSV</button>
    </div>
    <label>ملف Excel أو CSV<input type="file" disabled={busy} accept=".xlsx,.csv" onChange={async e=>{
      const next=e.target.files?.[0];setResult(null);setFile(null);setError("");
      if(!next)return;
      setBusy(true);
      try{const parsed=await readInput(next);setFile(parsed);remap(parsed.headers,dataset);}
      catch(err){setError(err instanceof Error?err.message:"تعذر فتح الملف.");}
      finally{setBusy(false);}
    }}/></label>
    {file&&<details open><summary>مطابقة أعمدة الملف · {file.rows.length} صف</summary><div className="desk-filters">
      {visibleFields.map(f=><label key={f.key}>{f.key}{f.required?" *":""}
        <select disabled={busy} value={mapping[f.key]??-1} onChange={e=>{setMapping({...mapping,[f.key]:Number(e.target.value)});setResult(null);}}>
        <option value={-1}>—</option>{file.headers.map((h,i)=><option key={i} value={i}>{h||"عمود "+(i+1)}</option>)}</select></label>)}
    </div><button className="cc-btn" disabled={busy} onClick={()=>void run("preview")}>معاينة وفحص قبل الحفظ</button></details>}
    {error&&<p role="alert">{error}</p>}
    {result&&<div role="status">
      <p>{result.committed?result.alreadyImported?"الدفعة مسجلة سابقاً.":"حُفظت الدفعة كاملة.":result.ready?"المعاينة ناجحة. راجع العينة ثم احفظ.":"توقف الحفظ حتى تصحيح الصفوف."}</p>
      {result.errors.length>0&&<ul>{result.errors.slice(0,30).map(e=><li key={e.row}>صف {e.row} · {e.message}</li>)}</ul>}
      {result.sample.length>0&&<details><summary>عينة القيم بعد المطابقة</summary>
        <div className="sezar-scroll-table" tabIndex={0} role="region" aria-label="عينة الاستيراد">
          <table className="sezar-table"><thead><tr>{Object.keys(result.sample[0]).map(key=><th scope="col" key={key}>{key}</th>)}</tr></thead>
            <tbody>{result.sample.map((row,index)=><tr key={index}>{Object.keys(result.sample[0]).map(key=><td key={key}>
              {typeof row[key]==="string"||typeof row[key]==="number"?String(row[key]):"—"}
            </td>)}</tr>)}</tbody>
          </table>
        </div>
      </details>}
      {result.ready&&!result.committed&&<button className="cc-btn" disabled={busy} onClick={()=>void run("commit")}>احفظ الدفعة كاملة</button>}
    </div>}
    <details><summary>سجل الدفعات</summary>{historyFailed&&<p role="alert">تعذّر تحديث سجل الدفعات. <button type="button" onClick={()=>void loadHistory()}>أعد المحاولة</button></p>}<ul>{history.map(h=><li key={h.id}>{catalog[h.dataset]?.label??h.dataset} · {h.rows} صف · {h.created.slice(0,10)}</li>)}</ul></details>
  </section>;
}
