/**
 * @ubercole/ui — UberCole Design System v2
 *
 * Shared cross-app primitives. Apps consume the same canonical tokens via
 * CSS variables (tokens.css) so light/dark theming is consistent everywhere.
 */

export { ThemeProvider, useTheme } from './theme/theme-provider';
export type { ThemeMode, ResolvedTheme } from './theme/theme-provider';
export { ThemeToggle } from './theme/theme-toggle';
