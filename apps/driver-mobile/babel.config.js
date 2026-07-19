/* eslint-disable */

/**
 * Babel config for UberCole Mobile.
 *
 * - babel-preset-expo with `reanimated: false` (we don't actually use
 *   Reanimated in this app, and SDK 51 + babel-preset-expo@11 auto-loading
 *   react-native-worklets/plugin otherwise throws "Unknown option: .visitor")
 * - module-resolver maps @ubercole/* workspace packages to ../../packages/*
 *   so each app can consume shared types, utils, and UI without alias drift.
 */

module.exports = function (api) {
  api.cache(true);
  return {
    presets: [
      ['babel-preset-expo', { jsxImportSource: 'nativewind', reanimated: false }],
      'nativewind/babel',
    ],
    plugins: [
      [
        'module-resolver',
        {
          root: ['./'],
          alias: {
            '@ubercole/shared': '../../packages/shared/src/index.ts',
            '@ubercole/shared/': '../../packages/shared/src/',
            '@ubercole/types': '../../packages/types/src/index.ts',
            '@ubercole/types/': '../../packages/types/src/',
            '@ubercole/api': '../../packages/api/src/index.ts',
            '@ubercole/api/': '../../packages/api/src/',
            '@ubercole/ui': '../../packages/ui/src/index.ts',
            '@ubercole/ui/': '../../packages/ui/src/',
            '@ubercole/utils': '../../packages/utils/src/index.ts',
            '@ubercole/utils/': '../../packages/utils/src/',
          },
        },
      ],
    ],
  };
};
