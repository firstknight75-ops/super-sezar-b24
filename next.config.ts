import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  outputFileTracingIncludes: { "/api/decision-core": ["./python/**/*.py"] },
  outputFileTracingExcludes: { "/*": ["./runtime/**"] },
  reactStrictMode: false,
  // Set by the host that presents the development preview; empty locally.
  allowedDevOrigins: process.env.SEZAR_DEV_ORIGIN ? process.env.SEZAR_DEV_ORIGIN.split(",") : undefined,
};

export default nextConfig;
