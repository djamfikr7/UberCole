/* eslint-disable */

/**
 * Metro config for UberCole merchant-mobile (npm-workspaces monorepo).
 *
 * - watchFolders / nodeModulesPaths let Metro see the monorepo root so the
 *   @ubercole/* workspace packages and hoisted deps resolve correctly.
 * - withNativeWind wires up the NativeWind Metro plugin (same as rider/driver).
 */

const { getDefaultConfig } = require('expo/metro-config');
const { withNativeWind } = require('nativewind/metro');
const path = require('path');

const projectRoot = __dirname;
const monorepoRoot = path.resolve(projectRoot, '../..');

const config = getDefaultConfig(projectRoot);

config.watchFolders = [monorepoRoot];

config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, 'node_modules'),
  path.resolve(monorepoRoot, 'node_modules'),
];

// The monorepo root hoists react@19 (used by the Next.js web apps), but this
// mobile app must use its own react@18. Without pinning, Metro resolves `react`
// to the root copy for hoisted packages (e.g. react-native-web) while app source
// uses the local copy -> "React Element from an older version" at runtime.
// (Same pattern as apps/rider-mobile and apps/driver-mobile.)
const resolveFromApp = (moduleName) => require.resolve(moduleName, { paths: [projectRoot] });

const { resolveRequest } = config.resolver;

config.resolver.resolveRequest = (context, moduleName, platform) => {
  // Pin react / react-dom (and their subpaths) to the app's React 18 copies.
  if (
    moduleName === 'react' ||
    moduleName.startsWith('react/') ||
    moduleName === 'react-dom' ||
    moduleName.startsWith('react-dom/')
  ) {
    return { type: 'sourceFile', filePath: resolveFromApp(moduleName) };
  }
  if (typeof resolveRequest === 'function') {
    return resolveRequest(context, moduleName, platform);
  }
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = withNativeWind(config, { input: './src/global.css' });
