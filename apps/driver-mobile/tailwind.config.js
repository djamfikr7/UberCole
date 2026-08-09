/** @type {import('tailwindcss').Config} */

/**
 * NativeWind (Tailwind for React Native) config for UberCole Driver Mobile.
 * Design tokens match /design/DesignTokens.md and mirror the rider app's
 * palette so both mobile apps share one visual language. The driver app
 * additionally uses semantic `status.*` colors (success/warning/error/info)
 * across the trip lifecycle and verification screens.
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
        brand: {
          primary: '#0EA5E9',
          primaryDark: '#0284C7',
          secondary: '#10B981',
          accent: '#F59E0B',
          danger: '#EF4444',
          purple: '#8B5CF6',
        },
        surface: {
          background: '#F8FAFC',
          card: '#FFFFFF',
          elevated: '#FFFFFF',
          input: '#F1F5F9',
          overlay: 'rgba(0,0,0,0.5)',
          dark: {
            background: '#0F172A',
            card: '#1E293B',
            elevated: '#334155',
            input: '#1E293B',
            overlay: 'rgba(0,0,0,0.7)',
          },
        },
        text: {
          primary: '#0F172A',
          secondary: '#475569',
          tertiary: '#94A3B8',
          inverse: '#FFFFFF',
          disabled: '#CBD5E1',
        },
        border: {
          DEFAULT: '#E2E8F0',
          focus: '#0EA5E9',
          error: '#EF4444',
        },
        map: {
          bg: '#E8EAEC',
          route: '#0EA5E9',
          routeCompleted: '#CBD5E1',
          driverPin: '#10B981',
          riderPin: '#0EA5E9',
          destinationPin: '#EF4444',
        },
        status: {
          success: '#10B981',
          warning: '#F59E0B',
          error: '#EF4444',
          info: '#0EA5E9',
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
        sm: '4px',
        md: '8px',
        lg: '12px',
        xl: '16px',
        full: '9999px',
      },
      boxShadow: {
        sm: '0 1px 2px rgba(0,0,0,0.06)',
        md: '0 4px 12px rgba(0,0,0,0.08)',
        lg: '0 8px 24px rgba(0,0,0,0.12)',
        map: '0 2px 8px rgba(0,0,0,0.15)',
      },
    },
  },
  plugins: [],
};
