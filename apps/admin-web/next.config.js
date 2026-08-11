/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  transpilePackages: ['@ubercole/shared', '@ubercole/types', '@ubercole/ui'],
  experimental: {
    // Optimize package imports for faster builds
    optimizePackageImports: ['lucide-react', 'recharts'],
  },
};

export default nextConfig;
