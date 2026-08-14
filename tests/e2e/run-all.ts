/**
 * UberCole — "Run All Tests" Orchestrator (rebuilt)
 * ===================================================
 * Replaces the legacy bash orchestrator with a typed, data-driven pipeline:
 *
 *   1. SERVICE DISCOVERY  — loads tests/e2e/service-registry.ts (all services,
 *                           horizontal + vertical scaling dimensions)
 *   2. SERVICE AUDIT      — probes every service (health, latency, auth-guard
 *                           contracts); streams results to the live preview
 *   3. E2E SUITES         — unit (fresh test DB) → all-in-one → coverage-gap
 *                           (NEW: covers features added after the legacy suite)
 *                           → Playwright UI; multi-agent harness runs in
 *                           parallel on its live dashboard :9473
 *   4. COVERAGE VALIDATION— every vertical service must map to ≥1 passing suite
 *   5. SUCCESS CRITERIA   — SC-1…SC-11 gate; JSON + text reports; HTML preview
 *
 * Usage:  npm run test:all   (thin launcher in scripts/run-all-tests.sh)
 * Preview: http://localhost:9475 (live SSE dashboard)
 */

import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdirSync, createWriteStream } from 'node:fs';
import { ALL_SERVICES, VERTICAL_SERVICES } from './service-registry.js';
import { auditAll, auditSummary, type AuditEntry } from './service-audit.js';
import { startPreviewServer, type PreviewHandle } from './preview-server.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..', '..');
const REPORT_DIR = join(ROOT, 'tests', 'reports');
const PREVIEW_PORT = 9475;

// ─── Preview server (SSE, live during the run) ───────────────
let globalState: Record<string, unknown> = { phase: 'booting', audit: [], suites: [], coverage: { satisfied: [], gaps: [] } };
let preview: PreviewHandle;
function broadcast(ev: unknown) {
  preview?.broadcast(ev);
}
function startLivePreview(): Promise<void> {
  preview = startPreviewServer(PREVIEW_PORT, () => globalState);
  console.log(`🖥  Preview live → http://localhost:${PREVIEW_PORT}`);
  return Promise.resolve();
}
/** Detach a post-run preview server that survives this process. */
async function handoffPreview() {
  await preview?.close(); // free the port first so the detached child can bind
  const child = spawn('npx', ['tsx', 'tests/e2e/preview-server.ts'], {
    cwd: ROOT,
    detached: true,
    stdio: 'ignore',
  });
  child.unref();
}
// ─── Logging ──────────────────────────────────────────────────
const t = () => new Date().toISOString().slice(11, 19);
function log(msg: string, _level = 'info') {
  const line = `[${t()}] ${msg}`;
  console.log(line);
  broadcast({ type: 'log', msg: line, ts: new Date().toISOString() });
}
function phase(msg: string) {
  globalState = { ...globalState, phase: msg };
  broadcast({ type: 'phase', msg });
}

// ─── Suite runner ─────────────────────────────────────────────
interface SuiteResult { name: string; status: 'pass' | 'fail'; detail: string; code: number }

