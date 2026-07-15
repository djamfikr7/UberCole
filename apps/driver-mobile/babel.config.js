/* eslint-disable */

/**
 * Babel config for UberCole Driver Mobile.
 *
 * - NativeWind preset for Tailwind-powered className styling
 * - module-resolver maps @ubercole/* workspace packages to ../../packages/*
 *   so each app can consume shared types, utils, and UI without alias drift.
 */

module.exports = function (api) {
  api.cache(true);

  return {
    presets: [
      ['babel-preset-expo', { jsxImportSource: 'nativewind' }],
      'nativewind/babel',
    ],
    plugins: [
      [
        'module-resolver',
        {
          root: ['./'],
          alias: {
            '@': './src',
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
      'react-native-reanimated/plugin',
    ],
  };
};