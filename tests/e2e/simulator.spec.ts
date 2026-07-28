import { test, expect } from '@playwright/test';
import { mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';

// Playwright transpiles spec files to CommonJS, so `__dirname` is available at runtime.
const SHOTS_DIR = join(__dirname, 'screenshots');
mkdirSync(SHOTS_DIR, { recursive: true });
// Start from a clean slate so the artifacts form a single run's ordered timeline.
for (const f of readdirSync(SHOTS_DIR)) {
  if (f.endsWith('.png')) rmSync(join(SHOTS_DIR, f), { force: true });
}

/**
 * Stages that MUST appear in the simulator capture log for a full lifecycle pass.
 * These map to the `capture(...)` calls fired by `autoRunFullTest()` and its hooks.
 */
const EXPECTED_STAGES = [
  'TEST_START',
  'LOGINS_DONE',
  'DRIVER_ONLINE',
  'TRIP_CREATED',
  'DRIVER_ASSIGNED',
  'PHASE_IN_PROGRESS',
  'COMPLETE_DONE',
  'PAYMENT_CONFIRM_DONE',
  'RATING_DONE',
  'TEST_COMPLETE',
];

test.describe('UberCole Simulator — Full Lifecycle E2E', () => {
  test('auto-run captures every lifecycle interaction with screenshots', async ({ page }) => {
    let seq = 0;
    const shot = async (name: string) => {
      seq += 1;
      const safe = name.replace(/[^a-z0-9_-]+/gi, '-').toLowerCase();
      const file = join(SHOTS_DIR, `${String(seq).padStart(2, '0')}-${safe}.png`);
      await page.screenshot({ path: file });
      return file;
    };

    // Listen for [CAPTURE] console events and save a sequenced screenshot per stage.
    const consoleStages: string[] = [];
    page.on('console', (msg) => {
      const text = msg.text();
      if (!text.startsWith('[CAPTURE]')) return;
      const stage = (text.slice('[CAPTURE]'.length).trim().split(':')[0] || 'unknown').trim();
      consoleStages.push(stage);
      // Fire-and-forget screenshot for this interaction.
      shot(`capture-${stage}`).catch(() => {
        /* page may be mid-navigation; ignore */
      });
    });

    await page.goto('/');
    await shot('initial-load');

    // App is ready when the Auto-Run button is visible.
    const autoRunBtn = page.getByRole('button', { name: /Auto-Run Full Test/ });
    await expect(autoRunBtn).toBeVisible();
    await shot('ready');

    // Kick off the automated full lifecycle test.
    await autoRunBtn.click();

    // Wait until the capture log records TEST_COMPLETE (exposed on window.captureLog).
    await page.waitForFunction(
      () =>
        Array.isArray((window as unknown as { captureLog?: unknown[] }).captureLog) &&
        ((window as unknown as { captureLog: { stage: string }[] }).captureLog).some(
          (e) => e.stage === 'TEST_COMPLETE',
        ),
      null,
      { timeout: 90_000 },
    );
    await shot('test-complete');

    // Pull the full capture log and assert every expected lifecycle stage ran.
    const log = await page.evaluate(() =>
      ((window as unknown as { captureLog: { stage: string; detail: string }[] }).captureLog ||
        []) as { stage: string; detail: string }[],
    );
    const stages = log.map((e) => e.stage);
    for (const expected of EXPECTED_STAGES) {
      expect(stages, `missing lifecycle stage: ${expected}`).toContain(expected);
    }

    await shot('final-state');
    // eslint-disable-next-line no-console
    console.log(
      `[E2E] PASS — ${consoleStages.length} console captures, ${seq} screenshots, ${stages.length} log entries`,
    );
  });
});
