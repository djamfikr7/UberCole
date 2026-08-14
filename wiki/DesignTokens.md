
## Design System v2 — unified light/dark tokens (2026-08-11)

**Canonical source:** `packages/ui/src/theme/tokens.css` (hex values, `:root` light + `.dark` overrides). All apps map their Tailwind/NativeWind color utilities to these CSS variables, so toggling the `dark` class on the root flips the whole app — no per-screen edits.

- Mobile apps (rider/driver/merchant): `tailwind.config.js` colors → `var(--brand-*)`, `var(--surface-*)`, `var(--text-*)`, `var(--border-*)`, `var(--map-*)`, `var(--status-*)`; token block inlined in each `src/global.css` (regenerate from tokens.css).
- Admin-web: `globals.css` holds the canonical values as RGB triplets (its config uses `hsl(var(--token))`), plus `--color-*` legacy aliases; `color-scheme` set per theme.
- Dispatcher-web: same triplet block + `tailwind.config.ts` with `darkMode: ['class']`.

**Theme engine:** `@ubercole/ui` exports `ThemeProvider`, `useTheme` (mode/resolved/isDark/setMode/toggle), `ThemeToggle`. Modes: light / dark / system (system follows `prefers-color-scheme` live). Persistence key `ubercole_theme`. Web toggles `document.documentElement.dark`; native toggles the root View class + status bar.
