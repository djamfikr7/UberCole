import type { Config } from 'tailwindcss';
import tailwindcssAnimate from 'tailwindcss-animate';

/**
 * UberCole Dispatcher Web — Tailwind config
 *
 * Design tokens sourced from /design/DesignTokens.md and mirrored from
 * apps/admin-web/tailwind.config.ts. Colors map to CSS variables defined in
 * src/app/globals.css (canonical copy of packages/ui/src/theme/tokens.css)
 * so the same utility resolves correctly in light & dark modes.
 *
 * In addition to the admin-web aliases, the dispatcher exposes the
 * surface and text semantic names used across the dispatcher screens:
 *   bg-surface-background | bg-surface-card | bg-surface-input
 *   bg-surface-overlay | text-text-primary | text-text-secondary
 *   text-text-tertiary | border-border
 */
const config: Config = {
  darkMode: ['class'],
  content: [
    './src/app/**/*.{ts,tsx}',
    './src/components/**/*.{ts,tsx}',
    './src/**/*.{ts,tsx}',
  ],
  theme: {
    container: {
      center: true,
      padding: '2rem',
      screens: { '2xl': '1400px' },
    },
    extend: {
      // --- Colors (bound to CSS vars; see globals.css) ---
      colors: {
        border: 'rgb(var(--border) / <alpha-value>)',
        input: 'rgb(var(--input) / <alpha-value>)',
        ring: 'rgb(var(--ring) / <alpha-value>)',
        background: 'rgb(var(--background) / <alpha-value>)',
        foreground: 'rgb(var(--foreground) / <alpha-value>)',
        primary: {
          DEFAULT: 'rgb(var(--primary) / <alpha-value>)',
          foreground: 'rgb(var(--primary-foreground) / <alpha-value>)',
          dark: 'rgb(var(--primary-dark) / <alpha-value>)',
        },
        secondary: {
          DEFAULT: 'rgb(var(--secondary) / <alpha-value>)',
          foreground: 'rgb(var(--secondary-foreground) / <alpha-value>)',
        },
        accent: {
          DEFAULT: 'rgb(var(--accent) / <alpha-value>)',
          foreground: 'rgb(var(--accent-foreground) / <alpha-value>)',
        },
        danger: {
          DEFAULT: 'rgb(var(--danger) / <alpha-value>)',
          foreground: 'rgb(var(--danger-foreground) / <alpha-value>)',
        },
        purple: {
          DEFAULT: 'rgb(var(--purple) / <alpha-value>)',
          foreground: 'rgb(var(--purple-foreground) / <alpha-value>)',
        },
        card: {
          DEFAULT: 'rgb(var(--card) / <alpha-value>)',
          foreground: 'rgb(var(--card-foreground) / <alpha-value>)',
        },
        elevated: {
          DEFAULT: 'rgb(var(--elevated) / <alpha-value>)',
          foreground: 'rgb(var(--elevated-foreground) / <alpha-value>)',
        },
        muted: {
          DEFAULT: 'rgb(var(--muted) / <alpha-value>)',
          foreground: 'rgb(var(--muted-foreground) / <alpha-value>)',
        },
        destructive: {
          DEFAULT: 'rgb(var(--danger) / <alpha-value>)',
          foreground: 'rgb(var(--danger-foreground) / <alpha-value>)',
        },
        popover: {
          DEFAULT: 'rgb(var(--card) / <alpha-value>)',
          foreground: 'rgb(var(--card-foreground) / <alpha-value>)',
        },
        // --- Dispatcher semantic surfaces ---
        surface: {
          background: 'rgb(var(--background) / <alpha-value>)',
          card: 'rgb(var(--card) / <alpha-value>)',
          input: 'rgb(var(--input) / <alpha-value>)',
          overlay: 'var(--surface-overlay)',
        },
        // --- Dispatcher semantic text ---
        text: {
          primary: 'rgb(var(--foreground) / <alpha-value>)',
          secondary: 'rgb(var(--muted-foreground) / <alpha-value>)',
          tertiary: 'rgb(var(--text-tertiary) / <alpha-value>)',
        },
      },

      // --- Typography (DesignTokens.md) ---
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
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

      // --- Spacing (DesignTokens.md) ---
      spacing: {
        xs: '4px',
        sm: '8px',
        md: '12px',
        lg: '16px',
        xl: '24px',
        '2xl': '32px',
        '3xl': '48px',
      },

      // --- Border Radius (DesignTokens.md) ---
      borderRadius: {
        sm: '6px',
        md: '10px',
        lg: '14px',
        xl: '18px',
        '2xl': '24px',
        '3xl': '32px',
        full: '9999px',
      },

      // --- Shadows (DesignTokens.md) ---
      boxShadow: {
        sm: '0 1px 2px rgba(26,18,36,0.06)',
        md: '0 6px 18px rgba(26,18,36,0.08)',
        lg: '0 14px 34px rgba(26,18,36,0.12)',
        float: '0 12px 32px rgba(26,18,36,0.16)',
        map: '0 4px 14px rgba(26,18,36,0.16)',
      },

      // --- Breakpoints (DesignTokens.md) ---
      screens: {
        tablet: '768px',
        desktop: '1024px',
        wide: '1440px',
      },

      // --- Animations (DesignTokens.md) ---
      transitionDuration: {
        fast: '150ms',
        normal: '250ms',
        slow: '400ms',
        map: '600ms',
      },
      keyframes: {
        pulse: {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.5' },
        },
      },
      animation: {
        pulse: 'pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite',
      },
    },
  },
  plugins: [tailwindcssAnimate],
};

export default config;
