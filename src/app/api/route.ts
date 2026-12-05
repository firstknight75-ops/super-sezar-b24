import {failed,requirePrincipal,respond} from "@/lib/access/server";
export function GET(request:Request){try{requirePrincipal(request);return respond({service:"SUPER SEZAR"});}catch(e){return failed(e);}}
