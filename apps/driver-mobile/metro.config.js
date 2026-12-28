/* eslint-disable */

/**
 * Metro config for UberCole driver-mobile (npm-workspaces monorepo).
 *
 * - watchFolders / nodeModulesPaths let Metro see the monorepo root so the
 *   @ubercole/* workspace packages and hoisted deps resolve correctly.
 * - On the `web` platform, `react-native-maps` is redirected to a local stub
 *   (src/lib/react-native-maps-web-stub.tsx). Its native components deep-import
 *   `react-native/Libraries/...`, which has no web `Platform.js` and breaks the
 *   web bundle. Native platforms keep the real library.
 * - react / react-dom are pinned to the app's React 18 copies (the monorepo
 *   root hoists react@19 for the Next.js web apps).
 */

const { getDefaultConfig } = require('expo/metro-config');
const { FileStore } = require('metro-cache');
const { withNativeWind } = require('nativewind/metro');
const path = require('path');
const fs = require('fs');

const projectRoot = __dirname;
const monorepoRoot = path.resolve(projectRoot, '../..');

const config = getDefaultConfig(projectRoot);

// Cap bundler workers: several Gradle daemons already hold memory on this
// machine, and unbounded Metro workers ran the JS heap out during release
// builds ("Fatal JavaScript out of memory").
config.maxWorkers = 2;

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
config.cacheVersion = 'driver';

config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, 'node_modules'),
  path.resolve(monorepoRoot, 'node_modules'),
];

const mapsWebStub = path.resolve(monorepoRoot, 'packages/ui/src/react-native-maps-web-stub.tsx');
const mapsNativeBridge = path.resolve(monorepoRoot, 'packages/ui/src/react-native-maps-native-bridge.tsx');

// The monorepo root hoists react@19 (used by the Next.js web apps), but this
// mobile app must use its own react@18. Without pinning, Metro resolves `react`
// to the root copy for hoisted packages (e.g. react-native-web) while app source
// uses the local copy -> "React Element from an older version" at runtime.
const resolveFromApp = (moduleName) => require.resolve(moduleName, { paths: [projectRoot] });

const { resolveRequest } = config.resolver;

config.resolver.resolveRequest = (context, moduleName, platform) => {
  // ADR-0020 Phase B: redirect react-native-maps to our own implementations on
  // ALL platforms.  Web uses the maplibre-gl-direct stub; native (android/ios)
  // uses the WebView + MapLibre GL JS bridge (no Google Maps API key needed).
  if (moduleName === 'react-native-maps') {
    const target = platform === 'web' ? mapsWebStub : mapsNativeBridge;
    return { type: 'sourceFile', filePath: target };
  }
  // MapLibre GL JS/CSS are inlined verbatim into the WebView HTML by the native
  // bridge; treat them as raw text assets, not JS modules.
  if (moduleName.includes('maplibre-gl.bundle.js') || moduleName.includes('maplibre-gl.bundle.css')) {
    return { type: 'sourceFile', filePath: path.resolve(monorepoRoot, 'packages/ui/src', path.basename(moduleName)) };
  }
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

// withNativeWind wires up the NativeWind Metro plugin, which compiles the
// Tailwind directives in src/global.css into real CSS for web and maps
// `className` props to styles. Without it the raw `@tailwind` directives are
// injected uncompiled and every className is ignored ("text mode" rendering).
module.exports = withNativeWind(config, { input: './src/global.css' });
