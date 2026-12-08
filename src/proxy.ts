import {NextResponse,type NextRequest} from "next/server";
import {featureForPath} from "@/lib/licensing/features.mjs";
import {retiredPages} from "@/lib/cycle/navigation";
import {licenseStatus} from "@/lib/licensing/server.mjs";

function securedPage(request:NextRequest){
  if(request.nextUrl.pathname.startsWith("/api/"))return NextResponse.next();
  const nonce=Buffer.from(crypto.randomUUID()).toString("base64");
  const dev=process.env.NODE_ENV==="development";
  const policy=[
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}'${dev?" 'unsafe-eval'":""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "frame-ancestors 'none'",
    "form-action 'self'",
  ].join("; ");
  const requestHeaders=new Headers(request.headers);
  requestHeaders.set("Content-Security-Policy",policy);
  const response=NextResponse.next({request:{headers:requestHeaders}});
  response.headers.set("Content-Security-Policy",policy);
  return response;
}

export function proxy(request:NextRequest){
  const path=request.nextUrl.pathname;
  if(process.env.SEZAR_COMMERCIAL==="1"&&process.env.SEZAR_TRUST_CADDY==="1"&&
    (request.headers.get("x-forwarded-proto")!=="https"||!request.headers.get("x-sezar-client-ip"))){
    return NextResponse.json({error:"افتح التطبيق عبر عنوان HTTPS الخاص بالشركة."},
      {status:426,headers:{"Cache-Control":"no-store"}});
  }
  let normalized:string;
  try{normalized=decodeURIComponent(path);}catch{
    return NextResponse.json({error:"مسار غير صالح."},{status:400});
  }
  const route=normalized.replace(/\/$/,"")||"/";
  const oldPage=route.slice(1);
  if(Object.hasOwn(retiredPages,oldPage)){
    const next=new URL(retiredPages[oldPage],request.url);
    const operation=request.nextUrl.searchParams.get("operation");
    if(oldPage==="view-core"&&operation)next.searchParams.set("operation",operation);
    return NextResponse.redirect(next);
  }
  const license=licenseStatus();
  if(!license.required)return securedPage(request);
  if(!license.active){
    if(route==="/")return NextResponse.redirect(new URL("/activation",request.url));
    if(["/activation","/api/access/session","/api/access/login","/api/access/logout","/api/access/activation","/api/health"].includes(route))return securedPage(request);
  }
  const feature=featureForPath(route);
  const status=!license.active?402:feature&&!license.features.includes(feature)?403:0;
  if(!status)return securedPage(request);
  if(status===403)console.warn(JSON.stringify({event:"access-denied",route,status,requestId:crypto.randomUUID()}));
  const message=status===402?"ترخيص التطبيق غير مفعّل أو منتهي. تواصل مع مسؤول التثبيت.":"ترخيص هذه الميزة غير مفعّل أو منتهي.";
  const headers={"Cache-Control":"no-store"};
  if(path.startsWith("/api/"))return NextResponse.json({error:message}, {status,headers});
  return new NextResponse(`<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><title>ترخيص سوبر سيزار</title><main><h1>ترخيص سوبر سيزار</h1><p>${message}</p><a href="/activation">إدارة التفعيل</a></main></html>`,
    {status,headers:{...headers,"Content-Type":"text/html; charset=utf-8","Content-Security-Policy":"default-src 'none'; base-uri 'none'; frame-ancestors 'none'"}});
}
export const config={matcher:["/((?!_next/static|_next/image|favicon.ico|logo.svg|robots.txt).*)"]};