function runSuite(name: string, cmd: string[], args: string[], cwd: string, logFile: string, opts?: { keepAlive?: boolean; waitFor?: RegExp; timeoutMs?: number }): Promise<SuiteResult> {
  return new Promise((resolve) => {
    mkdirSync(REPORT_DIR, { recursive: true });
    const stream = createWriteStream(logFile, { flags: 'a' });
    const started = Date.now();
    log(`▶ ${name}`);
    stream.write(`${new Date().toISOString()} — START ${name}\n`);

    const child: ChildProcess = spawn(cmd[0] ?? '', [...cmd.slice(1), ...args], { cwd, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    const sink = (chunk: Buffer) => {
      const text = chunk.toString();
      out += text;
      stream.write(text);
      if (opts?.waitFor?.test(out) && !opts.keepAlive) {
        // mark done early but let the child finish naturally
      }
    };
    child.stdout?.on('data', sink);
    child.stderr?.on('data', sink);

    const finish = (code: number) => {
      const ms = Date.now() - started;
      const status: SuiteResult['status'] = code === 0 ? 'pass' : 'fail';
      stream.write(`${new Date().toISOString()} — EXIT ${code} ${name} (${ms}ms)\n`);
      stream.end();
      log(`  ${status === 'pass' ? '✅' : '❌'} ${name} — exit ${code} (${(ms / 1000).toFixed(1)}s)`);
      resolve({ name, status, detail: `exit ${code} in ${(ms / 1000).toFixed(1)}s`, code });
    };

    if (opts?.keepAlive) {
      // e.g. run-e2e harness stays alive to serve its dashboard — resolve on
      // the waitFor marker (or timeout) without killing the child.
      const markerTimer = setInterval(() => {
        if (opts?.waitFor?.test(out)) {
          clearInterval(markerTimer);
          const ms = Date.now() - started;
          const m = out.match(/Scenarios: (\d+) passed, (\d+) failed/);
          const failed = m ? parseInt(m[2] ?? '0', 10) : -1;
          const status: SuiteResult['status'] = failed === 0 ? 'pass' : 'fail';
          stream.write(`${new Date().toISOString()} — READY ${name} (${m?.[0] ?? ''})\n`);
          log(`  ${status === 'pass' ? '✅' : '❌'} ${name} — ${m?.[0] ?? 'summary missing'} (${(ms / 1000).toFixed(1)}s), dashboard stays live`);
          resolve({ name, status, detail: `scenarios ${m?.[0] ?? 'n/a'} (${(ms / 1000).toFixed(1)}s), dashboard :9473 live`, code: status === 'pass' ? 0 : 1 });
        }
      }, 500);
      child.once('exit', (code) => { clearInterval(markerTimer); finish(code ?? 1); });
      setTimeout(() => { clearInterval(markerTimer); finish(1); }, opts.timeoutMs ?? 240_000);
      return;
    }

    child.once('exit', (code) => finish(code ?? 1));
    setTimeout(() => { child.kill('SIGKILL'); finish(2); }, opts?.timeoutMs ?? 600_000);
  });
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ─── Success criteria ─────────────────────────────────────────
const criteria: { id: string; label: string; status: 'PASS' | 'FAIL'; detail: string }[] = [];
function criterion(id: string, label: string, pass: boolean, detail: string) {
  criteria.push({ id, label, status: pass ? 'PASS' : 'FAIL', detail });
  const icon = pass ? '  [PASS]' : '  [FAIL]';
  log(`${icon} ${id} — ${label} ${detail}`);
}

async function httpUp(url: string, okPrefix: string[] = ['2', '3']): Promise<boolean> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(4000) });
    return okPrefix.some((p) => String(res.status).startsWith(p));
  } catch { return false; }
}
async function tcpUp(port: number): Promise<boolean> {
  try {
    const { createConnection } = await import('node:net');
    return await new Promise((res) => {
      const s = createConnection({ port, host: '127.0.0.1' });
      s.once('connect', () => { s.destroy(); res(true); });
      s.once('error', () => res(false));
    });
  } catch { return false; }
}

// ─── Coverage validation ──────────────────────────────────────
function validateCoverage(suiteResults: SuiteResult[], audit: AuditEntry[]) {
  const passed = new Set(suiteResults.filter((s) => s.status === 'pass').map((s) => s.name));
  const auditUp = new Set(audit.filter((e) => e.status === 'up').map((e) => e.serviceId));
  const satisfied: string[] = [];
  const gaps: string[] = [];
  for (const svc of VERTICAL_SERVICES) {
    const refOk = (ref: string) => {
      if (ref === 'probe') return auditUp.has(svc.id);
      const suite = ref.split(':')[0] ?? '';
      if (['unit', 'all-in-one', 'run-e2e', 'playwright', 'gap'].includes(suite)) return passed.has(suite);
      return false;
    };
    if (svc.coverage.some(refOk)) satisfied.push(`${svc.id} (${svc.name})`);
    else gaps.push(`${svc.id} (${svc.name}) — needs: ${svc.coverage.join(', ')}`);
  }
  const coverage = { satisfied, gaps };
  globalState = { ...globalState, coverage };
  broadcast({ type: 'coverage', payload: coverage });
  return coverage;
}

