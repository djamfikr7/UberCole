/**
 * Verify the files robocopy reported as failed actually exist on T: with the
 * same size as the source. Attribute/timestamp errors are cosmetic if the
 * bytes are there.
 *
 * Usage: node scripts/verify-t-copy.mjs
 */
import fs from 'node:fs';
import path from 'node:path';

const SOURCE_ROOT = 'D:\\project01\\Haing drive';
const DEST_ROOT = 'T:\\UberCole';
const logPath = path.join(process.env.TEMP ?? '.', 'robocopy-t.log');

if (!fs.existsSync(logPath)) {
  console.error(`No log at ${logPath} — run scripts\\copy-to-t.cmd first`);
  process.exit(1);
}

const log = fs.readFileSync(logPath, 'utf8');
const failed = new Set();
const pattern = /ERROR\s+\d+\s+\(0x[0-9A-Fa-f]+\)\s+[A-Za-z ]+\s+D:\\project01\\Haing drive\\(.+)/g;
for (const match of log.matchAll(pattern)) {
  failed.add(match[1].trim());
}

const stats = { total: failed.size, ok: 0, missing: [], sizeMismatch: [], sourceGone: [] };
for (const rel of failed) {
  const src = path.join(SOURCE_ROOT, rel);
  const dst = path.join(DEST_ROOT, rel);
  if (!fs.existsSync(src)) {
    stats.sourceGone.push(rel);
    continue;
  }
  if (!fs.existsSync(dst)) {
    stats.missing.push(rel);
    continue;
  }
  const srcSize = fs.statSync(src).size;
  const dstSize = fs.statSync(dst).size;
  if (srcSize === dstSize) stats.ok += 1;
  else stats.sizeMismatch.push(`${rel} (${srcSize} vs ${dstSize})`);
}

console.log(`failed entries in the log : ${stats.total}`);
console.log(`present with equal size  : ${stats.ok}`);
console.log(`missing on T:            : ${stats.missing.length}`);
for (const rel of stats.missing.slice(0, 20)) console.log(`  MISSING ${rel}`);
console.log(`size mismatch            : ${stats.sizeMismatch.length}`);
for (const rel of stats.sizeMismatch.slice(0, 20)) console.log(`  MISMATCH ${rel}`);
console.log(`source no longer exists  : ${stats.sourceGone.length} (deleted/temp files, nothing to copy)`);

if (stats.missing.length === 0 && stats.sizeMismatch.length === 0) {
  console.log('PASS: every failed entry that still exists is on T: with the same size');
} else {
  console.log('PARTIAL: rerun scripts\\copy-to-t.cmd to retry the missing files');
  process.exit(1);
}
