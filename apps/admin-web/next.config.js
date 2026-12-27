import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  transpilePackages: ['@ubercole/shared', '@ubercole/types', '@ubercole/ui'],
  // S-02: Docker images run the standalone server (`node apps/admin-web/server.js`).
  // Gated on NEXT_OUTPUT so local `next dev` / `next start` stay unchanged.
  output: process.env.NEXT_OUTPUT === 'standalone' ? 'standalone' : undefined,
  // Monorepo root — required for standalone tracing to include workspace deps.
  outputFileTracingRoot: path.join(__dirname, '../../'),
  experimental: {
    // Optimize package imports for faster builds
    optimizePackageImports: ['lucide-react', 'recharts'],
  },
};

export default nextConfig;
