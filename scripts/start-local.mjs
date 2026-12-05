import {productionSettings} from "./commercial-profile.mjs";

if(process.env.SEZAR_COMMERCIAL==="1")productionSettings();
process.env.HOSTNAME = process.env.SEZAR_HOST || "127.0.0.1";
await import("../.next/standalone/server.js");