// ─── Main ─────────────────────────────────────────────────────
async function main() {
  const fs = await import('node:fs');
  fs.mkdirSync(REPORT_DIR, { recursive: true });
  const now = new Date().toISOString();
  const suiteResults: SuiteResult[] = [];

  console.log('\n╔═══════════════════════════════════════════════════════════════╗');
  console.log('║  UberCole — Run All Tests (Service Discovery · Audit · E2E)  ║');
  console.log('╚═══════════════════════════════════════════════════════════════╝\n');
  log(`Discovered ${ALL_SERVICES.length} services — ${VERTICAL_SERVICES.length} vertical, ${ALL_SERVICES.length - VERTICAL_SERVICES.length} horizontal`);
  await startLivePreview();

  // ─── 1. AUDIT ───────────────────────────────────────────────
  phase('auditing services');
  log('═══ STEP 1/5 · SERVICE AUDIT ═══');
  const audit = await auditAll(ALL_SERVICES, (entry) => {
    globalState = { ...globalState, audit: [...(globalState.audit as AuditEntry[]), entry] };
    broadcast({ type: 'audit', service: entry });
  });
  const summary = auditSummary(audit);
  log(`Audit complete: ${summary.up} up, ${summary.down} down, ${summary['optional-down']} optional-down, p95 ${summary.p95LatencyMs}ms`);
  if (summary.downServices.length) log(`  DOWN: ${summary.downServices.join(', ')}`, 'warn');
  if (summary.optionalDown.length) log(`  optional-down (tolerated): ${summary.optionalDown.join(', ')}`, 'warn');

  // ─── 2. SUITES ──────────────────────────────────────────────
  phase('running e2e suites');
  log('═══ STEP 2/5 · E2E SUITES ═══');

  // 2a. Multi-agent harness (keep-alive: serves dashboard :9473)
  const dashLog = join(REPORT_DIR, 'multi-agent.log');
  fs.writeFileSync(dashLog, '');
  suiteResults.push(await runSuite('run-e2e', ['npx', 'tsx', 'tests/e2e/run-e2e.ts'], [], ROOT, dashLog,
    { keepAlive: true, waitFor: /Scenarios: \d+ passed, \d+ failed/, timeoutMs: 240_000 }));
  globalState = { ...globalState, suites: suiteResults.map((s) => ({ name: s.name, status: s.status, detail: s.detail })) };

  // 2b. Unit tests (fresh test DB first — mirrors CI)
  suiteResults.push(await runSuite('unit', ['bash', '-lc', 'cd apps/backend && npm run db:test:reset'], [], ROOT, join(REPORT_DIR, 'unit.log'), { timeoutMs: 120_000 }));
  suiteResults.push(await runSuite('unit', ['bash', '-lc', 'cd apps/backend && npx vitest run'], [], ROOT, join(REPORT_DIR, 'unit.log'), { timeoutMs: 300_000 }));

  // 2c. All-in-one cross-vertical + stress
  suiteResults.push(await runSuite('all-in-one', ['npx', 'tsx', 'tests/e2e/all-in-one-e2e.ts'], [], ROOT, join(REPORT_DIR, 'all-in-one.log'), { timeoutMs: 600_000 }));

  // 2d. Coverage-gap completion (NEW — features added after legacy suite)
  suiteResults.push(await runSuite('gap', ['npx', 'tsx', 'tests/e2e/coverage-gap.ts'], [], ROOT, join(REPORT_DIR, 'gap.log'), { timeoutMs: 300_000 }));

  // 2e. Playwright UI (simulator lifecycle)
  suiteResults.push(await runSuite('playwright', ['npx', 'playwright', 'test'], [], ROOT, join(REPORT_DIR, 'ui-playwright.log'), { timeoutMs: 300_000 }));
  globalState = { ...globalState, suites: suiteResults.map((s) => ({ name: s.name, status: s.status, detail: s.detail })) };

  // ─── 3. COVERAGE VALIDATION ─────────────────────────────────
  phase('validating coverage');
  log('═══ STEP 3/5 · COVERAGE VALIDATION ═══');
  const coverage = validateCoverage(suiteResults, audit);
  log(`Verticals covered: ${coverage.satisfied.length}/${coverage.satisfied.length + coverage.gaps.length}`);
  if (coverage.gaps.length) coverage.gaps.forEach((g) => log(`  ⚠️  GAP: ${g}`, 'warn'));

  // ─── 4. SUCCESS CRITERIA ────────────────────────────────────
  phase('evaluating success criteria');
  log('═══ STEP 4/5 · SUCCESS CRITERIA ═══');
  const pgUp = await tcpUp(5432);
  const redisUp = await tcpUp(6379);
  const apiUp = await httpUp('http://localhost:3001/health/live', ['2']);
  const socketUp = await tcpUp(3002);
  const simUp = await httpUp('http://localhost:9474/', ['2']);
  const adminUp = await httpUp('http://localhost:4000/', ['2', '3']);
  const dispUp = await httpUp('http://localhost:3010/', ['2', '3']);

  criterion('SC-1', 'Infrastructure (Postgres, Redis)', pgUp && redisUp, `(pg=${pgUp} redis=${redisUp})`);
  criterion('SC-2', 'Backend API + Socket.IO', apiUp && socketUp, `(api=${apiUp} socket=${socketUp})`);
  criterion('SC-3', 'App servers (admin-web, dispatcher-web, simulator)', adminUp && dispUp && simUp, `(admin=${adminUp} disp=${dispUp} sim=${simUp})`);
  criterion('SC-4', 'Unit tests', suiteResults.find((s) => s.name === 'unit')?.status === 'pass', '');
  criterion('SC-5', 'All-in-one cross-vertical E2E', suiteResults.find((s) => s.name === 'all-in-one')?.status === 'pass', '');
  criterion('SC-6', 'Multi-agent E2E', suiteResults.find((s) => s.name === 'run-e2e')?.status === 'pass', '');
  criterion('SC-7', 'UI E2E (Playwright)', suiteResults.find((s) => s.name === 'playwright')?.status === 'pass', '');
  criterion('SC-8', 'Coverage-gap completion suite', suiteResults.find((s) => s.name === 'gap')?.status === 'pass', '');
  criterion('SC-9', 'Service audit — all non-optional services reachable', summary.down === 0, `(${summary.down} down)`);
  criterion('SC-10', 'Coverage validation — every vertical covered', coverage.gaps.length === 0, `(${coverage.satisfied.length}/${coverage.satisfied.length + coverage.gaps.length} covered)`);
  const stableAfter = await httpUp('http://localhost:3001/health/live', ['2']) && await tcpUp(3002);
  criterion('SC-11', 'Backend stable after full run', stableAfter, '');

  const failedCriteria = criteria.filter((c) => c.status === 'FAIL').length;
  const verdict = failedCriteria === 0 ? 'PASS' : 'FAIL';

  // ─── 5. REPORTS ─────────────────────────────────────────────
  phase('writing reports');
  const report = {
    generatedAt: now,
    verdict,
    criteria,
    audit: audit.map((e) => ({ id: e.serviceId, name: e.name, dimension: e.dimension, status: e.status, latencyMs: e.latencyMs, detail: e.probeDetail, coverage: e.coverage })),
    auditSummary: summary,
    suites: suiteResults,
    coverage,
  };
  const jsonPath = join(REPORT_DIR, 'audit-report.json');
  const txtPath = join(REPORT_DIR, 'success-criteria-report.txt');
  fs.writeFileSync(jsonPath, JSON.stringify(report, null, 2));
  const txt = [
    `UberCole Run-All-Tests report — ${now}`,
    '════════════════════════════════════════════════════════',
    `OVERALL=${verdict}  PASSED_CRITERIA=${criteria.length - failedCriteria}/${criteria.length}`,
    ...criteria.map((c) => `${c.id}|${c.label}|${c.status}|${c.detail}`),
    `AUDIT|up=${summary.up} down=${summary.down} optional=${summary['optional-down']} p95=${summary.p95LatencyMs}ms`,
    `COVERAGE|satisfied=${coverage.satisfied.length} gaps=${coverage.gaps.length}`,
    ...suiteResults.map((s) => `SUITE|${s.name}|${s.status}|${s.detail}`),
  ].join('\n');
  fs.writeFileSync(txtPath, txt);

  globalState = { ...globalState, summary: { verdict, criteria, suites: suiteResults, coverage, auditSummary: summary } };
  broadcast({ type: 'summary', payload: { verdict, criteria, suites: suiteResults, coverage } });

  // ─── Console verdict ────────────────────────────────────────
  log('═══ STEP 5/5 · FINAL VERDICT ═══');
  for (const c of criteria) log(`${c.status === 'PASS' ? '[PASS]' : '[FAIL]'} ${c.id} — ${c.label}`);
  if (verdict === 'PASS') log(`✅ OVERALL: PASS — ${criteria.length - failedCriteria}/${criteria.length} success criteria met`);
  else log(`❌ OVERALL: FAIL — ${failedCriteria} criteria not met`);

  await sleep(1500); // let the preview flush final state
  console.log(`\n📄 JSON report: ${jsonPath}`);
  console.log(`🖥  Preview: http://localhost:${PREVIEW_PORT} (detached, stays live)`);
  await handoffPreview(); // leave a post-run preview server behind, then exit with the verdict
  process.exit(verdict === 'PASS' ? 0 : 1);
}

main().catch((e) => { console.error('FATAL:', e); process.exit(1); });
