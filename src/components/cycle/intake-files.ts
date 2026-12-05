export function parseCsv(text:string):string[][]{
  const delimiter=text.split(/\r?\n/,1)[0].includes(";")&&!text.split(/\r?\n/,1)[0].includes(",")?";":",";
  const rows:string[][]=[];
  let row:string[]=[],cell="",quoted=false;
  const input=text.replace(/^\uFEFF/,"");
  function end(){row.push(cell);cell="";}
  for(let i=0;i<input.length;i++){
    const c=input[i];
    if(c==='"'){
      if(quoted&&input[i+1]==='"'){cell+='"';i++;}
      else if(quoted||cell==="")quoted=!quoted;
      else throw new Error("علامات اقتباس غير صالحة في CSV.");
    }else if(!quoted&&c===delimiter)end();
    else if(!quoted&&(c==="\n"||c==="\r")){
      if(c==="\r"&&input[i+1]==="\n")i++;
      end();rows.push(row);row=[];
    }else cell+=c;
  }
  if(quoted)throw new Error("حقل CSV غير مغلق.");
  if(cell||row.length){end();rows.push(row);}
  return rows;
}
export async function readInput(file:File):Promise<{headers:string[];rows:unknown[][]}>{
  if(file.size>2_000_000)throw new Error("حجم الملف يتجاوز 2 ميغابايت.");
  let matrix:unknown[][];
  const name=file.name.toLowerCase();
  if(name.endsWith(".xlsx")){
    const Excel=await import("exceljs");
    const book=new Excel.Workbook();
    await book.xlsx.load(await file.arrayBuffer(),{ignoreNodes:["drawing","picture","tableParts"]});
    const sheet=book.worksheets[0];
    if(!sheet||sheet.rowCount>501||sheet.columnCount>64)throw new Error("الورقة الأولى تتجاوز 500 صف أو 64 عموداً.");
    matrix=Array.from({length:sheet.rowCount},(_,r)=>Array.from({length:sheet.columnCount},(_,c)=>{
      const v=sheet.getCell(r+1,c+1).value;
      if(v instanceof Date)return v.toISOString().slice(0,10);
      if(typeof v==="object"&&v!==null)throw new Error("استخدم قيماً ثابتة في Excel بدل الصيغ أو الروابط.");
      return v;
    }));
  }else if(name.endsWith(".csv"))matrix=parseCsv(await file.text());
  else throw new Error("اختر ملف Excel بصيغة XLSX، أو CSV بترميز UTF-8.");
  const [first,...data]=matrix;
  if(!first||first.some(v=>typeof v!=="string"&&v!=null))throw new Error("يجب أن يحتوي السطر الأول على أسماء الأعمدة.");
  const headers=first.map(v=>String(v??"").trim());
  const rows=data.filter(row=>row.some(v=>v!=null&&String(v).trim()!==""));
  if(!rows.length||rows.length>500||headers.length>64||rows.some(r=>r.length>headers.length))
    throw new Error("راجع عدد الصفوف وتطابق الأعمدة مع السطر الأول.");
  return {headers,rows};
}
export function downloadFile(name:string,blob:Blob){
  const url=URL.createObjectURL(blob), a=document.createElement("a");
  a.href=url;a.download=name;a.click();
  window.setTimeout(()=>URL.revokeObjectURL(url),1000);
}
