#!/usr/bin/env node
/**
 * aurora-codemod.mjs — replace hard-coded Tailwind palette classes with the
 * semantic token classes that Aurora / Design System v2 defines.
 *
 * Why: tokens.css (and the Aurora override) only work if components consume
 * `bg-card`, `text-muted-foreground`, `bg-primary`... Hard-coded `bg-slate-800`
 * / `bg-sky-500` bypass the token layer entirely, so the app looks generic no
 * matter what the tokens say.
 *
 * Usage:
 *   node scripts/aurora-codemod.mjs apps/admin-web/src          # dry run
 *   node scripts/aurora-codemod.mjs apps/admin-web/src --write  # apply
 *
 * The mapping is intentionally semantic, not shade-for-shade:
 *   slate  -> background / card / muted / border / foreground
 *   sky    -> primary (brand signal)
 *   red    -> danger
 *   emerald-> secondary (money-positive)
 *   amber  -> accent (caution)
 *   violet -> purple (premium)
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = process.argv[2];
const write = process.argv.includes('--write');
if (!root) {
  console.error('usage: node scripts/aurora-codemod.mjs <dir> [--write]');
  process.exit(1);
}

const PALETTES =
  'slate|gray|zinc|neutral|sky|blue|emerald|green|red|rose|amber|orange|violet|indigo|purple';

/** Aliases collapse onto one semantic ramp before lookup. */
const NORMALISE = {
  gray: 'slate',
  zinc: 'slate',
  neutral: 'slate',
  rose: 'red',
  orange: 'amber',
  green: 'emerald',
  indigo: 'violet',
  purple: 'violet',
};

/** property -> palette -> shade -> token (+opacity kept from source) */
const MAP = {
  bg: {
    slate: {
      50: 'background',
      100: 'muted',
      200: 'muted',
      300: 'elevated',
      400: 'elevated',
      500: 'elevated',
      600: 'elevated',
      700: 'elevated',
      800: 'card',
      900: 'background',
      950: 'background',
    },
    sky: {
      50: 'primary/5',
      100: 'primary/10',
      200: 'primary/15',
      300: 'primary',
      400: 'primary',
      500: 'primary',
      600: 'primary',
      700: 'primary',
      800: 'primary/20',
      900: 'primary/15',
      950: 'primary/10',
    },
    blue: {
      50: 'primary/5',
      100: 'primary/10',
      200: 'primary/15',
      300: 'primary',
      400: 'primary',
      500: 'primary',
      600: 'primary',
      700: 'primary',
      800: 'primary/20',
      900: 'primary/15',
      950: 'primary/10',
    },
    red: {
      50: 'danger/5',
      100: 'danger/10',
      200: 'danger/15',
      400: 'danger',
      500: 'danger',
      600: 'danger',
      700: 'danger',
      900: 'danger/15',
      950: 'danger/10',
    },
    rose: {
      50: 'danger/5',
      100: 'danger/10',
      200: 'danger/15',
      500: 'danger',
      600: 'danger',
      700: 'danger',
      900: 'danger/15',
    },
    emerald: {
      50: 'secondary/5',
      100: 'secondary/10',
      200: 'secondary/15',
      500: 'secondary',
      600: 'secondary',
      700: 'secondary',
      900: 'secondary/15',
    },
    green: {
      50: 'secondary/5',
      100: 'secondary/10',
      200: 'secondary/15',
      500: 'secondary',
      600: 'secondary',
      700: 'secondary',
      900: 'secondary/15',
    },
    amber: {
      50: 'accent/10',
      100: 'accent/15',
      200: 'accent/20',
      500: 'accent',
      600: 'accent',
      900: 'accent/15',
    },
    orange: {
      50: 'accent/10',
      100: 'accent/15',
      200: 'accent/20',
      500: 'accent',
      600: 'accent',
      900: 'accent/15',
    },
    violet: {
      100: 'purple/10',
      200: 'purple/15',
      500: 'purple',
      600: 'purple',
      800: 'purple/20',
      900: 'purple/15',
    },
    indigo: {
      100: 'purple/10',
      200: 'purple/15',
      500: 'purple',
      600: 'purple',
      800: 'purple/20',
      900: 'purple/15',
    },
    purple: {
      100: 'purple/10',
      200: 'purple/15',
      500: 'purple',
      600: 'purple',
      800: 'purple/20',
      900: 'purple/15',
    },
  },
  text: {
    slate: {
      50: 'foreground',
      100: 'foreground',
      200: 'muted-foreground',
      300: 'muted-foreground',
      400: 'muted-foreground',
      500: 'muted-foreground',
      600: 'muted-foreground',
      700: 'foreground',
      800: 'foreground',
      900: 'foreground',
      950: 'foreground',
    },
    sky: {
      200: 'primary',
      300: 'primary',
      400: 'primary',
      500: 'primary',
      600: 'primary',
      700: 'primary',
      800: 'primary',
    },
    blue: {
      200: 'primary',
      300: 'primary',
      400: 'primary',
      500: 'primary',
      600: 'primary',
      700: 'primary',
      800: 'primary',
    },
    red: {
      200: 'danger',
      300: 'danger',
      400: 'danger',
      500: 'danger',
      600: 'danger',
      700: 'danger',
      800: 'danger',
    },
    rose: {
      200: 'danger',
      300: 'danger',
      400: 'danger',
      500: 'danger',
      600: 'danger',
      700: 'danger',
      800: 'danger',
    },
    emerald: {
      200: 'secondary',
      300: 'secondary',
      400: 'secondary',
      500: 'secondary',
      600: 'secondary',
      700: 'secondary',
      800: 'secondary',
    },
    green: {
      200: 'secondary',
      300: 'secondary',
      400: 'secondary',
      500: 'secondary',
      600: 'secondary',
      700: 'secondary',
      800: 'secondary',
    },
    amber: {
      200: 'accent',
      300: 'accent',
      400: 'accent',
      500: 'accent',
      600: 'accent',
      700: 'accent',
      800: 'accent',
    },
    orange: {
      200: 'accent',
      300: 'accent',
      400: 'accent',
      500: 'accent',
      600: 'accent',
      700: 'accent',
      800: 'accent',
    },
    violet: {
      200: 'purple',
      300: 'purple',
      400: 'purple',
      500: 'purple',
      600: 'purple',
      800: 'purple',
    },
    indigo: {
      200: 'purple',
      300: 'purple',
      400: 'purple',
      500: 'purple',
      600: 'purple',
      800: 'purple',
    },
    purple: {
      200: 'purple',
      300: 'purple',
      400: 'purple',
      500: 'purple',
      600: 'purple',
      800: 'purple',
    },
  },
  border: {
    slate: {
      100: 'border',
      200: 'border',
      300: 'border',
      400: 'border',
      500: 'border',
      600: 'border',
      700: 'border',
      800: 'border',
      900: 'border',
    },
    sky: {
      200: 'primary',
      300: 'primary',
      400: 'primary',
      500: 'primary',
      600: 'primary',
      800: 'primary',
    },
    blue: {
      200: 'primary',
      300: 'primary',
      400: 'primary',
      500: 'primary',
      600: 'primary',
      800: 'primary',
    },
    red: {
      200: 'danger',
      300: 'danger',
      400: 'danger',
      500: 'danger',
      600: 'danger',
      700: 'danger',
      800: 'danger',
    },
    emerald: {
      200: 'secondary',
      300: 'secondary',
      400: 'secondary',
      500: 'secondary',
      700: 'secondary',
      800: 'secondary',
    },
    amber: { 200: 'accent', 300: 'accent', 400: 'accent', 500: 'accent', 800: 'accent' },
    violet: { 200: 'purple', 300: 'purple', 400: 'purple', 500: 'purple', 800: 'purple' },
  },
  ring: {
    slate: { 200: 'ring', 300: 'ring', 700: 'ring' },
    sky: { 300: 'ring', 400: 'ring', 500: 'ring', 600: 'ring' },
    blue: { 300: 'ring', 400: 'ring', 500: 'ring', 600: 'ring' },
    red: { 400: 'danger', 500: 'danger' },
    emerald: { 400: 'secondary', 500: 'secondary' },
  },
  from: { slate: { 50: 'background', 100: 'muted', 800: 'card', 900: 'background' } },
  to: { slate: { 50: 'background', 100: 'muted', 800: 'card', 900: 'background' } },
  via: { slate: { 50: 'background', 100: 'muted', 800: 'card', 900: 'background' } },
  divide: { slate: { 100: 'border', 200: 'border', 700: 'border', 800: 'border' } },
};

