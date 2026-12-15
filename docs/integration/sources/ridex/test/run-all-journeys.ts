import { spawn } from "child_process";
import { readdir, mkdir, writeFile } from "fs/promises";
import { join, basename } from "path";
import { cwd } from "process";

// ── Colors ──────────────────────────────────────────────────────────────────
const C = {
  reset: "\x1b[0m",
  bold: "\x1b[1m",
  red: "\x1b[31m",
  green: "\x1b[32m",
  yellow: "\x1b[33m",
  blue: "\x1b[34m",
  magenta: "\x1b[35m",
  cyan: "\x1b[36m",
  gray: "\x1b[90m",
  bgRed: "\x1b[41m",
  bgGreen: "\x1b[42m",
  bgYellow: "\x1b[43m",
  bgBlue: "\x1b[44m",
};

// ── Types ───────────────────────────────────────────────────────────────────
interface JourneyResult {
  name: string;
  steps: number;
  passed: number;
  failed: number;
  timeMs: number;
  error?: string;
  exitCode: number;
  stdout: string;
  stderr: string;
}

interface Args {
  filter?: string;
  sequential: boolean;
}

// ── Arg parsing ─────────────────────────────────────────────────────────────
function parseArgs(): Args {
  const args = process.argv.slice(2);
  return {
    filter: args.find((a) => a.startsWith("--filter="))?.split("=")[1],
    sequential: args.includes("--sequential"),
  };
}

// ── Discover journey files ──────────────────────────────────────────────────
async function discoverJourneys(filter?: string): Promise<string[]> {
  const journeysDir = join(cwd(), "test", "journeys");
  const files = await readdir(journeysDir);
  const journeyFiles = files
    .filter((f) => /^.*-journey-.*\.ts$/.test(f))
    .sort();

  if (!journeyFiles.length) {
    console.error(
      `${C.red}No journey test files found in test/journeys/${C.reset}`,
    );
    process.exit(1);
  }

  if (filter) {
    const filtered = journeyFiles.filter((f) =>
      basename(f, ".ts").toLowerCase().includes(filter.toLowerCase()),
    );
    if (!filtered.length) {
      console.error(
        `${C.red}No journeys matching "${filter}" found. Available:${C.reset}`,
      );
      journeyFiles.forEach((f) =>
        console.error(`  ${C.gray}- ${basename(f, ".ts")}${C.reset}`),
      );
      process.exit(1);
    }
    return filtered;
  }

  return journeyFiles;
}

// ── Run a single journey in a child process ─────────────────────────────────
function runJourney(filePath: string): Promise<JourneyResult> {
  return new Promise((resolve) => {
    const name = basename(filePath, ".ts");
    const start = Date.now();
    let stdout = "";
    let stderr = "";

    const child = spawn("npx", ["tsx", filePath], {
      cwd: cwd(),
      stdio: ["inherit", "pipe", "pipe"],
      env: { ...process.env, FORCE_COLOR: "1" },
    });

    child.stdout?.on("data", (d: Buffer) => {
      const chunk = d.toString();
      stdout += chunk;
      process.stdout.write(chunk);
    });

    child.stderr?.on("data", (d: Buffer) => {
      const chunk = d.toString();
      stderr += chunk;
      process.stderr.write(chunk);
    });

    child.on("close", (exitCode) => {
      const timeMs = Date.now() - start;

      // Parse results from stdout if available
      let steps = 0;
      let passed = 0;
      let failed = 0;

      const stepsMatch = stdout.match(/Steps:\s*(\d+)/);
      const passedMatch = stdout.match(/Passed:\s*(\d+)/);
      const failedMatch = stdout.match(/Failed:\s*(\d+)/);

      if (stepsMatch) steps = parseInt(stepsMatch[1], 10);
      if (passedMatch) passed = parseInt(passedMatch[1], 10);
      if (failedMatch) failed = parseInt(failedMatch[1], 10);

      // Fallback: count step lines
      if (steps === 0) {
        const stepLines = stdout.match(/STEP \d+\/\d+/g);
        if (stepLines) {
          steps = stepLines.length;
          passed = stepLines.filter((l) => stdout.includes(`${l}`)).length;
        }
      }

      resolve({
        name,
        steps,
        passed,
        failed,
        timeMs,
        exitCode: exitCode ?? 1,
        stdout,
        stderr,
      });
    });

    child.on("error", (err) => {
      resolve({
        name: basename(filePath, ".ts"),
        steps: 0,
        passed: 0,
        failed: 0,
        timeMs: Date.now() - start,
        error: err.message,
        exitCode: 1,
        stdout,
        stderr,
      });
    });
  });
}

