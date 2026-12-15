import { appendFileSync, mkdirSync } from 'fs';
import { dirname } from 'path';

export class Logger {
  private logPath: string;

  constructor(logPath = './reports/evolution.log') {
    this.logPath = logPath;
    try {
      mkdirSync(dirname(logPath), { recursive: true });
    } catch { /* ignore */ }
  }

  info(message: string, data?: Record<string, unknown>): void {
    this.write('INFO', message, data);
  }

  warn(message: string, data?: Record<string, unknown>): void {
    this.write('WARN', message, data);
  }

  error(message: string, data?: Record<string, unknown>): void {
    this.write('ERROR', message, data);
  }

  private write(level: string, message: string, data?: Record<string, unknown>): void {
    const timestamp = new Date().toISOString();
    const line = JSON.stringify({ timestamp, level, message, ...data }) + '\n';
    try {
      appendFileSync(this.logPath, line);
    } catch { /* ignore */ }
    console.log(`[${timestamp}] ${level}: ${message}`);
  }
}
