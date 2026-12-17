/** @type {import('tailwindcss').Config} */

/**
 * NativeWind (Tailwind for React Native) config for UberCole Rider Mobile.
 * Design tokens match /design/DesignTokens.md — brand palette, spacing, radius.
 */

module.exports = {
  // NativeWind v4 requires its preset so the Tailwind compiler (via the
  // withNativeWind Metro plugin) can translate utilities into RN/web styles.
  presets: [require('nativewind/preset')],
  // Class-based dark mode. The react-native-css-interop web runtime manually
  // syncs the color scheme (MutationObserver), which throws when darkMode is
  // the default 'media'.
  darkMode: 'class',
  // NativeWind needs content scanning for every rendered file
  content: [
    './src/app/**/*.{ts,tsx}',
    './src/components/**/*.{ts,tsx}',
    './src/lib/**/*.{ts,tsx}',
    './src/store/**/*.{ts,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        // Design System v2 — every token resolves via CSS variables defined in
        // src/global.css (canonical copy of packages/ui/src/theme/tokens.css).
        // Toggling the `dark` class on the root flips light ↔ dark everywhere.
        brand: {
          primary: 'var(--brand-primary)',
          primaryDark: 'var(--brand-primary-dark)',
          secondary: 'var(--brand-secondary)',
          accent: 'var(--brand-accent)',
          danger: 'var(--brand-danger)',
          purple: 'var(--brand-purple)',
          ink: 'var(--brand-ink)',
        },
        surface: {
          background: 'var(--surface-background)',
          card: 'var(--surface-card)',
          elevated: 'var(--surface-elevated)',
          subtle: 'var(--surface-subtle)',
          input: 'var(--surface-input)',
          overlay: 'var(--surface-overlay)',
          'dark-card': 'var(--surface-dark-card)',
          'dark-elevated': 'var(--surface-dark-elevated)',
        },
        text: {
          primary: 'var(--text-primary)',
          secondary: 'var(--text-secondary)',
          tertiary: 'var(--text-tertiary)',
          inverse: 'var(--text-inverse)',
          disabled: 'var(--text-disabled)',
        },
        border: {
          DEFAULT: 'var(--border-default)',
          focus: 'var(--border-focus)',
          error: 'var(--border-error)',
        },
        map: {
          bg: 'var(--map-bg)',
          route: 'var(--map-route)',
          routeCompleted: 'var(--map-route-completed)',
          driverPin: 'var(--map-driver-pin)',
          riderPin: 'var(--map-rider-pin)',
          destinationPin: 'var(--map-destination-pin)',
        },
        status: {
          success: 'var(--status-success)',
          warning: 'var(--status-warning)',
          error: 'var(--status-danger)',
          danger: 'var(--status-danger)',
          info: 'var(--status-info)',
        },
      },
      fontFamily: {
        sans: ['Inter', 'SFProText', 'Roboto', 'system-ui'],
      },
      fontSize: {
        display: ['32px', { lineHeight: '1.2', fontWeight: '700' }],
        heading1: ['28px', { lineHeight: '1.3', fontWeight: '700' }],
        heading2: ['22px', { lineHeight: '1.35', fontWeight: '600' }],
        heading3: ['18px', { lineHeight: '1.4', fontWeight: '600' }],
        body: ['16px', { lineHeight: '1.5', fontWeight: '400' }],
        bodySmall: ['14px', { lineHeight: '1.5', fontWeight: '400' }],
        caption: ['12px', { lineHeight: '1.4', fontWeight: '400' }],
        button: ['16px', { lineHeight: '1.2', fontWeight: '600' }],
        overline: ['11px', { lineHeight: '1.2', fontWeight: '600' }],
      },
      spacing: {
        xs: '4px',
        sm: '8px',
        md: '12px',
        lg: '16px',
        xl: '24px',
        '2xl': '32px',
        '3xl': '48px',
      },
      borderRadius: {
        sm: '6px',
        md: '10px',
        lg: '14px',
        xl: '18px',
        '2xl': '24px',
        '3xl': '32px',
        full: '9999px',
      },
      boxShadow: {
        sm: '0 1px 2px rgba(26,18,36,0.06)',
        md: '0 6px 18px rgba(26,18,36,0.08)',
        lg: '0 14px 34px rgba(26,18,36,0.12)',
        float: '0 12px 32px rgba(26,18,36,0.16)',
        map: '0 4px 14px rgba(26,18,36,0.16)',
      },
    },
  },
  plugins: [],
};