// ── Format time ─────────────────────────────────────────────────────────────
function fmtTime(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

// ── Print results table ─────────────────────────────────────────────────────
function printResultsTable(results: JourneyResult[], totalTimeMs: number) {
  const totalSteps = results.reduce((s, r) => s + r.steps, 0);
  const totalPassed = results.reduce((s, r) => s + r.passed, 0);
  const totalFailed = results.reduce((s, r) => s + r.failed, 0);

  const nameWidth = Math.max(
    20,
    ...results.map((r) => r.name.length),
    "TOTAL".length,
  );

  const border = "═".repeat(nameWidth + 42);
  const thinBorder = "─".repeat(nameWidth + 42);

  const header = `${C.bold}${C.bgBlue} RIDEX INTEGRATION TEST RESULTS ${C.reset}`;
  const headerPadded = header.padEnd(border.length + 18);

  console.log(`\n${C.bold}${C.blue}╔${border}╗${C.reset}`);
  console.log(
    `${C.bold}${C.blue}║${C.reset}${headerPadded}${C.bold}${C.blue}║${C.reset}`,
  );
  console.log(`${C.bold}${C.blue}╠${border}╣${C.reset}`);

  // Column headers
  const colFmt = (label: string, width: number) =>
    label
      .padStart(Math.floor(width / 2) + Math.ceil(label.length / 2))
      .padEnd(width);
  const nameCol = colFmt("Journey", nameWidth + 2);
  const stepsCol = colFmt("Steps", 7);
  const passCol = colFmt("Passed", 8);
  const failCol = colFmt("Failed", 8);
  const timeCol = colFmt("Time", 8);

  console.log(
    `${C.bold}${C.blue}║${C.reset} ${nameCol}│${stepsCol}│${passCol}│${failCol}│${timeCol} ${C.bold}${C.blue}║${C.reset}`,
  );
  console.log(
    `${C.bold}${C.blue}╠${"═".repeat(nameWidth + 2)}╪${"═".repeat(7)}╪${"═".repeat(8)}╪${"═".repeat(8)}╪${"═".repeat(8)}╣${C.reset}`,
  );

  // Rows
  for (const r of results) {
    const statusColor =
      r.failed === 0 ? C.green : r.passed > 0 ? C.yellow : C.red;
    const nameStr = r.name.padEnd(nameWidth + 2);
    const stepsStr = String(r.steps).padStart(7);
    const passStr = `${C.green}${String(r.passed).padStart(8)}${C.reset}`;
    const failStr =
      r.failed > 0
        ? `${C.red}${String(r.failed).padStart(8)}${C.reset}`
        : `${C.gray}${String(0).padStart(8)}${C.reset}`;
    const timeStr = fmtTime(r.timeMs).padStart(8);

    console.log(
      `${C.bold}${C.blue}║${C.reset} ${nameStr}│${stepsStr}│${passStr}│${failStr}│${timeStr} ${C.bold}${C.blue}║${C.reset}`,
    );
  }

  // Total row
  console.log(
    `${C.bold}${C.blue}╠${"═".repeat(nameWidth + 2)}╪${"═".repeat(7)}╪${"═".repeat(8)}╪${"═".repeat(8)}╪${"═".repeat(8)}╣${C.reset}`,
  );
  const totalName = "TOTAL".padEnd(nameWidth + 2);
  const totalStepsStr = String(totalSteps).padStart(7);
  const totalPassStr = `${C.green}${String(totalPassed).padStart(8)}${C.reset}`;
  const totalFailStr =
    totalFailed > 0
      ? `${C.red}${String(totalFailed).padStart(8)}${C.reset}`
      : `${C.gray}${String(0).padStart(8)}${C.reset}`;
  const totalTimeStr = fmtTime(totalTimeMs).padStart(8);

  console.log(
    `${C.bold}${C.blue}║${C.reset} ${C.bold}${totalName}│${totalStepsStr}│${totalPassStr}│${totalFailStr}│${totalTimeStr} ${C.bold}${C.blue}║${C.reset}`,
  );
  console.log(`${C.bold}${C.blue}╚${border}╝${C.reset}`);

  // Pass rate
  const passRate =
    totalSteps > 0 ? ((totalPassed / totalSteps) * 100).toFixed(1) : "0.0";
  const icon =
    totalFailed === 0 ? "✅" : totalPassed > totalFailed ? "⚠️" : "❌";
  const rateColor =
    totalFailed === 0 ? C.green : totalPassed > totalFailed ? C.yellow : C.red;

  console.log(
    `\n${C.bold}Overall: ${rateColor}${passRate}% PASS RATE${C.reset} ${icon}\n`,
  );
}

// ── Save results ────────────────────────────────────────────────────────────
async function saveResults(results: JourneyResult[]) {
  const resultsDir = join(cwd(), "test", "results");
  await mkdir(resultsDir, { recursive: true });

  const totalSteps = results.reduce((s, r) => s + r.steps, 0);
  const totalPassed = results.reduce((s, r) => s + r.passed, 0);
  const totalFailed = results.reduce((s, r) => s + r.failed, 0);
  const totalTimeMs = Math.max(...results.map((r) => r.timeMs));

  const report = {
    timestamp: new Date().toISOString(),
    journeys: results.map((r) => ({
      name: r.name,
      steps: r.steps,
      passed: r.passed,
      failed: r.failed,
      timeMs: r.timeMs,
      exitCode: r.exitCode,
      error: r.error,
    })),
    summary: {
      totalJourneys: results.length,
      totalSteps,
      totalPassed,
      totalFailed,
      totalTimeMs,
      passRate: totalSteps > 0 ? (totalPassed / totalSteps) * 100 : 0,
    },
  };

  await writeFile(
    join(resultsDir, "latest.json"),
    JSON.stringify(report, null, 2),
  );

  // Also save timestamped copy
  const ts = new Date().toISOString().replace(/[:.]/g, "-");
  await writeFile(
    join(resultsDir, `results-${ts}.json`),
    JSON.stringify(report, null, 2),
  );
}

// ── Main ────────────────────────────────────────────────────────────────────
async function main() {
  const { filter, sequential } = parseArgs();

  console.log(
    `\n${C.bold}${C.cyan}╭─────────────────────────────────────────────────────╮${C.reset}`,
  );
  console.log(
    `${C.bold}${C.cyan}│${C.reset}  ${C.bold}RideX Journey Test Runner${C.reset}                        ${C.bold}${C.cyan}│${C.reset}`,
  );
  console.log(
    `${C.bold}${C.cyan}╰─────────────────────────────────────────────────────╯${C.reset}\n`,
  );

  const journeyFiles = await discoverJourneys(filter);
  const mode = sequential ? "sequential" : "parallel";

  console.log(`${C.gray}Mode: ${C.bold}${mode}${C.reset}`);
  console.log(`${C.gray}Journeys: ${C.bold}${journeyFiles.length}${C.reset}\n`);

  const overallStart = Date.now();
  let results: JourneyResult[];

  if (sequential) {
    results = [];
    for (let i = 0; i < journeyFiles.length; i++) {
      const file = journeyFiles[i];
      const name = basename(file, ".ts");
      console.log(
        `${C.bold}${C.magenta}[${i + 1}/${journeyFiles.length}]${C.reset} Running ${C.bold}${name}${C.reset}...`,
      );
      const result = await runJourney(file);
      results.push(result);
      const icon = result.failed === 0 ? C.green + "✓" : C.red + "✗";
      console.log(
        `  ${icon}${C.reset} ${name} — ${fmtTime(result.timeMs)} (${result.passed}/${result.steps} passed)\n`,
      );
    }
  } else {
    console.log(
      `${C.bold}${C.yellow}Running all journeys in parallel...${C.reset}\n`,
    );
    results = await Promise.all(journeyFiles.map((f) => runJourney(f)));
  }

  const totalTimeMs = Date.now() - overallStart;

  // Sort by name for consistent output
  results.sort((a, b) => a.name.localeCompare(b.name));

  printResultsTable(results, totalTimeMs);
  await saveResults(results);

  const totalFailed = results.reduce((s, r) => s + r.failed, 0);
  process.exit(totalFailed > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error(`${C.red}Fatal error:${C.reset}`, err);
  process.exit(1);
});
