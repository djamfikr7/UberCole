/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: ["@ubercole/shared", "@ubercole/types", "@ubercole/api", "@ubercole/ui", "@ubercole/utils"],
  reactStrictMode: true,
  experimental: {
    optimizePackageImports: ["lucide-react"]
  }
};

module.exports = nextConfig;
