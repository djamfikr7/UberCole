import { WebSocketServer, WebSocket } from 'ws';
import { createServer } from 'http';
import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { EvolutionEventBus, type ExecutionEvent } from './event-bus.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

export class WsBroadcaster {
  private wss: WebSocketServer;
  private clients: Set<WebSocket> = new Set();
  private eventBus = EvolutionEventBus.getInstance();
  private httpServer: ReturnType<typeof createServer>;

  constructor(port: number = 9099) {
    this.httpServer = createServer((req, res) => {
      if (req.url === '/' || req.url === '/dashboard') {
        const html = readFileSync(join(__dirname, 'dashboard.html'), 'utf-8');
        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end(html);
      } else {
        res.writeHead(404);
        res.end('Not found');
      }
    });

    this.wss = new WebSocketServer({ server: this.httpServer });

    this.wss.on('connection', (ws) => {
      this.clients.add(ws);
      ws.on('close', () => this.clients.delete(ws));
    });

    this.httpServer.listen(port, () => {
      console.log(`[Dashboard] Live monitoring at http://localhost:${port}`);
    });

    this.eventBus.onEvent((event) => this.broadcast(event));
  }

  private broadcast(event: ExecutionEvent): void {
    const message = JSON.stringify(event);
    for (const client of this.clients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(message);
      }
    }
  }

  shutdown(): void {
    for (const client of this.clients) {
      client.close();
    }
    this.clients.clear();
    this.wss.close();
    this.httpServer.close();
  }
}
