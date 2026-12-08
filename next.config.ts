import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers(){
    return [{source:"/:path*",headers:[
      {key:"X-Frame-Options",value:"DENY"},
      {key:"X-Content-Type-Options",value:"nosniff"},
      {key:"Referrer-Policy",value:"same-origin"},
      {key:"Permissions-Policy",value:"camera=(), microphone=(), geolocation=()"},
    ]}];
  },
  output: "standalone",
  outputFileTracingIncludes: {
    "/api/decision-core": ["./python/**/*.py"],
    // nft يتبع شرط التصدير الافتراضي في pg-cloudflare (dist/empty.js) بينما
    // pg/lib/stream.js يطلب dist/index.js صراحةً، فيفشل تجميع OpenNext بلا هذا الملف.
    "/*": ["./node_modules/pg-cloudflare/dist/index.js"],
  },
  outputFileTracingExcludes: { "/*": ["./runtime/**"] },
  reactStrictMode: false,
  // Set by the host that presents the development preview; empty locally.
  allowedDevOrigins: process.env.SEZAR_DEV_ORIGIN ? process.env.SEZAR_DEV_ORIGIN.split(",") : undefined,
};

export default nextConfig;
