/* eslint-disable */

/**
 * Metro config for UberCole merchant-mobile (npm-workspaces monorepo).
 *
 * - watchFolders / nodeModulesPaths let Metro see the monorepo root so the
 *   @ubercole/* workspace packages and hoisted deps resolve correctly.
 * - withNativeWind wires up the NativeWind Metro plugin (same as rider/driver).
 */

const { getDefaultConfig } = require('expo/metro-config');
const { FileStore } = require('metro-cache');
const { withNativeWind } = require('nativewind/metro');
const path = require('path');
const fs = require('fs');

const projectRoot = __dirname;
const monorepoRoot = path.resolve(projectRoot, '../..');

const config = getDefaultConfig(projectRoot);

config.watchFolders = [monorepoRoot];

// Per-app Metro cache: the default os.tmpdir()/metro-cache is shared by all
// workspaces, so two Expo projects with the same routerRoot (src/app) collide
// on the expo-router/_ctx transform cache and serve each other's route graph.
config.cacheStores = [new FileStore({ root: path.join(projectRoot, '.metro-cache') })];

// Same collision for the haste file map: all workspaces watch the same
// monorepo root, so Metro's default os.tmpdir()/metro-file-map-<hash> is a
// single shared file (hash depends only on watchFolders). Per-app dirs.
config.fileMapCacheDirectory = path.join(projectRoot, '.metro-file-map');

// S-07: Metro never creates these directories itself (clean checkout → ENOENT
// writing the haste map / cache). Create them before Metro boots.
fs.mkdirSync(path.join(projectRoot, '.metro-cache'), { recursive: true });
fs.mkdirSync(config.fileMapCacheDirectory, { recursive: true });

// Cache version must differ per app: Metro's transform cache key does NOT
// include the caller projectRoot, so the shared expo-router/_ctx.android.js
// transform (which inlines EXPO_ROUTER_APP_ROOT) collides across workspaces.
config.cacheVersion = 'merchant';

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
