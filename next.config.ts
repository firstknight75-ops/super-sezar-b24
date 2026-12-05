import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  outputFileTracingIncludes: { "/api/decision-core": ["./python/**/*.py"] },
  outputFileTracingExcludes: { "/*": ["./runtime/**"] },
  reactStrictMode: false,
};

export default nextConfig;
