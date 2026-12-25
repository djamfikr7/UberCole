import { writeFileSync, mkdirSync } from 'fs';
import { dirname } from 'path';
import type { GenerationReport, ScenarioResult } from '../types/index.js';

export class ReportGenerator {
  private reports: GenerationReport[] = [];
  private bugRegistry: Map<string, ScenarioResult> = new Map();

  addGenerationReport(report: GenerationReport): void {
    this.reports.push(report);
  }

  registerBug(result: ScenarioResult): void {
    const key = `${result.chromosomeId}_${result.uncaughtExceptions.map((e) => e.message).join('|')}`;
    if (!this.bugRegistry.has(key)) {
      this.bugRegistry.set(key, result);
    }
  }

  generateHtml(outputPath = './reports/html-report/index.html'): void {
    mkdirSync(dirname(outputPath), { recursive: true });
    const html = this.buildDashboardHtml();
    writeFileSync(outputPath, html);
  }

  private buildDashboardHtml(): string {
    const generations = this.reports;
    const bugs = Array.from(this.bugRegistry.values());
    const bestFitness = generations.length > 0 ? Math.max(...generations.map((r) => r.bestFitness)) : 0;
    const avgFitness = generations.length > 0 ? generations.reduce((s, r) => s + r.averageFitness, 0) / generations.length : 0;

    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Velocity Genetic Simulation Report</title>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { background: #0d1117; color: #c9d1d9; font-family: 'Segoe UI', system-ui, sans-serif; padding: 24px; }
  h1 { color: #58a6ff; font-size: 24px; margin-bottom: 4px; }
  .subtitle { color: #8b949e; font-size: 13px; margin-bottom: 24px; }
  .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 16px; margin-bottom: 24px; }
  .card { background: #161b22; border: 1px solid #30363d; border-radius: 10px; padding: 18px; }
  .card h3 { font-size: 12px; text-transform: uppercase; color: #8b949e; margin-bottom: 8px; letter-spacing: 0.5px; }
  .metric { font-size: 28px; font-weight: 700; color: #e6edf3; }
  .metric.green { color: #3fb950; }
  .metric.red { color: #f85149; }
  .metric.yellow { color: #d29922; }
  .chart-container { height: 280px; margin-top: 8px; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; }
  th, td { text-align: left; padding: 8px 10px; border-bottom: 1px solid #30363d; }
  th { color: #8b949e; font-weight: 500; }
  .badge { display: inline-block; padding: 2px 8px; border-radius: 4px; font-size: 11px; font-weight: 600; }
  .badge.critical { background: #f8514922; color: #f85149; }
  .badge.high { background: #d2992222; color: #d29922; }
  .badge.medium { background: #58a6ff22; color: #58a6ff; }
  .badge.low { background: #3fb95022; color: #3fb950; }
  .bug-card { margin-bottom: 12px; padding: 12px; background: #0d1117; border-radius: 6px; border-left: 3px solid #f85149; }
  .bug-card h4 { font-size: 13px; margin-bottom: 4px; color: #f85149; }
  .bug-card pre { font-size: 11px; color: #8b949e; white-space: pre-wrap; word-break: break-word; }
</style>
</head>
<body>
<h1>🧬 Velocity Genetic Simulation Report</h1>
<p class="subtitle">Generated at ${new Date().toISOString()}</p>

<div class="grid">
  <div class="card">
    <h3>Generations Run</h3>
    <div class="metric">${generations.length}</div>
  </div>
  <div class="card">
    <h3>Best Fitness</h3>
    <div class="metric green">${bestFitness.toFixed(1)}</div>
  </div>
  <div class="card">
    <h3>Avg Fitness</h3>
    <div class="metric yellow">${avgFitness.toFixed(1)}</div>
  </div>
  <div class="card">
    <h3>Bugs Discovered</h3>
    <div class="metric red">${bugs.length}</div>
  </div>
</div>

<div class="card" style="margin-bottom: 24px;">
  <h3>Fitness Over Generations</h3>
  <div class="chart-container">
    <canvas id="fitnessChart"></canvas>
  </div>
</div>

<div class="grid">
  <div class="card">
    <h3>Top Scenarios</h3>
    <table>
      <thead><tr><th>Gen</th><th>ID</th><th>Fitness</th><th>Diversity</th></tr></thead>
      <tbody>
        ${generations.slice(-10).map((r) => `<tr><td>${r.generation}</td><td>${r.bestChromosomeId.slice(0, 8)}</td><td>${r.bestFitness.toFixed(1)}</td><td>${(r.diversityScore * 100).toFixed(0)}%</td></tr>`).join('')}
      </tbody>
    </table>
  </div>
  <div class="card">
    <h3>Discovered Bugs</h3>
    ${bugs.length === 0 ? '<p style="color:#8b949e;font-size:12px;">No bugs discovered yet.</p>' : bugs.slice(0, 20).map((b, i) => {
      const severity = b.uncaughtExceptions.length > 0 ? 'critical' : b.apiErrors.length > 0 ? 'high' : 'medium';
      const msg = b.uncaughtExceptions[0]?.message || b.apiErrors[0]?.url || 'Unknown issue';
      return `<div class="bug-card"><h4><span class="badge ${severity}">${severity.toUpperCase()}</span> Bug #${i + 1}</h4><pre>${msg}</pre><p style="font-size:11px;color:#8b949e;margin-top:4px;">Chromosome: ${b.chromosomeId} | Gen: ${b.generation}</p></div>`;
    }).join('')}
  </div>
</div>

<script>
const ctx = document.getElementById('fitnessChart').getContext('2d');
const labels = ${JSON.stringify(generations.map((r) => `G${r.generation}`))};
const bestData = ${JSON.stringify(generations.map((r) => r.bestFitness))};
const avgData = ${JSON.stringify(generations.map((r) => r.averageFitness))};
const worstData = ${JSON.stringify(generations.map((r) => r.worstFitness))};

function drawLine(data, color, label) {
  if (data.length < 2) return;
  const w = ctx.canvas.width = ctx.canvas.offsetWidth;
  const h = ctx.canvas.height = ctx.canvas.offsetHeight;
  const padding = 30;
  const max = Math.max(...data, 1);
  const min = Math.min(...data, 0);
  const range = max - min || 1;

  ctx.beginPath();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  data.forEach((v, i) => {
    const x = padding + (i / (data.length - 1)) * (w - padding * 2);
    const y = h - padding - ((v - min) / range) * (h - padding * 2);
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  });
  ctx.stroke();

  ctx.fillStyle = color;
  ctx.font = '11px sans-serif';
  ctx.fillText(label, w - 60, h - padding - ((data[data.length-1] - min) / range) * (h - padding * 2));
}

drawLine(bestData, '#3fb950', 'Best');
drawLine(avgData, '#58a6ff', 'Avg');
drawLine(worstData, '#f85149', 'Worst');
</script>
</body>
</html>`;
  }
}
