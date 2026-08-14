/**
 * UberCole Mobile Simulator Server
 *
 * Serves the mobile simulator HTML and proxies API requests to the backend,
 * eliminating CORS issues during local testing.
 *
 * Usage:
 *   npx tsx tests/mobile-simulator/serve.ts
 *
 * The simulator will be available at http://localhost:9474
 */

import { createServer } from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));

const PORT = parseInt(process.env.SIM_PORT || '9474', 10);
const BACKEND = process.env.E2E_BASE_URL || 'http://localhost:3001';

const server = createServer(async (req: IncomingMessage, res: ServerResponse) => {
  // Proxy API + health requests to backend
  if (req.url?.startsWith('/api/') || req.url?.startsWith('/health')) {
    const targetUrl = `${BACKEND}${req.url}`;
    try {
      const headers: Record<string, string> = {
        'Content-Type': req.headers['content-type'] || 'application/json',
      };
      if (req.headers['authorization']) {
        headers['Authorization'] = req.headers['authorization'];
      }

      // Read body for POST/PATCH/PUT
      let body: string | undefined;
      if (['POST', 'PATCH', 'PUT', 'DELETE'].includes(req.method || '')) {
        body = await new Promise<string>((resolve) => {
          let data = '';
          req.on('data', (chunk) => (data += chunk));
          req.on('end', () => resolve(data));
        });
      }

      const proxyRes = await fetch(targetUrl, {
        method: req.method || 'GET',
        headers,
        ...(body ? { body } : {}),
      });

      const responseBody = await proxyRes.text();
      res.writeHead(proxyRes.status, {
        'Content-Type': proxyRes.headers.get('content-type') || 'application/json',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization',
        'Access-Control-Allow-Methods': 'GET, POST, PATCH, PUT, DELETE, OPTIONS',
      });
      res.end(responseBody);
    } catch (err) {
      res.writeHead(502, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Backend unreachable', detail: String(err) }));
    }
    return;
  }

  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Access-Control-Allow-Methods': 'GET, POST, PATCH, PUT, DELETE, OPTIONS',
    });
    res.end();
    return;
  }

  // Serve the simulator HTML
  if (req.url === '/' || req.url === '/index.html') {
    try {
      const html = readFileSync(join(__dirname, 'index.html'), 'utf-8');
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end(html);
    } catch {
      res.writeHead(500);
      res.end('Simulator file not found');
    }
    return;
  }

  res.writeHead(404);
  res.end('Not found');
});

server.listen(PORT, () => {
  console.log('');
  console.log('╔══════════════════════════════════════════════════════════╗');
  console.log('║       UberCole Mobile Simulator (Web Testing)          ║');
  console.log('╠══════════════════════════════════════════════════════════╣');
  console.log(`║  Simulator:  http://localhost:${PORT}                      ║`);
  console.log(`║  Backend:    ${BACKEND.padEnd(42)}║`);
  console.log('╠══════════════════════════════════════════════════════════╣');
  console.log('║  Panels: Rider App | Driver App | Admin Panel           ║');
  console.log('║  All API calls are proxied (no CORS issues)            ║');
  console.log('╚══════════════════════════════════════════════════════════╝');
  console.log('');
});
