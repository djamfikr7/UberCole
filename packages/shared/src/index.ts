/**
 * @ubercole/shared — Barrel export
 *
 * This package contains shared utilities, constants, and helpers
 * used across multiple apps and packages in the UberCole monorepo.
 *
 * Import from apps/packages:
 *   import { someUtil } from '@ubercole/shared';
 */

export const SHARED_VERSION = '0.0.1';

// Canonical trip state machine (render/guard helpers only)
export * from './trip-state-machine';

// i18n
export * from './i18n';

// i18n React bindings (provider + hook)
export * from './i18n-react';

// Analytics
export * from './analytics';
