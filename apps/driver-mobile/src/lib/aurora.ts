/**
 * aurora.ts — Aurora palette values for props that cannot take a className
 * (Ionicons `color`, ActivityIndicator `color`, placeholderTextColor, ...).
 *
 * The canonical tokens live as CSS variables in src/global.css; this module
 * mirrors their hex values per theme so native props stay on-brand.
 */

export interface AuroraPalette {
  signal: string;
  mint: string;
  danger: string;
  warning: string;
  info: string;
  muted: string;
}

const LIGHT: AuroraPalette = {
  signal: '#FB2576',
  mint: '#0E9F7B',
  danger: '#FF5A6E',
  warning: '#FFB020',
  info: '#6BB8FF',
  muted: '#8A7C95',
};

const DARK: AuroraPalette = {
  signal: '#FB2576',
  mint: '#37E0AE',
  danger: '#FF5A6E',
  warning: '#FFB020',
  info: '#6BB8FF',
  muted: '#8C7F98',
};

/** Pick the Aurora palette for the resolved theme. */
export function aurora(isDark: boolean): AuroraPalette {
  return isDark ? DARK : LIGHT;
}