const UTIL = new RegExp(
  `((?:(?:dark|hover|focus|focus-visible|active|disabled|group-hover|motion-safe|first|last|sm|md|lg|xl|2xl):)*)` +
    `(bg|text|border|ring|from|to|via|divide)-(${PALETTES})-(\\d{2,3})(?:\\/(\\d{1,3}))?`,
  'g',
);

function walk(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(path));
    else if (path.endsWith('.tsx') || path.endsWith('.ts')) out.push(path);
  }
  return out;
}

const files = walk(root);

let changedFiles = 0;
let replaced = 0;
const samples = [];

for (const file of files) {
  const src = readFileSync(file, 'utf8');
  const out = src
    .replace(UTIL, (match, variants, prop, palette, shade, opacity) => {
      const ramp = NORMALISE[palette] ?? palette;
      const token = MAP[prop]?.[ramp]?.[Number(shade)];
      if (!token) return match;
      const [name, presetOpacity] = token.split('/');
      const finalOpacity = opacity ? `/${opacity}` : presetOpacity ? `/${presetOpacity}` : '';
      return `${variants}${prop}-${name}${finalOpacity}`;
    })
    // white text only survives on tokens whose foreground is ink
    .replace(
      /\b(bg-primary|bg-danger|bg-secondary|bg-accent|bg-purple)(\S*)\b([^"'`]*?)text-white\b/g,
      (m, bg, bgSuffix, between) =>
        `${bg}${bgSuffix}${between}text-${bg.replace('bg-', '')}-foreground`,
    );

  if (out !== src) {
    changedFiles += 1;
    replaced += (src.match(UTIL) || []).length;
    if (samples.length < 6) {
      const before = (src.match(UTIL) || []).slice(0, 3).join(', ');
      const after = (out.match(new RegExp(UTIL.source, 'g')) || []).slice(0, 3).join(', ');
      samples.push(`${file}\n  before: ${before}\n  after : ${after}`);
    }
    if (write) writeFileSync(file, out);
  }
}

console.log(
  `${write ? 'REWROTE' : 'DRY RUN'} — ${changedFiles} file(s), ${replaced} palette class occurrence(s)`,
);
for (const s of samples) console.log(`\n${s}`);
if (!write) console.log('\nRe-run with --write to apply.');
