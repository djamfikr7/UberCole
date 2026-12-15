import express from 'express';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { EvolutionEventBus, type ExecutionEvent } from './event-bus.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

export class DashboardServer {
  private app = express();
  private clients: express.Response[] = [];
  private port: number;
  private eventBus = EvolutionEventBus.getInstance();

  constructor(port = 8765) {
    this.port = port;
    this.setupRoutes();
  }

  private setupRoutes(): void {
    this.app.use(express.static(join(__dirname, '../../reports')));
    this.app.use(express.json());

    this.app.get('/', (_req, res) => {
      const htmlPath = join(__dirname, 'dashboard.html');
      res.send(readFileSync(htmlPath, 'utf-8'));
    });

    this.app.get('/events', (req, res) => {
      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders();

      this.clients.push(res);
      this.sendEvent(res, { type: 'system_log', timestamp: new Date().toISOString(), data: { message: 'Connected to evolution stream' } });

      req.on('close', () => {
        this.clients = this.clients.filter((c) => c !== res);
      });
    });

    this.app.get('/api/status', (_req, res) => {
      res.json({ status: 'running', clients: this.clients.length });
    });
  }

  start(): void {
    this.eventBus.onEvent((event) => this.broadcast(event));
    this.app.listen(this.port, () => {
      console.log(`🧬 Dashboard live at http://localhost:${this.port}`);
      console.log(`📡 SSE stream at http://localhost:${this.port}/events`);
    });
  }

  private broadcast(event: ExecutionEvent): void {
    for (const client of this.clients) {
      this.sendEvent(client, event);
    }
  }

  private sendEvent(res: express.Response, event: ExecutionEvent): void {
    res.write(`data: ${JSON.stringify(event)}\n\n`);
  }
}
