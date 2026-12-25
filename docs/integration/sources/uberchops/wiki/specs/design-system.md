# Design system

> **Tokens are the source of truth.** Every screen consumes the same tokens;
  no one-off colours, no one-off spacing.

## 0. Tokens

### 0.1 Colour

```
--bg         #0B0D10   /* page background */
--surface    #171A21   /* top bar, side bar */
--card       #181C25   /* cards, panels */
--border     #252A36   /* hairline dividers */
--ink        #E2E6ED   /* primary text */
--muted      #6C7589   /* secondary text, captions */
--dim        #4A5168   /* tertiary, placeholders */
--accent     #5B8DEF   /* primary actions, links, focus */
--accent-2   #7EA6FF   /* hover state */
--ok         #34D399   /* success, "Open", "Delivered" */
--warn       #F59E0B   /* "Pending", warnings */
--bad        #EF4444   /* "Rejected", errors */
```

The mobile app and the admin web **must use the same tokens**. The values are
defined once in `packages/ui/tokens.css` (Phase 1) and consumed by both apps.

### 0.2 Spacing

4 px base grid. Use these steps only: **4, 8, 12, 16, 24, 32, 48**.

### 0.3 Radius

- Cards / inputs: **12 px**
- Pills / buttons: **999 px** (fully rounded)
- Avatars: **50 %**
- Map pins / status dots: **50 %**

### 0.4 Typography

```
font-family: 'Inter', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
font-family-mono: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace;
```

| Token | Size | Weight | Use |
|---|---|---|---|
| `display` | 28–32 px | 700 | Page titles (mobile), KPI numbers (admin) |
| `h1` | 22 px | 700 | Section titles |
| `h2` | 20 px | 600 | Card titles |
| `body` | 14–15 px | 400–500 | Body |
| `caption` | 12–13 px | 400 | Captions, muted |
| `mono` | 13 px | 500 | IDs, totals, references |
| `tabular` | 13–14 px | 600 | Money (always `font-variant-numeric: tabular-nums`) |

### 0.5 Shadows

```
--shadow-sm:  0 4px 12px rgba(0,0,0,.35);
--shadow-md:  0 12px 40px rgba(0,0,0,.50);
```

### 0.6 Motion

- Default duration: **200 ms**. Easing: `cubic-bezier(0.2, 0, 0, 1)`.
- Map pin pulse: 1.5 s loop.
- "Slide to confirm" pill: spring (react-native-reanimated).

## 1. Components

| Component | Variants | Notes |
|---|---|---|
| Button | primary (filled `--accent`), secondary (outline), ghost, danger | Pill shape. Loading state with spinner. Disabled state with 40 % opacity. |
| Card | default, hover (subtle lift), selected (accent border + glow) | 1 px `--border`, 12 px radius. |
| Input | text, search, password (with show/hide), numeric | Floating label; blue focus ring 2 px. |
| Chip / Pill | filter, status, count | 24 px height, 999 px radius. |
| Status pill | pending (warn), accepted (ok), rejected (bad), in-progress (accent) | 12 px text, 4 px vertical padding. |
| Toggle | online/offline, open/closed, sold-out | 44 × 24 px; green when on. |
| Avatar | image or initials fallback | 32 / 40 / 48 / 96 px sizes. |
| Map pin | restaurant (orange `#F59E0B`), customer (blue `#5B8DEF`), rider (green `#34D399`) | Round, drop shadow. |
| Stepper | horizontal progress | 4 dots, connecting line fills as you advance. |
| Slide-to-confirm | pickup, deliver | Long rounded pill with draggable handle; full swipe triggers action. |
| Toast | success, error, info | 4 s auto-dismiss, top of screen on mobile, bottom-right on web. |
| Modal | confirm, full-screen (mobile) | Backdrop with 60 % black. |

## 2. Iconography

- Library: **lucide-react-native** (mobile) + **lucide-react** (web). Same icon names.
- Stroke width: **1.5 px**.
- Default size: **20 px** in lists, **24 px** in headers, **16 px** inline.

## 3. Imagery

- Food photography: warm-lit, top-down 3/4 angle, soft shadows, dark plate.
- Avoid stock-photo clichés. People are neck-down or silhouettes only.
- Compress to WebP, ≤ 200 KB per image, ≤ 1600 px on the long edge.

## 4. Layout

| Surface | Frame | Safe area |
|---|---|---|
| Mobile | 390 × 844 (iPhone 14 Pro reference) | Top status bar (44 px) + bottom home indicator (34 px) |
| Admin web | 1440 × 900 desktop, fluid down to 1024 | Header 64 px; sidebar 240 px; main padded 24 px |

## 5. Dark mode only (v1)

v1 ships dark mode only. Light mode is a future feature. Tokens are dark-first
by design; adding light later means defining the same names under a `:root[data-theme="light"]` selector.

## 6. Accessibility (NFR-A11Y)

- Focus ring: `outline: 2px solid var(--accent); outline-offset: 2px;`
- Tap targets ≥ 44 × 44 px on mobile (use `hitSlop`).
- Colour contrast verified for the dark palette: ink on bg ≥ 12:1, muted on bg ≥ 4.6:1.
- Every input has an `accessibilityLabel` (mobile) and an associated `<label>` (web).
- The slide-to-confirm also has a button alternative ("Tap to confirm") for users who can't drag.

## 7. The "look" in one sentence

Premium modern SaaS, dark-mode primary, clean glassmorphism, subtle gradients,
rounded 12 px cards with hairline borders, electric blue accent, mint green
success, amber pending, red rejected, tabular numbers on money.

This sentence + the tokens above = every screen. See [[../screens/index]] for
how it composes per role.