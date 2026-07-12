module.exports = function (api) {
  api.cache(true);
  return {
    presets: [
      ['babel-preset-expo', { jsxImportSource: 'nativewind' }],
      'nativewind/babel',
    ],
    plugins: [
      'module-resolver',
      {
        root: ['./'],
        alias: {
          '@': './src',
          '@ubercole/shared': '../shared/src',
          '@ubercole/types': '../types/src',
          '@ubercole/api': '../api/src',
        },
      },
      'react-native-reanimated/plugin',
    ],
  };
};
