import {cycleMode} from "./repository";

export function demoPagesEnabled(){
  return process.env.SEZAR_DEMO==="1"&&process.env.SEZAR_COMMERCIAL!=="1"&&cycleMode()==="demo";
}
