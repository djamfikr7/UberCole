/**
 * UberCole — Preview Server
 * ==========================
 * Serves the live service-discovery + audit + E2E preview page.
 *
 * Two usage modes:
 *  - LIVE (in-process): the orchestrator calls startPreviewServer(port, getState)
 *    and streams events via the returned `broadcast()` in real time.
 *  - DETACHED (post-run): `npx tsx tests/e2e/preview-server.ts` — spawned
 *    detached by the orchestrator so the preview survives after it exits.
 *    State is read from tests/reports/audit-report.json on every request.
 */

import { createServer, type Server, type ServerResponse } from 'node:http';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..', '..');
const REPORT_PATH = join(ROOT, 'tests', 'reports', 'audit-report.json');
const PORT = Number(process.env.PREVIEW_PORT ?? 9475);

export interface PreviewHandle {
  server: Server;
  /** Push an SSE event to every connected preview client. */
  broadcast: (ev: unknown) => void;
  close: () => Promise<void>;
}

export function startPreviewServer(port: number, getState: () => unknown): PreviewHandle {
  const sseClients = new Set<ServerResponse>();
  const broadcast = (ev: unknown) => {
    const data = `data: ${JSON.stringify(ev)}\n\n`;
    for (const res of sseClients) res.write(data);
  };

  const server = createServer((req, res) => {
    if (req.url === '/events') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive', 'Access-Control-Allow-Origin': '*' });
      res.write(`data: ${JSON.stringify({ type: 'init', payload: getState() })}\n\n`);
      sseClients.add(res);
      req.on('close', () => sseClients.delete(res));
      return;
    }
    if (req.url === '/api/state') {
      res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
      res.end(JSON.stringify(getState()));
      return;
    }
    try {
      const html = readFileSync(join(__dirname, 'preview.html'), 'utf-8');
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end(html);
    } catch {
      res.writeHead(500);
      res.end('preview.html missing');
    }
  });

  server.listen(port, '0.0.0.0');
  return {
    server,
    broadcast,
    close: () => new Promise((resolve) => server.close(() => resolve())),
  };
}

function stateFromReport(): unknown {
  try {
    const report = JSON.parse(readFileSync(REPORT_PATH, 'utf-8')) as {
      verdict?: string;
      audit?: unknown[];
      suites?: unknown[];
      coverage?: { satisfied: string[]; gaps: string[] };
    };
    return {
      phase: 'complete',
      audit: report.audit ?? [],
      suites: report.suites ?? [],
      coverage: report.coverage ?? { satisfied: [], gaps: [] },
      summary: { verdict: report.verdict ?? 'UNKNOWN' },
    };
  } catch {
    return { phase: 'no report yet', audit: [], suites: [], coverage: { satisfied: [], gaps: [] } };
  }
}

// Standalone (detached) entry point — robust entry detection that works under
// tsx/esbuild CJS+ESM interop (import.meta.url vs process.argv[1] normalization).
const isEntry = !!process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isEntry) {
  startPreviewServer(PORT, stateFromReport);
  // eslint-disable-next-line no-console
  console.log(`🖥  Preview (detached) live → http://localhost:${PORT}`);
}
