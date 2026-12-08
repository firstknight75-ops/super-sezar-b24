import {createInterface} from "node:readline";

const limits={401:20,403:10,429:5};
const counts={401:0,403:0,429:0};
const input=createInterface({input:process.stdin});
for await(const line of input){
  try{
    const event=JSON.parse(line);
    if(event.event!=="login-denied"&&event.event!=="access-denied")continue;
    if(Object.hasOwn(counts,event.status))counts[event.status]++;
  }catch{/* Journal may contain human-readable service messages. */}
}
const exceeded=Object.keys(limits).filter(status=>counts[status]>=limits[status]);
console[exceeded.length?"error":"log"](JSON.stringify({event:exceeded.length?"security-alert":"security-summary",counts,exceeded}));
if(exceeded.length)process.exitCode=1;
