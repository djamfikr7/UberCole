const path = require('path');

/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: ["@ubercole/shared", "@ubercole/types", "@ubercole/api", "@ubercole/ui", "@ubercole/utils"],
  reactStrictMode: true,
  // S-02: Docker images run the standalone server (`node apps/dispatcher-web/server.js`).
  // Gated on NEXT_OUTPUT so local `next dev -p 3010` stays unchanged.
  output: process.env.NEXT_OUTPUT === 'standalone' ? 'standalone' : undefined,
  // Monorepo root — required for standalone tracing to include workspace deps.
  outputFileTracingRoot: path.join(__dirname, '../../'),
  experimental: {
    optimizePackageImports: ["lucide-react"]
  }
};

module.exports = nextConfig;
